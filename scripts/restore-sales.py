"""Rebuilds the sales table from Dodo's records, for the day the database is lost. It only adds what is missing.

    DATABASE_URL=... DODO_PRODUCT_ID=... .venv/bin/python scripts/restore-sales.py

It asks for the Dodo key without showing it. The key decides the side: a live key restores live sales, a test key test sales.
Run it as often as you like: a sale that is already there is left alone.
"""
import getpass
import os
import re
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server.payments import Dodo  # noqa: E402
from server.store import LETTERS, Store  # noqa: E402


def restore(store, dodo):
    """Gives back how many sales were added, how many were already there, and the payments that cannot be matched to a chat."""
    added, there, unknown = 0, 0, []
    for p in dodo.all_paid():
        meta, when = p.pop("meta"), datetime.fromisoformat(p.pop("when").replace("Z", "+00:00")).timestamp()
        ref, book = str(meta.get("ref", "")), str(meta.get("book", ""))
        if not re.fullmatch(f"[{LETTERS}]{{8}}", ref) or not re.fullmatch("[0-9a-f]{64}", book):
            unknown.append(p["payment"])  # paid before we sent the fingerprint along, or not from the website
        elif store.restore_sale(ref=ref, book=book, pay_with=dodo.name, when=when, **p):
            added += 1
        else:
            there += 1
    return added, there, unknown


if __name__ == "__main__":
    product = os.environ.get("DODO_PRODUCT_ID") or input("Product id (starts with pdt_): ").strip()
    key = os.environ.get("DODO_API_KEY") or getpass.getpass("Dodo API key (stays hidden while you paste): ").strip()
    if not os.environ.get("DATABASE_URL"):
        sys.exit("Set DATABASE_URL to the database to fill.")
    store = Store(os.environ["DATABASE_URL"], ROOT / "data")
    try:
        added, there, unknown = restore(store, Dodo(key, product))
    finally:
        store.close()
    print(f"Added {added}. Already there {there}.")
    if unknown:
        print(f"{len(unknown)} could not be matched to a chat: {', '.join(unknown)}")
