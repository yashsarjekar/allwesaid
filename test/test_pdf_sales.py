"""Selling the PDF. Dodo's side is played by made-up answers shaped like its documentation; no real account has been tried."""
import base64
import hashlib
import hmac
import importlib.util
import json
import time

import httpx
import pytest
from fastapi.testclient import TestClient

from server.app import INDEXNOW, make_app
from server.payments import Dodo, PaymentError, dodo_webhook_is_real
from server.settings import ROOT, Settings
from server.store import Store, tidy

BOOK = hashlib.sha256(b"a chat").hexdigest()
OTHER = hashlib.sha256(b"another chat").hexdigest()
ADMIN = ("owner", "a-long-test-password")
SECRET = "whsec_" + base64.b64encode(b"sixteen byte key").decode()
GUIDES = ("print-whatsapp-chat", "whatsapp-chat-to-pdf", "how-to-export-whatsapp-chat", "whatsapp-chat-book-gift",
          "whatsapp-chat-ka-print-kaise-nikale")
PAGES = ("index", "make", "paid", "privacy", "terms", "refunds", "contact", *GUIDES, "order", "404")


def settings(tmp_path, **more):
    (tmp_path / "dist").mkdir(parents=True, exist_ok=True)
    for n in PAGES:
        (tmp_path / "dist" / f"{n}.html").write_text(f"<title>{n}</title>")
    (tmp_path / "dist" / "sitemap.xml").write_text("<urlset></urlset>")
    return Settings(**{"sell": "pdf", "data": tmp_path / "data", "site": tmp_path / "dist", "admin_password": ADMIN[1], "base_url": "http://testserver",
                       "dodo_key": "", "dodo_product": "", "dodo_webhook_secret": SECRET, "payments": "test", "trust_proxy": True} | more)


@pytest.fixture
def site(tmp_path):
    with TestClient(make_app(settings(tmp_path)), follow_redirects=False) as c:
        yield c


def buy(c, book=BOOK, country="IN", ip="10.0.0.1"):
    r = c.post("/api/pdf/checkout", json={"book": book, "country": country}, headers={"x-real-ip": ip})
    assert r.status_code == 200, r.text
    return r.json()


def test_whole_sale(site):
    got = buy(site)
    assert site.get(f"/api/pdf/status/{got['ref']}").json() == {"paid": False}
    assert site.get(f"/api/pdf/book/{BOOK}").json() == {"paid": False}
    page = site.get(got["url"]).text
    assert "₹299" in page and "₹₹" not in page and "Dodo Payments" in page
    assert "$9" in site.get(buy(site, OTHER, "")["url"]).text, "buyers outside India see dollars"
    r = site.post(got["url"] + "/pay")
    assert r.headers["location"] == f"/paid?ref={got['ref']}"
    assert site.get(f"/api/pdf/status/{got['ref']}").json() == {"paid": True}
    assert site.get(f"/api/pdf/book/{BOOK}").json() == {"paid": True, "ref": got["ref"]}, "the same chat opens paid in a new tab"
    assert site.get(f"/api/pdf/book/{OTHER}").json() == {"paid": False}, "another chat is not paid for"
    site.post(got["url"] + "/pay")
    assert site.app.state.store.totals()["paid"] == 1, "a payment told twice counts once"
    assert got["ref"] in site.get("/admin", auth=ADMIN).text


def test_stopping(site):
    got = buy(site)
    assert site.post(got["url"] + "/fail").headers["location"] == f"/paid?ref={got['ref']}&stopped=1"
    assert site.get(f"/api/pdf/status/{got['ref']}").json() == {"paid": False}


def test_bad_requests(site):
    for body in ({"book": "abc"}, {"book": BOOK.upper()}, {"book": BOOK, "country": "US"}, {"book": BOOK, "price": 1}, {}):
        assert site.post("/api/pdf/checkout", json=body).status_code == 422, body
    for ref in ("nope", "AAAAAAAA", "x" * 300, "../admin"):
        assert site.get(f"/api/pdf/status/{ref}").status_code == 404
    assert site.get("/api/pdf/book/nope").status_code == 404
    assert site.get("/pay/pdf/demo_nope").status_code == 404


def test_limits(site):
    codes = [site.post("/api/pdf/checkout", json={"book": BOOK}, headers={"x-real-ip": "10.9.9.9"}).status_code for _ in range(22)]
    assert codes[:20] == [200] * 20 and codes[20:] == [429, 429]


def test_print_is_off(site):
    assert site.post("/api/orders", json={}).status_code == 404
    assert site.get("/order").status_code == 404
    for path in ("/", "/make", "/paid", "/privacy", "/terms", "/refunds", "/contact", *(f"/{g}" for g in GUIDES)):
        assert site.get(path).status_code == 200, path
    assert site.post("/api/event", json={"what": "downloaded"}).status_code == 204


def test_search_engines(site, tmp_path):
    # Before launch: nothing may be listed.
    assert site.get("/robots.txt").text == "User-agent: *\nDisallow: /\n"
    assert site.get("/").headers["x-robots-tag"] == "noindex"
    # The old print page moved for good, and the sitemap is served.
    r = site.get("/print-it")
    assert r.status_code == 301 and r.headers["location"] == "/print-whatsapp-chat"
    for path in ("/sitemap.xml", "/robots.txt"):  # some crawlers ask with HEAD first
        assert site.get(path).status_code == site.head(path).status_code == 200
    assert site.head("/nothing.xml").status_code == 404
    # After launch, with SEARCH=open.
    with TestClient(make_app(settings(tmp_path / "open", search_open=True))) as c:
        robots = c.get("/robots.txt").text
        assert "Disallow: /\n" not in robots and "Disallow: /api/" in robots and "Sitemap: https://" in robots
        assert c.get(f"/{INDEXNOW}.txt").text == INDEXNOW  # search engines read it to see that we own the site
        assert "x-robots-tag" not in c.get("/").headers and "x-robots-tag" not in c.get("/how-to-export-whatsapp-chat").headers


def test_unpaid_checkouts_are_erased(site):
    st, s, pay = site.app.state.store, site.app.state.settings, site.app.state.pdf_payments
    a, b = buy(site), buy(site, OTHER)
    pay.settle(st.sale(b["ref"])["session"])  # paid, but the buyer never came back
    assert tidy(st, s, None, time.time() + 3600, pay) == []
    assert tidy(st, s, None, time.time() + 2 * 86400, pay) == [a["ref"]]
    assert st.sale(a["ref"]) is None and st.sale(b["ref"])["paid_at"]


def sign(body, secret=SECRET, wid="msg_1", when=None):
    when = str(int(when or time.time()))
    mac = hmac.new(base64.b64decode(secret[6:]), f"{wid}.{when}.".encode() + body, hashlib.sha256).digest()
    return {"webhook-id": wid, "webhook-timestamp": when, "webhook-signature": "v1,bad v1," + base64.b64encode(mac).decode()}


def test_webhook_signature():
    body = b'{"type":"payment.succeeded"}'
    h = sign(body)
    ok = lambda h, b=body, secret=SECRET: dodo_webhook_is_real(b, h["webhook-id"], h["webhook-timestamp"], h["webhook-signature"], secret)
    assert ok(h)
    assert not ok(h, body + b" ")
    assert not ok(h, secret="")
    assert not ok(sign(body, when=time.time() - 900)), "an old message could be a replay"
    assert not ok(h | {"webhook-id": "msg_2"})
    assert not ok(h | {"webhook-signature": h["webhook-signature"].replace("v1,", "v2,")})


class FakeDodo:
    """Answers like Dodo's API reference. `state` changes what it says."""

    def __init__(self):
        self.asked, self.state = [], {"status": None, "product": "pdt_book", "session": "cks_1"}

    def __call__(self, req):
        self.asked.append(req)
        if req.method == "POST" and req.url.path == "/checkouts":
            return httpx.Response(200, json={"session_id": "cks_1", "checkout_url": "https://test.checkout.dodopayments.com/session/cks_1"})
        if req.url.path == "/checkouts/cks_1":
            paid = self.state["status"]
            return httpx.Response(200, json={"id": "cks_1", "payment_id": "pay_1" if paid else None, "payment_status": paid})
        if req.url.path == "/payments/pay_1":
            return httpx.Response(200, json={"payment_id": "pay_1", "status": self.state["status"], "total_amount": self.state.get("total", 29900), "currency": "INR",
                                             "checkout_session_id": self.state["session"], "customer": {"customer_id": "cus_1", "name": "Meera", "email": "meera@example.com", "phone_number": "+919876500000"},
                                             "product_cart": [{"product_id": self.state["product"], "quantity": 1}]})
        return httpx.Response(404, json={"code": "NOT_FOUND", "message": "Meera 98765"})


def test_dodo_sale(tmp_path):
    fake = FakeDodo()
    dodo = Dodo("dodo_test_x", "pdt_book", httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(fake)))
    with TestClient(make_app(settings(tmp_path, dodo_key="dodo_test_x", dodo_product="pdt_book"), pdf_payments=dodo), follow_redirects=False) as c:
        got = buy(c)
        assert got["url"].startswith("https://test.checkout.dodopayments.com/")
        sent = json.loads(fake.asked[0].content)
        assert sent["product_cart"] == [{"product_id": "pdt_book", "quantity": 1}] and sent["billing_address"] == {"country": "IN"} and sent["billing_currency"] == "INR"
        assert sent["cancel_url"] == sent["return_url"] + "&stopped=1"
        assert sent["return_url"] == f"http://testserver/paid?ref={got['ref']}" and sent["metadata"] == {"ref": got["ref"], "book": BOOK}
        assert sent["feature_flags"] == {"allow_phone_number_collection": True, "require_phone_number": True} and got["mode"] == "test"
        assert fake.asked[0].headers["idempotency-key"] == got["ref"]
        c.post("/api/pdf/checkout", json={"book": OTHER})
        assert "billing_currency" not in json.loads(fake.asked[-1].content)
        assert "billing_address" not in json.loads(fake.asked[-1].content), "outside India the buyer picks their country"
        status = lambda: c.get(f"/api/pdf/status/{got['ref']}").json()["paid"]
        assert not status()
        fake.state.update(status="succeeded", product="pdt_other")
        assert not status(), "a payment for something else does not count"
        fake.state.update(product="pdt_book", session="cks_9")
        assert not status(), "a payment from another checkout does not count"
        fake.state.update(session="cks_1")
        # The webhook must be signed, and even then the server asks Dodo itself.
        body = json.dumps({"type": "payment.succeeded", "data": {"metadata": {"ref": got["ref"]}}}).encode()
        assert c.post("/api/dodo", content=body).status_code == 400
        assert c.post("/api/dodo", content=body, headers=sign(body, "whsec_" + base64.b64encode(b"other").decode())).status_code == 400
        assert c.post("/api/dodo", content=body, headers=sign(body)).status_code == 200
        sale = c.app.state.store.sale(got["ref"])
        assert sale["payment"] == "pay_1" and sale["amount"] == 29900 and sale["currency"] == "INR"
        assert (sale["email"], sale["phone"]) == ("meera@example.com", "+919876500000")
        page = c.get("/admin", auth=ADMIN).text
        assert "₹299.00" in page and "meera@example.com" in page and "+919876500000" in page
        for told in (c.get(f"/api/pdf/status/{got['ref']}").text, c.get(f"/api/pdf/book/{BOOK}").text):
            assert "meera" not in told and "98765" not in told, "a buyer's details never leave the private page"
        assert c.get("/pay/pdf/cks_1").status_code == 404, "the stand-in page is gone once there are keys"


def test_dodo_down(tmp_path):
    dodo = Dodo("dodo_test_x", "pdt_book", httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(lambda r: httpx.Response(500, text="Meera"))))
    with TestClient(make_app(settings(tmp_path, dodo_key="dodo_test_x", dodo_product="pdt_book"), pdf_payments=dodo)) as c:
        r = c.post("/api/pdf/checkout", json={"book": BOOK})
        assert r.status_code == 502 and "Nothing was charged" in r.json()["problem"] and "Meera" not in r.text
        assert c.app.state.store.all_sales() == [], "a checkout that never opened is not kept"
    with pytest.raises(PaymentError, match="^HTTPStatusError 500$"):
        dodo.check("cks_1")


LIVE = {"payments": "live", "dodo_key": "dodo_live_x", "dodo_product": "pdt_book", "base_url": "https://allwesaid.com"}


def test_going_live_needs_every_setting(tmp_path):
    good = settings(tmp_path, **LIVE)
    assert good.check() is good
    for bad in ({"payments": "test"}, {"payments": "yes"}, {"dodo_key": "dodo_test_x"}, {"dodo_key": ""}, {"dodo_product": ""},
                {"dodo_webhook_secret": ""}, {"base_url": "http://allwesaid.com"}, {"sell": "print"}):
        with pytest.raises(SystemExit):
            settings(tmp_path, **LIVE | bad).check()


def test_live_pages_and_sales(tmp_path):
    s, test, fake = settings(tmp_path, **LIVE), settings(tmp_path), FakeDodo()
    for f in ("index", "make"):
        (s.site / f"{f}.html").write_text('<html lang="en"><p class="testbar"><span>Test version: no real payments.</span></p><main>Book</main></html>')
    assert str(Dodo("dodo_live_x", "p").http.base_url) == "https://live.dodopayments.com" and str(Dodo("dodo_test_x", "p").http.base_url) == "https://test.dodopayments.com"
    dodo = Dodo("dodo_live_x", "pdt_book", httpx.Client(base_url="https://live.dodopayments.com", transport=httpx.MockTransport(fake)))
    with TestClient(make_app(test), follow_redirects=False) as c:
        assert "Test version" in c.get("/").text and "data-pay" not in c.get("/").text
        c.post(buy(c)["url"] + "/pay")  # unlocked by a pretend payment
    with TestClient(make_app(s, pdf_payments=dodo)) as c:
        for path in ("/", "/make"):
            assert "Test version" not in c.get(path).text and '<html data-pay="live" lang="en">' in c.get(path).text and "Book" in c.get(path).text
        assert c.get(f"/api/pdf/book/{BOOK}").json() == {"paid": False}, "a test payment never opens a book once payments are live"
        assert buy(c)["mode"] == "live"
        fake.state.update(status="succeeded")
        assert c.get(f"/api/pdf/book/{BOOK}").json()["paid"]
        assert "This is real money" in c.get("/admin", auth=ADMIN).text


def test_a_free_order_with_a_discount_code_counts_as_paid():
    fake = FakeDodo()
    fake.state.update(status="succeeded", total=0)
    dodo = Dodo("dodo_test_x", "pdt_book", httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(fake)))
    assert dodo.check("cks_1")["amount"] == 0


def test_only_the_book_maker_may_show_the_payment_window(site):
    rule = lambda path: site.get(path).headers["content-security-policy"]
    assert "frame-src https:" in rule("/make") and "frame-ancestors 'none'" in rule("/make") and "script-src 'self' 'wasm-unsafe-eval';" in rule("/make")
    for path in ("/", "/paid", "/terms", "/admin", "/nothing"):
        assert "frame-src 'none'" in rule(path), path


def test_where_visits_come_from(site):
    say = lambda **x: site.post("/api/event", json=x).status_code
    assert say(what="visit") == say(what="visit", source="youtube") == say(what="chat_opened", source="youtube") == 204
    assert say(what="visit", source="my-own-name") == 422
    assert site.app.state.store.totals() == {"visit": 2, "visit:youtube": 1, "chat_opened": 1, "chat_opened:youtube": 1}
    assert "youtube" in site.get("/admin", auth=ADMIN).text


def test_sales_can_be_rebuilt_from_dodo(tmp_path, database):
    spec = importlib.util.spec_from_file_location("restore_sales", ROOT / "scripts/restore-sales.py")
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    pay = lambda n, meta, money="INR": {"payment_id": f"pay_{n}", "status": "succeeded", "total_amount": 29900, "currency": money, "created_at": "2027-01-05T10:00:00Z",
                                        "checkout_session_id": f"cks_{n}", "customer": {"email": "meera@example.com"}, "metadata": meta}
    first = [pay(n, {}) for n in range(99)] + [pay(100, {"ref": "AAAA2222", "book": BOOK})]
    pages = {"0": first, "1": [pay(101, {"ref": "BBBB3333", "book": OTHER}, "USD"), pay(102, {"ref": "x", "book": "'; DROP"})]}

    def answer(r):
        assert r.url.params["status"] == "succeeded" and r.url.params["product_id"] == "pdt_book"
        return httpx.Response(200, json={"items": pages[r.url.params["page_number"]]})
    dodo = Dodo("dodo_live_x", "pdt_book", httpx.Client(base_url="https://live.dodopayments.com", transport=httpx.MockTransport(answer)))
    st = Store(database, tmp_path / "data")
    try:
        added, there, unknown = tool.restore(st, dodo)
        assert (added, there, len(unknown)) == (2, 0, 100)
        assert tool.restore(st, dodo)[:2] == (0, 2), "running it again changes nothing"
        back = st.sales_for(BOOK, "dodo-live")[0]
        assert (back["ref"], back["payment"], back["email"], back["country"]) == ("AAAA2222", "pay_100", "meera@example.com", "IN") and back["paid_at"] == 1799143200
        assert st.sale("BBBB3333")["country"] == ""
    finally:
        st.close()


def test_only_test_keys():
    for bad in ({"dodo_key": "dodo_live_x", "dodo_product": "p"}, {"dodo_key": "dodo_test_x"}, {"dodo_webhook_secret": "plain"}, {"sell": "both"}):
        with pytest.raises(SystemExit):
            Settings(**{"razorpay_id": "", "razorpay_secret": "", "admin_password": "", "dodo_key": "", "dodo_product": "", "dodo_webhook_secret": ""} | bad).check()


def test_www_is_sent_to_the_main_address(tmp_path):
    s = Settings(sell="pdf", data=tmp_path, site=tmp_path, base_url="http://testserver", dodo_key="", dodo_product="", dodo_webhook_secret="")
    with TestClient(make_app(s), follow_redirects=False) as c:
        r = c.get("/make?a=1&b=2", headers={"host": "WWW.allwesaid.com"})
        assert (r.status_code, r.headers["location"]) == (308, "https://allwesaid.com/make?a=1&b=2")
        assert c.get("//evil.example/x", headers={"host": "www.allwesaid.com"}).headers["location"].startswith("https://allwesaid.com/")
        for host in ("allwesaid.com", "healthcheck.railway.app", "www.allwesaid.com.evil.example"):
            assert c.get("/healthz", headers={"host": host}).status_code == 200


def test_pretend_payments_do_not_carry_over(tmp_path):
    fake = FakeDodo()
    dodo = Dodo("dodo_test_x", "pdt_book", httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(fake)))
    with TestClient(make_app(settings(tmp_path)), follow_redirects=False) as c:
        c.post(buy(c)["url"] + "/pay")
        assert c.get(f"/api/pdf/book/{BOOK}").json()["paid"]
    with TestClient(make_app(settings(tmp_path, dodo_key="dodo_test_x", dodo_product="pdt_book"), pdf_payments=dodo)) as c:
        assert c.get(f"/api/pdf/book/{BOOK}").json() == {"paid": False}


def test_the_dodo_checker():
    spec = importlib.util.spec_from_file_location("check_dodo", ROOT / "scripts/check-dodo.py")
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)

    def dodo(tax, code=200, refuse=False):
        def answer(req):
            if req.url.path == "/checkouts":
                assert req.headers["authorization"] == "Bearer dodo_test_x"
                if refuse:
                    return httpx.Response(403, json={"code": "INSUFFICIENT_PERMISSION", "message": "Required: payments:write"})
                return httpx.Response(200, json={"session_id": "cks_1", "checkout_url": "https://test.checkout.dodopayments.com/session/cks_1"})
            india = json.loads(req.content)["billing_address"]["country"] == "IN"
            return httpx.Response(code, json={"total_price": (29900 if india else 900) + tax, "total_tax": tax, "currency": "INR" if india else "USD"})
        return httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(answer))

    assert [fine for fine, _ in tool.check("dodo_test_x", "pdt_book", dodo(0))] == [True, True, True]
    refused = tool.check("dodo_test_x", "pdt_book", dodo(0, refuse=True))[-1]
    assert not refused[0] and "403 INSUFFICIENT_PERMISSION" in refused[1] and "payments:write" in refused[1]
    wrong = tool.check("dodo_test_x", "pdt_book", dodo(5382))
    assert not wrong[0][0] and "INR 352.82" in wrong[0][1], "tax on top of the price is noticed"
    assert "does not accept" in tool.check("dodo_test_x", "pdt_book", dodo(0, 401))[0][1]
    assert "not a Dodo key" in tool.check("my-key", "pdt_book")[0][1]


def test_the_log_says_why_without_the_buyer(tmp_path, caplog):
    refuse = lambda r: httpx.Response(403, json={"code": "INSUFFICIENT_PERMISSION", "message": "Meera meera@example.com"})
    dodo = Dodo("dodo_test_x", "pdt_book", httpx.Client(base_url="https://test.dodopayments.com", transport=httpx.MockTransport(refuse)))
    with TestClient(make_app(settings(tmp_path, dodo_key="dodo_test_x", dodo_product="pdt_book"), pdf_payments=dodo)) as c:
        assert c.post("/api/pdf/checkout", json={"book": BOOK}).status_code == 502
    assert "403 INSUFFICIENT_PERMISSION" in caplog.text and "Meera" not in caplog.text


def test_a_copied_space_does_not_break_a_key(monkeypatch):
    monkeypatch.setenv("DODO_API_KEY", " dodo_test_x\n")
    monkeypatch.setenv("DODO_PRODUCT_ID", "pdt_book ")
    monkeypatch.setenv("BASE_URL", "https://allwesaid.com/ ")
    s = Settings()
    assert (s.dodo_key, s.dodo_product, s.base_url) == ("dodo_test_x", "pdt_book", "https://allwesaid.com")


def test_telling_search_engines_about_pages():
    spec = importlib.util.spec_from_file_location("indexnow", ROOT / "scripts/indexnow.py")
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    sent = []

    def web(key, code=200):
        def answer(req):
            if req.method == "POST":
                assert req.url.host == "api.indexnow.org"
                sent.append(json.loads(req.content))
                return httpx.Response(code)
            if req.url.path == "/sitemap.xml":
                return httpx.Response(200, text=f"<urlset><url><loc>{tool.SITE}/</loc></url><url><loc>{tool.SITE}/terms</loc></url></urlset>")
            return httpx.Response(200, text=key)
        return httpx.Client(transport=httpx.MockTransport(answer))

    assert not tool.tell(http=web("something else"))[0] and not sent, "nothing is sent before the key is live"
    assert not tool.tell(["/admin"], web(INDEXNOW))[0] and not sent, "only pages in the sitemap may be sent"
    assert tool.tell(http=web(INDEXNOW, 202))[0]
    assert sent[-1]["host"] == "allwesaid.com" and sent[-1]["urlList"] == [f"{tool.SITE}/", f"{tool.SITE}/terms"]
    assert tool.tell(["/terms"], web(INDEXNOW))[0] and sent[-1]["urlList"] == [f"{tool.SITE}/terms"]
    assert not tool.tell(http=web(INDEXNOW, 403))[0]
