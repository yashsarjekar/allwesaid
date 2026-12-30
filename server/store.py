"""Sales, orders and totals live in PostgreSQL. The two print files of a printed order sit in a folder on the server."""
import hashlib
import os
import re
import secrets
import shutil
import time

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool, PoolTimeout

LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # no 0/O or 1/I/L, so an order number can be read aloud
PARTS = ("inside", "cover")
STEPS = ("new", "paid", "printing", "sent", "delivered", "cancelled")
PERSONAL = ("name", "phone", "email", "line1", "line2", "city", "state", "pin", "title")

# Times are seconds since 1970. They need DOUBLE PRECISION: PostgreSQL's REAL is only exact to a minute or two.
TABLES = """
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, key_hash TEXT UNIQUE NOT NULL, step TEXT NOT NULL DEFAULT 'new', price INTEGER NOT NULL,
  name TEXT, phone TEXT, email TEXT, line1 TEXT, line2 TEXT, city TEXT, state TEXT, pin TEXT, title TEXT,
  pages INTEGER, agreed_at DOUBLE PRECISION NOT NULL, created DOUBLE PRECISION NOT NULL, expires DOUBLE PRECISION NOT NULL,
  pay_with TEXT, link TEXT, link_url TEXT, link_until DOUBLE PRECISION, attempt INTEGER NOT NULL DEFAULT 0, payment TEXT,
  paid_at DOUBLE PRECISION, sent_at DOUBLE PRECISION, delivered_at DOUBLE PRECISION, courier TEXT, tracking TEXT,
  files_gone DOUBLE PRECISION);
CREATE INDEX IF NOT EXISTS by_link ON orders(link);
CREATE TABLE IF NOT EXISTS sales (
  ref TEXT PRIMARY KEY, book TEXT NOT NULL, country TEXT, pay_with TEXT, session TEXT, url TEXT,
  created DOUBLE PRECISION NOT NULL, paid_at DOUBLE PRECISION, payment TEXT, amount INTEGER, currency TEXT);
ALTER TABLE sales ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE sales ADD COLUMN IF NOT EXISTS phone TEXT;
CREATE INDEX IF NOT EXISTS sales_by_book ON sales(book);
CREATE INDEX IF NOT EXISTS sales_by_session ON sales(session);
CREATE TABLE IF NOT EXISTS counts (day TEXT, what TEXT, n INTEGER NOT NULL, PRIMARY KEY (day, what));
"""


def hashed(key):
    return hashlib.sha256(key.encode()).hexdigest()


class Store:
    def __init__(self, url, folder):
        self.folder = folder
        folder.mkdir(parents=True, exist_ok=True)
        os.chmod(folder, 0o700)
        # A few open connections, each checked before use, so a database restart does not need a server restart.
        self.pool = ConnectionPool(url, min_size=1, max_size=5, timeout=10, open=True, check=ConnectionPool.check_connection,
                                   kwargs={"row_factory": dict_row, "connect_timeout": 5})
        try:
            self.pool.wait(timeout=15)
        except PoolTimeout:
            self.pool.close()
            raise SystemExit("Could not open the database in DATABASE_URL. The lines above say why.") from None
        with self.db() as db:
            db.execute("SELECT pg_advisory_xact_lock(4180)")  # two servers starting together must not both make the tables
            db.execute(TABLES)

    def db(self):
        """One transaction: saved at the end, or undone if anything goes wrong."""
        return self.pool.connection()

    def close(self):
        self.pool.close()

    def _find(self, table, where, value):
        if "\x00" in value:  # PostgreSQL text cannot hold this character, so nothing can match it
            return None
        with self.db() as db:
            return db.execute(f"SELECT * FROM {table} WHERE {where} = %s", (value,)).fetchone()

    def files(self, order_id):
        if not re.fullmatch(f"[{LETTERS}]{{8}}", order_id):
            raise ValueError("not an order number")
        return self.folder / "files" / order_id

    def add(self, details, price, hold_hours):
        now, key = time.time(), secrets.token_urlsafe(24)
        row = {**details, "price": price, "agreed_at": now, "created": now, "expires": now + hold_hours * 3600, "key_hash": hashed(key)}
        row["id"] = "".join(secrets.choice(LETTERS) for _ in range(8))
        with self.db() as db:
            db.execute(f"INSERT INTO orders ({','.join(row)}) VALUES ({','.join(f'%({k})s' for k in row)})", row)
        return row["id"], key

    def _one(self, where, value):
        return self._find("orders", where, value)

    def by_id(self, order_id):
        return self._one("id", order_id)

    def by_key(self, key):
        return self._one("key_hash", hashed(key))

    def by_link(self, link):
        return self._one("link", link)

    def all(self):
        with self.db() as db:
            return db.execute("SELECT * FROM orders ORDER BY created DESC").fetchall()

    def change(self, order_id, only_from=None, **new):
        """Changes an order. With `only_from`, nothing happens unless the order is at that step. Says whether it changed."""
        sets, args = ",".join(f"{k}=%s" for k in new), [*new.values(), order_id]
        more = ""
        if only_from:
            more = " AND step = ANY(%s)"
            args.append(list(only_from))
        with self.db() as db:
            return db.execute(f"UPDATE orders SET {sets} WHERE id=%s{more}", args).rowcount == 1

    def paid(self, order_id, payment):
        """True only the first time, so a payment told to us twice is counted once."""
        return self.change(order_id, only_from=("new",), step="paid", payment=payment, paid_at=time.time())

    def erase_files(self, order_id):
        shutil.rmtree(self.files(order_id), ignore_errors=True)
        self.change(order_id, files_gone=time.time())

    def erase(self, order_id):
        """Removes an order that was never paid, with everything in it."""
        shutil.rmtree(self.files(order_id), ignore_errors=True)
        with self.db() as db:
            db.execute("DELETE FROM orders WHERE id=%s AND step='new'", (order_id,))

    # ---- PDF sales. `book` is a fingerprint made on the buyer's device: it cannot be turned back into the chat. ----

    def add_sale(self, book, country, pay_with):
        ref = "".join(secrets.choice(LETTERS) for _ in range(8))
        with self.db() as db:
            db.execute("INSERT INTO sales (ref, book, country, pay_with, created) VALUES (%s,%s,%s,%s,%s)", (ref, book, country, pay_with, time.time()))
        return ref

    def _sale(self, where, value):
        return self._find("sales", where, value)

    def sale(self, ref):
        return self._sale("ref", ref) if re.fullmatch(f"[{LETTERS}]{{8}}", ref or "") else None

    def sale_by_session(self, session):
        return self._sale("session", session)

    def sales_for(self, book, pay_with, most=5):
        """Only sales made through `pay_with`, so a pretend or test payment never opens a book once real payments are on."""
        with self.db() as db:
            return db.execute("SELECT * FROM sales WHERE book=%s AND pay_with=%s ORDER BY paid_at IS NULL, created DESC LIMIT %s", (book, pay_with, most)).fetchall()

    def all_sales(self):
        with self.db() as db:
            return db.execute("SELECT * FROM sales ORDER BY created DESC").fetchall()

    def set_sale(self, ref, **new):
        with self.db() as db:
            db.execute(f"UPDATE sales SET {','.join(f'{k}=%s' for k in new)} WHERE ref=%s", [*new.values(), ref])

    def sale_paid(self, ref, payment, amount, currency, email=None, phone=None):
        """True only the first time, so a payment told to us twice is counted once."""
        with self.db() as db:
            return db.execute("UPDATE sales SET paid_at=%s, payment=%s, amount=%s, currency=%s, email=%s, phone=%s WHERE ref=%s AND paid_at IS NULL",
                              (time.time(), payment, amount, currency, email, phone, ref)).rowcount == 1

    def restore_sale(self, ref, book, country, pay_with, session, when, payment, amount, currency, email, phone):
        """Puts back a sale that Dodo knows and this table does not. Never changes a row that is already paid."""
        with self.db() as db:
            return db.execute("""INSERT INTO sales (ref, book, country, pay_with, session, created, paid_at, payment, amount, currency, email, phone)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) ON CONFLICT (ref) DO UPDATE SET paid_at=EXCLUDED.paid_at, payment=EXCLUDED.payment,
                amount=EXCLUDED.amount, currency=EXCLUDED.currency, email=EXCLUDED.email, phone=EXCLUDED.phone WHERE sales.paid_at IS NULL""",
                              (ref, book, country, pay_with, session, when, when, payment, amount, currency, email, phone)).rowcount == 1

    def erase_sale(self, ref):
        with self.db() as db:
            db.execute("DELETE FROM sales WHERE ref=%s AND paid_at IS NULL", (ref,))

    def count(self, what):
        day = time.strftime("%Y-%m-%d", time.gmtime(time.time() + 19800))  # Indian time
        with self.db() as db:
            db.execute("INSERT INTO counts VALUES (%s,%s,1) ON CONFLICT (day, what) DO UPDATE SET n = counts.n + 1", (day, what))

    def totals(self):
        with self.db() as db:
            return {r["what"]: r["n"] for r in db.execute("SELECT what, SUM(n) AS n FROM counts GROUP BY what")}


def tidy(store, settings, payments, now=None, pdf_payments=None):
    """Erases what we promised not to keep. Runs when the server starts and then every hour."""
    now, gone = now or time.time(), []
    # A checkout that was never paid. Someone may have paid without coming back, so ask first.
    for sale in store.all_sales():
        if sale["paid_at"] or sale["created"] > now - settings.hold_hours * 3600:
            continue
        if sale["session"] and pdf_payments:
            try:
                got = pdf_payments.check(sale["session"])
            except Exception:
                continue
            if got:
                store.sale_paid(sale["ref"], **got)
                continue
        store.erase_sale(sale["ref"])
        gone.append(sale["ref"])
    # A file that was still arriving when the server stopped.
    for half in (store.folder / "files").glob("*/*.part"):
        if half.stat().st_mtime < now - 3600:
            half.unlink(missing_ok=True)
    for o in store.all():
        if o["step"] == "new" and o["expires"] < now:
            if o["link"]:
                # Someone may have paid without coming back to the site. Never erase a paid order.
                try:
                    payment = payments.check(o["link"], o["price"])
                except Exception:
                    continue
                if payment:
                    store.paid(o["id"], payment)
                    continue
            store.erase(o["id"])
            gone.append(o["id"])
        elif not o["files_gone"] and (
            (o["delivered_at"] and o["delivered_at"] + settings.keep_after_delivery_days * 86400 < now)
            or (o["sent_at"] and o["sent_at"] + settings.keep_after_sending_days * 86400 < now)
            or o["step"] == "cancelled"
        ):
            store.erase_files(o["id"])
            gone.append(o["id"])
    return gone


def look_at_pdf(path):
    """Page count and page size of a file made by our own page. Gives None for anything else."""
    size = path.stat().st_size
    with path.open("rb") as f:
        if f.read(5) != b"%PDF-":
            return None
        f.seek(max(0, size - 3_000_000))
        tail = f.read()
    if not tail.rstrip().endswith(b"%%EOF"):
        return None
    trees = re.findall(rb"/Type/Pages/MediaBox\[0 0 (\d{1,5}(?:\.\d{1,20})?) (\d{1,5}(?:\.\d{1,20})?)\]/Count (\d{1,5})/", tail)
    if len(trees) != 1:
        return None
    w, h, n = trees[0]
    return {"width": float(w), "height": float(h), "pages": int(n)}
