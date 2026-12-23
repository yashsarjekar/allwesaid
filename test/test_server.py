"""The printed book, kept for later. Run with: .venv/bin/python -m pytest -q"""
import hashlib
import hmac
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from server.app import make_app
from server.payments import PaymentError, Razorpay
from server.settings import Settings
from server.store import tidy

GOOD = {"name": "Meera Kulkarni", "phone": "+91 98765 43210", "email": "meera@example.com", "line1": "12 Invented Lane", "line2": "",
        "city": "Pune", "state": "Maharashtra", "pin": "411 004", "title": "Aarav & Meera", "agreed": True}
ADMIN = ("owner", "a-long-test-password")


def pdf(pages=120, w=419.53, h=595.28, pad=2000):
    return b"%PDF-1.7\n" + b"x" * pad + f"\n9 0 obj\n<</Type/Pages/MediaBox[0 0 {w} {h}]/Count {pages}/Kids[]>>\nendobj\n%%EOF\n".encode()


COVER = pdf(1, 1020.9, 737.1)


@pytest.fixture
def site(tmp_path):
    (tmp_path / "dist" / "assets").mkdir(parents=True)
    for n in ("index", "make", "order", "privacy", "404"):
        (tmp_path / "dist" / f"{n}.html").write_text(f"<title>{n}</title>")
    s = Settings(sell="print", data=tmp_path / "data", site=tmp_path / "dist", admin_password=ADMIN[1], base_url="http://testserver", razorpay_id="", razorpay_secret="", webhook_secret="hook", trust_proxy=True)
    with TestClient(make_app(s), follow_redirects=False) as c:
        c.n = 0
        yield c


def order(c, **change):
    c.n += 1  # a new visitor each time, so the limits do not get in the way
    r = c.post("/api/orders", json=GOOD | change, headers={"x-real-ip": f"10.0.0.{c.n}"})
    assert r.status_code == 201, r.text
    return r.json()["id"], {"x-order-key": r.json()["key"]}


def send(c, key, inside=None, cover=COVER):
    a = c.put("/api/orders/files/inside", content=inside or pdf(), headers=key)
    return a, c.put("/api/orders/files/cover", content=cover, headers=key)


def store(c):
    return c.app.state.store


def test_whole_order(site):
    oid, key = order(site)
    assert [r.status_code for r in send(site, key)] == [200, 200]
    url = site.post("/api/orders/pay", headers=key).json()["url"]
    assert site.post("/api/orders/pay", headers=key).json()["url"] == url, "a second press opens the same payment page"
    assert "₹1,599" in site.get(url).text
    assert site.get("/api/orders/mine", headers=key).json()["step"] == "new"
    assert site.post(url + "/pay").status_code == 303
    mine = site.get("/api/orders/mine", headers=key).json()
    assert mine["step"] == "paid" and mine["pages"] == 120 and mine["first_name"] == "Meera"
    assert not {"phone", "email", "line1", "pin", "key_hash"} & mine.keys(), "the order page must not show the full address"
    site.post(url + "/pay")
    assert store(site).totals()["paid"] == 1, "a payment told twice counts once"
    page = site.get("/admin", auth=ADMIN).text
    assert oid in page and "12 Invented Lane" in page
    assert site.get(f"/admin/{oid}/inside.pdf", auth=ADMIN).content == pdf()
    go = {"auth": ADMIN, "headers": {"origin": "http://testserver"}}
    assert site.post(f"/admin/{oid}/sent", data={"courier": "x", "tracking": "y"}, **go).status_code == 409, "steps go in order"
    assert site.post(f"/admin/{oid}/printing", **go).status_code == 303
    assert site.post(f"/admin/{oid}/sent", **go).status_code == 422
    assert site.post(f"/admin/{oid}/sent", data={"courier": "India Post", "tracking": "EE1<b>"}, **go).status_code == 303
    assert site.get("/api/orders/mine", headers=key).json()["tracking"] == "EE1<b>"
    assert "EE1&lt;b&gt;" in site.get("/admin", auth=ADMIN).text
    assert site.post(f"/admin/{oid}/delivered", **go).status_code == 303


def test_stopping_the_payment_keeps_the_order(site):
    _, key = order(site)
    send(site, key)
    url = site.post("/api/orders/pay", headers=key).json()["url"]
    assert site.post(url + "/fail").headers["location"] == "/order?stopped=1"
    assert site.get("/api/orders/mine", headers=key).json() | {"step": "new", "files_ready": True} == site.get("/api/orders/mine", headers=key).json()


@pytest.mark.parametrize("field,value,says", [
    ("phone", "12345", "10-digit"), ("phone", "5876543210", "10-digit"), ("pin", "011001", "6-digit"), ("pin", "4110", "6-digit"), ("state", "Texas", "Choose"),
    ("email", "meera@", "email"), ("email", "a@b.com,c@d.com", "email"), ("name", " ", "fill"), ("line1", "x" * 200, "long"), ("name", "Meera\nBcc: x", "printed"), ("agreed", False, "check")])
def test_wrong_details(site, field, value, says):
    r = site.post("/api/orders", json=GOOD | {field: value})
    assert r.status_code == 422 and says in r.json()["fields"][field]
    assert str(value).strip() not in r.text or value in (False, " "), "what was typed is not repeated back"


def test_phone_and_pin_are_tidied(site):
    for phone in ("+91 98765 43210", "09876543210", "919876543210", "98765-43210", "9198765432"):
        oid, _ = order(site, phone=phone)
        row = store(site).by_id(oid)
        assert row["phone"] == ("9198765432" if phone == "9198765432" else "9876543210") and row["pin"] == "411004"


def test_price_comes_from_the_server(site):
    assert site.post("/api/orders", json=GOOD | {"price": 1}).status_code == 422


def test_bad_files(site):
    _, key = order(site)
    put = lambda part, body: site.put(f"/api/orders/files/{part}", content=body, headers=key)
    assert put("inside", b"hello").status_code == 422
    assert put("inside", pdf()[:-40]).status_code == 422, "half a file"
    assert "78 pages" in put("inside", pdf(78)).json()["problem"]
    assert "122 pages" in put("inside", pdf(122)).json()["problem"]
    assert put("inside", pdf(119)).status_code == 422
    assert put("inside", pdf(w=600)).status_code == 422
    assert put("cover", pdf(2, 1020, 737)).status_code == 422
    assert put("cover", pdf(1, 1020.9, 737.1, pad=5_000_001)).status_code == 413
    assert put("../../x", pdf()).status_code in (404, 422)
    assert site.post("/api/orders/pay", headers=key).status_code == 409, "cannot pay before the book is sent"
    assert not list(store(site).folder.glob("files/*/*")), "nothing is left behind"


def test_big_file_without_a_length(site):
    _, key = order(site)
    r = site.put("/api/orders/files/cover", content=(b"x" * 1_000_000 for _ in range(7)), headers=key)
    assert r.status_code == 413 and not list(store(site).folder.glob("files/*/*"))


def test_every_book_length_is_accepted(site):
    _, key = order(site)
    for pages in range(80, 121, 2):
        width = 72 * (2 * 0.787 + 2 * 6.106 + 0.157 + 0.001968 * pages)  # written in full, with all its decimals
        assert [r.status_code for r in send(site, key, pdf(pages), pdf(1, width, 737.136))] == [200, 200], pages
        key = order(site)[1] | {"x-real-ip": f"10.1.0.{pages}"}


def test_paid_files_cannot_change(site):
    _, key = order(site)
    send(site, key)
    site.post(site.post("/api/orders/pay", headers=key).json()["url"] + "/pay")
    assert [r.status_code for r in send(site, key)] == [409, 409]


def test_strangers(site):
    oid, _ = order(site)
    for bad in ("", "nope", oid, "x" * 5000):
        assert site.get("/api/orders/mine", headers={"x-order-key": bad}).status_code == 404
    assert site.get("/admin").status_code == 401
    assert site.get("/admin", auth=("owner", "wrong")).status_code == 401
    assert site.get(f"/admin/{oid}/inside.pdf").status_code == 401
    assert site.post(f"/admin/{oid}/cancelled", auth=ADMIN, headers={"origin": "https://other.example"}).status_code == 403
    assert site.post(f"/admin/{oid}/cancelled", auth=ADMIN).status_code == 403
    assert site.get("/admin/..%2f..%2forders.db/inside.pdf", auth=ADMIN).status_code == 404


def test_no_password_means_no_admin(tmp_path):
    with TestClient(make_app(Settings(sell="print", data=tmp_path, site=tmp_path, admin_password="", razorpay_id=""))) as c:
        assert c.get("/admin", auth=("owner", "")).status_code in (404, 503)
        assert "Orders" not in c.get("/admin", auth=("owner", "")).text


def test_limits(site):
    codes = [site.post("/api/orders", json=GOOD).status_code for _ in range(12)]
    assert codes[:10] == [201] * 10 and codes[10:] == [429, 429]
    codes = [site.get("/admin", auth=("o", "wrong")).status_code for _ in range(12)]
    assert codes[-1] == 429
    assert site.get("/admin", auth=ADMIN).status_code == 200


def test_pages_and_404(site):
    for path, title in (("/", "index"), ("/make", "make"), ("/order", "order"), ("/privacy", "privacy")):
        assert title in site.get(path).text
        assert site.head(path).status_code == 200
    for path in ("/nope", "/nope/deeper", "/orders.db", "/data/orders.db", "/assets/nope.js", "/server/app.py", "/..%2fpackage.json"):
        assert site.get(path).status_code == 404, path
    assert site.get("/api/nope").json()["problem"]
    h = site.get("/").headers
    assert "frame-ancestors 'none'" in h["content-security-policy"] and h["referrer-policy"] == "no-referrer"


def test_events(site):
    assert site.post("/api/event", json={"what": "visit"}).status_code == 204
    assert site.post("/api/event", json={"what": "anything"}).status_code == 422
    assert store(site).totals()["visit"] == 1


def test_tidy(site):
    s, st, pay = site.app.state.settings, store(site), site.app.state.payments
    later = lambda days: time.time() + days * 86400
    a, _ = order(site)
    b, kb = order(site)
    send(site, kb)
    site.post(site.post("/api/orders/pay", headers=kb).json()["url"] + "/pay")
    c, kc = order(site)
    send(site, kc)
    link = site.post("/api/orders/pay", headers=kc).json()["url"].split("/")[-1]
    pay.settle(link)  # paid, but the buyer closed the browser before coming back
    assert tidy(st, s, pay, later(0.5)) == []
    assert tidy(st, s, pay, later(2)) == [a]
    assert st.by_id(a) is None and st.by_id(c)["step"] == "paid"
    (st.files(b) / "inside.1.part").write_bytes(b"half")
    tidy(st, s, pay, later(2))
    assert not list(st.folder.glob("files/*/*.part")), "half-sent files are cleared"
    st.change(b, step="delivered", sent_at=time.time(), delivered_at=time.time())
    assert tidy(st, s, pay, later(6)) == []
    assert tidy(st, s, pay, later(8)) == [b]
    assert not st.files(b).exists() and st.files(c).exists() and st.by_id(b)["files_gone"]


def razor(answer):
    return Razorpay("k", "s", httpx.Client(transport=httpx.MockTransport(answer)))


def test_razorpay_order(tmp_path):
    """Razorpay's side is played by made-up answers shaped like its documentation. It has not been tried with a real account."""
    state, asked = {"status": "created", "amount_paid": 0}, []

    def answer(req):
        asked.append(req)
        if req.method == "POST":
            return httpx.Response(200, json={"id": "plink_1", "short_url": "https://rzp.io/i/x", "status": "created"})
        return httpx.Response(200, json={"id": "plink_1", "currency": "INR", "payments": [{"payment_id": "pay_9"}], **state})

    s = Settings(sell="print", data=tmp_path, site=tmp_path, razorpay_id="rzp_test_x", razorpay_secret="y", webhook_secret="hook", base_url="http://testserver")
    with TestClient(make_app(s, razor(answer)), follow_redirects=False) as c:
        c.n = 0
        oid, key = order(c)
        send(c, key)
        assert c.post("/api/orders/pay", headers=key).json()["url"] == "https://rzp.io/i/x"
        sent = json.loads(asked[0].content)
        assert sent["amount"] == 159900 and sent["currency"] == "INR" and sent["callback_method"] == "get" and sent["reference_id"] == f"{oid}-1"
        assert time.time() + 900 < sent["expire_by"] < c.app.state.store.by_id(oid)["expires"]
        back = sent["callback_url"].removeprefix("http://testserver")
        # A buyer who types the success address by hand has still not paid.
        r = c.get(back + "?razorpay_payment_link_status=paid")
        assert r.headers["location"] == f"/order#{key['x-order-key']}"
        assert c.get("/api/orders/mine", headers=key).json()["step"] == "new"
        state.update(status="paid", amount_paid=100)
        c.get(back)
        assert c.get("/api/orders/mine", headers=key).json()["step"] == "new", "one rupee is not enough"
        state.update(amount_paid=159900)
        body = json.dumps({"event": "payment_link.paid", "payload": {"payment_link": {"entity": {"id": "plink_1"}}}}).encode()
        sign = lambda k: hmac.new(k, body, hashlib.sha256).hexdigest()
        assert c.post("/api/razorpay", content=body, headers={"x-razorpay-signature": sign(b"other")}).status_code == 400
        assert c.post("/api/razorpay", content=body).status_code == 400
        assert c.get("/api/orders/mine", headers=key).json()["step"] == "new"
        assert c.post("/api/razorpay", content=body, headers={"x-razorpay-signature": sign(b"hook")}).status_code == 200
        assert c.app.state.store.by_id(oid)["payment"] == "pay_9"
        assert c.get("/pay/test/plink_1").status_code == 404, "the stand-in page is gone once there are keys"


def test_razorpay_down(tmp_path):
    s = Settings(sell="print", data=tmp_path, site=tmp_path, razorpay_id="rzp_test_x", razorpay_secret="y")
    with TestClient(make_app(s, razor(lambda r: httpx.Response(500, text="Meera 98765")))) as c:
        c.n = 0
        _, key = order(c)
        send(c, key)
        r = c.post("/api/orders/pay", headers=key)
        assert r.status_code == 502 and "Nothing was charged" in r.json()["problem"]
    with pytest.raises(PaymentError, match="^HTTPStatusError 500$"):
        razor(lambda r: httpx.Response(500)).check("plink_1", 1)


def test_live_keys_are_refused():
    for bad in ({"razorpay_id": "rzp_live_x", "razorpay_secret": "y"}, {"razorpay_id": "rzp_test_x", "razorpay_secret": ""}, {"admin_password": "short"}):
        with pytest.raises(SystemExit):
            Settings(**{"razorpay_id": "", "razorpay_secret": "", "admin_password": ""} | bad).check()
