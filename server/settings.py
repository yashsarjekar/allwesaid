"""Everything that can change between your Mac and the live site. Secrets come from environment variables only."""
import json
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# One small file holds the price and page limits, so the website and the server cannot disagree.
OFFER = json.loads((ROOT / "offer.json").read_text())


def env(name, default=""):
    """A setting, without a space or line break that was copied along with it."""
    return os.environ.get(name, default).strip()


@dataclass
class Settings:
    database_url: str = field(default_factory=lambda: env("DATABASE_URL", ""), repr=False)  # holds a password
    data: Path = field(default_factory=lambda: Path(os.environ.get("DATA_DIR", ROOT / "data")))  # the files of printed books
    site: Path = field(default_factory=lambda: ROOT / "dist")
    base_url: str = field(default_factory=lambda: env("BASE_URL", "http://127.0.0.1:4180").rstrip("/"))
    admin_password: str = field(default_factory=lambda: os.environ.get("ADMIN_PASSWORD", ""))
    razorpay_id: str = field(default_factory=lambda: env("RAZORPAY_KEY_ID", ""))
    razorpay_secret: str = field(default_factory=lambda: env("RAZORPAY_KEY_SECRET", ""))
    webhook_secret: str = field(default_factory=lambda: env("RAZORPAY_WEBHOOK_SECRET", ""))
    dodo_key: str = field(default_factory=lambda: env("DODO_API_KEY", ""))
    dodo_product: str = field(default_factory=lambda: env("DODO_PRODUCT_ID", ""))
    dodo_webhook_secret: str = field(default_factory=lambda: env("DODO_WEBHOOK_SECRET", ""))
    payments: str = field(default_factory=lambda: env("PAYMENTS", "test"))  # "live" takes real money, and needs a live key
    # Set to 1 only behind a host such as Railway that writes the visitor's address in X-Real-IP.
    trust_proxy: bool = field(default_factory=lambda: env("TRUST_PROXY") == "1")
    search_open: bool = field(default_factory=lambda: env("SEARCH") == "open")  # let search engines list the site

    # "pdf": sell the book as a file, worldwide. "print": the printed book in India, kept for later.
    sell: str = OFFER["sell"]
    price: int = OFFER["print"]["price"]          # rupees, delivery included
    pages_least: int = OFFER["print"]["least"]    # the shortest hard cover we have a printing price for
    pages_most: int = OFFER["print"]["most"]
    inside_most: int = 120_000_000   # bytes
    cover_most: int = 5_000_000
    hold_hours: int = 24         # an unpaid order is erased after this
    keep_after_delivery_days: int = 7
    keep_after_sending_days: int = 45

    def check(self):
        """Stops the server from starting in a way that could take real money or leave a door open."""
        if bool(self.razorpay_id) != bool(self.razorpay_secret):
            raise SystemExit("Set both RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or neither.")
        if self.razorpay_id and not self.razorpay_id.startswith("rzp_test_"):
            raise SystemExit("This version takes test payments only. RAZORPAY_KEY_ID must start with rzp_test_.")
        if self.admin_password and len(self.admin_password) < 12:
            raise SystemExit("ADMIN_PASSWORD must have at least 12 characters.")
        if self.payments not in ("test", "live"):
            raise SystemExit("PAYMENTS must be test or live.")
        # Two settings must agree before real money can move, so one pasted key is never enough.
        if self.dodo_key and not self.dodo_key.startswith(f"dodo_{self.payments}_"):
            raise SystemExit(f"PAYMENTS is {self.payments}, so DODO_API_KEY must start with dodo_{self.payments}_.")
        if self.payments == "live":
            if not (self.dodo_key and self.dodo_product and self.dodo_webhook_secret):
                raise SystemExit("Live payments need DODO_API_KEY, DODO_PRODUCT_ID and DODO_WEBHOOK_SECRET, all from Dodo's live mode.")
            if not self.base_url.startswith("https://"):
                raise SystemExit("Live payments need BASE_URL to start with https://.")
            if self.sell != "pdf":
                raise SystemExit("Only the PDF can be sold with live payments.")
        if self.dodo_key and not self.dodo_product:
            raise SystemExit("Set DODO_PRODUCT_ID too: the product you made in Dodo's dashboard.")
        if self.dodo_webhook_secret and not self.dodo_webhook_secret.startswith("whsec_"):
            raise SystemExit("DODO_WEBHOOK_SECRET must start with whsec_.")
        if self.sell not in ("pdf", "print"):
            raise SystemExit('"sell" in offer.json must be "pdf" or "print".')
        if not self.database_url.startswith(("postgresql://", "postgres://")):
            raise SystemExit("Set DATABASE_URL to a PostgreSQL address, such as postgresql://localhost/allwesaid.")
        return self
