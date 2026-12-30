"""Checks a Dodo key and product, test or live, before you put them on the server. Nothing is charged and nothing is saved.

    .venv/bin/python scripts/check-dodo.py

It asks for the key without showing it, then asks Dodo what a buyer in India and a buyer in the USA would pay.
Last, it opens one checkout with exactly the request the website sends, and leaves it unpaid.
"""
import getpass
import json
import os
import secrets
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server.payments import DODO_LIVE, DODO_TEST, Dodo, PaymentError  # noqa: E402

OFFER = json.loads((ROOT / "offer.json").read_text())
PDF = OFFER["pdf"]
SHOULD_BE = (("India", "IN", "INR", PDF["inr"]), ("USA", "US", "USD", PDF["usd"]))


def check(key, product, http=None):
    """Gives back a list of (is it fine, what to say)."""
    if not key.startswith(("dodo_test_", "dodo_live_")):
        return [(False, "This is not a Dodo key. It must start with dodo_test_ or dodo_live_.")]
    live = key.startswith("dodo_live_")
    http = http or httpx.Client(base_url=DODO_LIVE if live else DODO_TEST, timeout=20)
    http.headers["Authorization"] = f"Bearer {key}"
    said, replies = [], []
    for place, country, currency, price in SHOULD_BE:
        body = {"product_cart": [{"product_id": product, "quantity": 1}], "billing_address": {"country": country}, "billing_currency": currency}
        try:
            r = http.post("/checkouts/preview", json=body)
        except httpx.HTTPError as e:
            return [(False, f"Could not reach Dodo ({type(e).__name__}).")]
        if r.status_code == 401:
            return [(False, "Dodo does not accept this key. Copy it again, or make a new one.")]
        if r.status_code == 403:
            return [(False, "The key works but may not do this. Make a new one with write access.")]
        if r.status_code == 404:
            return [(False, f"Dodo does not know this product in {'live' if live else 'test'} mode. Check the product id.")]
        if r.status_code != 200:
            said.append((False, f"{place}: Dodo answered {r.status_code}: {r.text[:200]}"))
            continue
        got = r.json()
        total, tax, money = got["total_price"] / 100, (got.get("total_tax") or 0) / 100, got["currency"]
        fine = money == currency and total == price
        said.append((fine, f"{place}: the buyer pays {money} {total:.2f}, of which tax {tax:.2f}" + ("" if fine else f". The website says {currency} {price}.")))
    http.event_hooks = {"response": [replies.append]}
    ref = "CHECK" + secrets.token_hex(4).upper()
    try:
        Dodo(key, product, http).create(ref, "IN", f"{OFFER['site']}/paid?ref={ref}")
        said.append((True, "Checkout: Dodo opened the payment page"))
    except PaymentError as e:
        told = replies[-1].text[:300] if replies else ""
        said.append((False, f"Checkout: Dodo refused to open the payment page. {e}. {told}"))
    return said


if __name__ == "__main__":
    product = os.environ.get("DODO_PRODUCT_ID") or input("Product id (starts with pdt_): ").strip()
    key = os.environ.get("DODO_API_KEY") or getpass.getpass("API key (stays hidden while you paste): ").strip()
    result = check(key, product)
    for fine, words in result:
        print("OK  " if fine else "FIX ", words)
    sys.exit(not all(fine for fine, _ in result))
