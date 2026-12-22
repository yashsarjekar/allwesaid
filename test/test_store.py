"""What the PostgreSQL store promises, apart from any page."""
import time
from concurrent.futures import ThreadPoolExecutor

import psycopg
import pytest
from fastapi.testclient import TestClient

from server.app import make_app
from server.settings import Settings
from server.store import Store

BOOK = "a" * 64


def test_sales_survive_a_restart(database, tmp_path):
    a = Store(database, tmp_path)
    before = time.time()
    ref = a.add_sale(BOOK, "IN", "test")
    a.sale_paid(ref, "pay_1", 29900, "INR")
    a.count("visit")
    a.count("visit")
    a.close()
    b = Store(database, tmp_path)  # makes the tables only if they are missing
    sale = b.sales_for(BOOK, "test")[0]
    assert (sale["ref"], sale["payment"], sale["amount"], sale["currency"]) == (ref, "pay_1", 29900, "INR")
    assert 0 <= sale["created"] - before < 5 and 0 <= sale["paid_at"] - before < 5, "times are kept exactly, not to the nearest minute"
    assert b.totals() == {"visit": 2}
    b.close()


def test_many_at_once(database, tmp_path):
    with ThreadPoolExecutor(4) as many:
        stores = list(many.map(lambda _: Store(database, tmp_path), range(4)))  # an old and a new server overlap during a deploy
    ref = stores[0].add_sale(BOOK, "", "test")
    with ThreadPoolExecutor(20) as many:
        first = list(many.map(lambda i: stores[i % 4].sale_paid(ref, "pay_1", 900, "USD"), range(20)))
        list(many.map(lambda i: stores[i % 4].count("visit"), range(40)))
    assert first.count(True) == 1, "a payment told to us many times at once is counted once"
    assert stores[0].totals() == {"visit": 40}
    for s in stores:
        s.close()


def test_paid_sales_come_first(database, tmp_path):
    s = Store(database, tmp_path)
    paid = s.add_sale(BOOK, "IN", "test")
    s.sale_paid(paid, "pay_1", 29900, "INR")
    for _ in range(6):
        s.add_sale(BOOK, "IN", "test")
    assert s.sales_for(BOOK, "test")[0]["ref"] == paid, "many unpaid tries must not hide the paid one"
    s.erase_sale(paid)
    assert s.sale(paid), "a paid sale is never erased"
    s.close()


def app(tmp_path):
    (tmp_path / "404.html").write_text("missing")
    return make_app(Settings(sell="pdf", data=tmp_path, site=tmp_path, admin_password="", razorpay_id="", razorpay_secret="", dodo_key="", dodo_product="", dodo_webhook_secret=""))


def test_odd_addresses(tmp_path):
    with TestClient(app(tmp_path)) as c:
        assert c.get("/pay/pdf/%00").status_code == 404
        assert c.get("/pay/pdf/x'%20OR%201=1--").status_code == 404


def test_database_down_and_back(database, postgres, tmp_path):
    name = database.rsplit("/", 1)[1]
    with TestClient(app(tmp_path)) as c, psycopg.connect(f"{postgres}/postgres", autocommit=True) as boss:
        c.app.state.store.pool.timeout = 1
        assert c.get("/healthz").status_code == 200
        # A database restart cuts every connection. The next visitor must not notice.
        boss.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s", (name,))
        assert c.get("/healthz").status_code == 200
        # While it is away, people get a plain sorry, with nothing about the database in it.
        boss.execute(f"ALTER DATABASE {name} ALLOW_CONNECTIONS false")
        boss.execute("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = %s", (name,))
        r = c.post("/api/pdf/checkout", json={"book": BOOK, "country": "IN"})
        assert r.status_code == 503 and r.json()["problem"].startswith("Something is not working on our side") and name not in r.text


def test_needs_postgres():
    for bad in ("", "sqlite:///orders.db", "mysql://x"):
        with pytest.raises(SystemExit, match="DATABASE_URL"):
            Settings(razorpay_id="", razorpay_secret="", dodo_key="", dodo_product="", dodo_webhook_secret="", admin_password="", database_url=bad).check()
    assert "hunter2" not in repr(Settings(database_url="postgresql://u:hunter2@h/d")), "the password must not reach a log"
