"""Takes the payment on a hosted page. Real money moves only with PAYMENTS=live and a live Dodo key.

The PDF is paid through Dodo Payments, which sells it on our behalf in India and abroad. The printed book used Razorpay.
Without keys, a stand-in page on this site plays the payment company's part.
Either way a sale is marked paid only after this server has asked the payment company, never because the buyer's browser said so.
"""
import base64
import binascii
import hashlib
import hmac
import re
import secrets
import time

import httpx

from .settings import OFFER

API = "https://api.razorpay.com/v1/payment_links"
DODO_TEST = "https://test.dodopayments.com"
DODO_LIVE = "https://live.dodopayments.com"


class PaymentError(Exception):
    pass


def why(e):
    """The reason for our log: the kind of error, the status, and the company's own error code, such as INSUFFICIENT_PERMISSION.
    Never the rest of the reply, which can hold the buyer's details."""
    said = type(e).__name__
    if isinstance(e, httpx.HTTPStatusError):
        said += f" {e.response.status_code}"
        try:
            code = e.response.json().get("code")
        except (ValueError, AttributeError):
            code = None
        if isinstance(code, str) and re.fullmatch(r"[A-Z][A-Z_]{2,60}", code):
            said += f" {code}"
    return said


class StandIn:
    """Plays the part of the payment page until there is a Razorpay account. No money moves."""
    name = "stand-in"

    def __init__(self):
        self.paid_links = set()

    def create(self, order, attempt, back, expires):
        link = "demo_" + secrets.token_urlsafe(16)
        return link, f"/pay/test/{link}"

    def settle(self, link):
        self.paid_links.add(link)

    def check(self, link, amount):
        return "demo payment" if link in self.paid_links else None


class Razorpay:
    """https://razorpay.com/docs/api/payments/payment-links/create-standard/"""
    name = "razorpay-test"

    def __init__(self, key, secret, client=None):
        self.http = client or httpx.Client(auth=(key, secret), timeout=15)

    def _ask(self, method, url, **more):
        try:
            r = self.http.request(method, url, **more)
            r.raise_for_status()
            return r.json()
        except (httpx.HTTPError, ValueError) as e:
            # The reply can hold the buyer's details, so only its type is kept.
            raise PaymentError(why(e)) from None

    def create(self, order, attempt, back, expires):
        got = self._ask("POST", API + "/", json={
            "amount": order["price"] * 100, "currency": "INR", "accept_partial": False,
            "reference_id": f"{order['id']}-{attempt}", "description": f"{OFFER['name']}, printed chat book, order {order['id']}",
            "customer": {"name": order["name"], "contact": "+91" + order["phone"], "email": order["email"]},
            "notify": {"sms": False, "email": False}, "reminder_enable": False,
            "expire_by": int(expires), "callback_url": back, "callback_method": "get",
        })
        return got["id"], got["short_url"]

    def check(self, link, amount):
        """Asks Razorpay itself. Gives back the payment's id only when the full amount was paid in rupees."""
        got = self._ask("GET", f"{API}/{link}")
        if got.get("status") != "paid" or got.get("currency") != "INR" or got.get("amount_paid") != amount * 100:
            return None
        return next((p.get("payment_id") for p in got.get("payments") or [] if p.get("payment_id")), link)


def webhook_is_real(body: bytes, signature: str, secret: str) -> bool:
    want = hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()
    return bool(secret) and hmac.compare_digest(want.encode(), signature.encode())


# ---- the PDF ----

class PdfStandIn:
    """Plays Dodo's part until there is an account. No money moves."""
    name = "stand-in"

    def __init__(self):
        self.paid = set()

    def create(self, ref, country, back, book=""):
        session = "demo_" + secrets.token_urlsafe(16)
        return session, f"/pay/pdf/{session}"

    def settle(self, session):
        self.paid.add(session)

    def check(self, session):
        return {"payment": "demo payment", "amount": 0, "currency": "", "email": None, "phone": None} if session in self.paid else None


class Dodo:
    """https://docs.dodopayments.com/api-reference/checkout-sessions/create and /payments/get-payments-1"""

    def __init__(self, key, product, client=None):
        live = key.startswith("dodo_live_")  # the key itself says which side it belongs to
        self.name = "dodo-live" if live else "dodo-test"
        self.product = product
        self.http = client or httpx.Client(base_url=DODO_LIVE if live else DODO_TEST, headers={"Authorization": f"Bearer {key}"}, timeout=15)

    def _ask(self, method, url, **more):
        try:
            r = self.http.request(method, url, **more)
            r.raise_for_status()
            return r.json()
        except (httpx.HTTPError, ValueError) as e:
            raise PaymentError(why(e)) from None

    def create(self, ref, country, back, book=""):
        """Opens Dodo's checkout for one copy of the book. Dodo works out the price and tax from the buyer's country.
        Dodo always asks for an email. The fingerprint goes along so that a lost sales table can be rebuilt from Dodo's records."""
        body = {"product_cart": [{"product_id": self.product, "quantity": 1}], "return_url": back, "cancel_url": f"{back}&stopped=1", "metadata": {"ref": ref, "book": book},
                # Dodo shows the phone field only when it is required. Set "phone" to "off" in offer.json to ask for the email alone.
                "feature_flags": {"allow_phone_number_collection": OFFER["pdf"]["phone"] == "required", "require_phone_number": OFFER["pdf"]["phone"] == "required"}}
        if country:
            body |= {"billing_address": {"country": country}, "billing_currency": "INR"}  # only ever India; both are needed for UPI
        got = self._ask("POST", "/checkouts", json=body, headers={"Idempotency-Key": ref})
        if not got.get("session_id") or not got.get("checkout_url"):
            raise PaymentError("no checkout address")
        return got["session_id"], got["checkout_url"]

    def check(self, session):
        """Asks Dodo whether this checkout was paid, for our product. Gives the payment back, or None."""
        got = self._ask("GET", f"/checkouts/{session}")
        payment = got.get("payment_id")
        if not payment or got.get("payment_status") != "succeeded":
            return None
        p = self._ask("GET", f"/payments/{payment}")
        ours = any(i.get("product_id") == self.product for i in p.get("product_cart") or [])
        if p.get("status") != "succeeded" or not ours or p.get("checkout_session_id") not in (None, session):
            return None
        return self._kept(p, payment)

    @staticmethod
    def _kept(p, payment):
        """The few things we note about a payment. Everything else stays with Dodo."""
        who = p.get("customer") or {}
        short = lambda x, most: str(x).strip()[:most] or None if x else None
        return {"payment": str(payment), "amount": int(p.get("total_amount") or 0), "currency": str(p.get("currency") or ""),
                "email": short(who.get("email"), 200), "phone": short(who.get("phone_number"), 30)}

    def all_paid(self):
        """Every successful payment for our book, for rebuilding the sales table."""
        for page in range(1000):
            items = self._ask("GET", "/payments", params={"status": "succeeded", "product_id": self.product, "page_size": 100, "page_number": page}).get("items") or []
            for p in items:
                yield {**self._kept(p, p["payment_id"]), "meta": p.get("metadata") or {}, "session": p.get("checkout_session_id"),
                       "country": "IN" if p.get("currency") == "INR" else "", "when": p["created_at"]}
            if len(items) < 100:
                return


def dodo_webhook_is_real(body: bytes, wid: str, when: str, signature: str, secret: str, now=None) -> bool:
    """Standard Webhooks, as Dodo's documentation describes: HMAC-SHA256 of "id.timestamp.body", within five minutes."""
    if not (secret.startswith("whsec_") and wid and when.isdigit() and signature):
        return False
    if abs((now or time.time()) - int(when)) > 300:
        return False
    try:
        key = base64.b64decode(secret[6:], validate=True)
    except binascii.Error:
        return False
    want = base64.b64encode(hmac.new(key, f"{wid}.{when}.".encode() + body, hashlib.sha256).digest())
    return any(p.startswith("v1,") and hmac.compare_digest(p[3:].encode(), want) for p in signature.split())
