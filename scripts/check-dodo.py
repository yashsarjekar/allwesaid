"""Checks a Dodo test key and product before you put them on the server. Nothing is charged and nothing is saved.

    .venv/bin/python scripts/check-dodo.py

It asks for the key without showing it, then asks Dodo what a buyer in India and a buyer in the USA would pay.
"""
import getpass
import json
import os
import sys
from pathlib import Path

import httpx

PDF = json.loads((Path(__file__).resolve().parent.parent / "offer.json").read_text())["pdf"]
SHOULD_BE = (("India", "IN", "INR", PDF["inr"]), ("USA", "US", "USD", PDF["usd"]))


def check(key, product, http=None):
    """Gives back a list of (is it fine, what to say)."""
    if not key.startswith("dodo_test_"):
        return [(False, "This is not a test key. It must start with dodo_test_. Switch Dodo to test mode and make one there.")]
    http = http or httpx.Client(base_url="https://test.dodopayments.com", timeout=20)
    said = []
    for place, country, currency, price in SHOULD_BE:
        body = {"product_cart": [{"product_id": product, "quantity": 1}], "billing_address": {"country": country}, "billing_currency": currency}
        try:
            r = http.post("/checkouts/preview", json=body, headers={"Authorization": f"Bearer {key}"})
        except httpx.HTTPError as e:
            return [(False, f"Could not reach Dodo ({type(e).__name__}).")]
        if r.status_code == 401:
            return [(False, "Dodo does not accept this key. Copy it again, or make a new one.")]
        if r.status_code == 403:
            return [(False, "The key works but may not do this. Make a new one with write access.")]
        if r.status_code == 404:
            return [(False, "Dodo does not know this product in test mode. Check the product id.")]
        if r.status_code != 200:
            said.append((False, f"{place}: Dodo answered {r.status_code}: {r.text[:200]}"))
            continue
        got = r.json()
        total, tax, money = got["total_price"] / 100, (got.get("total_tax") or 0) / 100, got["currency"]
        fine = money == currency and total == price
        said.append((fine, f"{place}: the buyer pays {money} {total:.2f}, of which tax {tax:.2f}" + ("" if fine else f". The website says {currency} {price}.")))
    return said


if __name__ == "__main__":
    product = os.environ.get("DODO_PRODUCT_ID") or input("Product id (starts with pdt_): ").strip()
    key = os.environ.get("DODO_API_KEY") or getpass.getpass("Test API key (stays hidden while you paste): ").strip()
    result = check(key, product)
    for fine, words in result:
        print("OK  " if fine else "FIX ", words)
    sys.exit(not all(fine for fine, _ in result))
