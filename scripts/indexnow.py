"""Tells Bing and the other IndexNow search engines that pages are new or changed. Run it after a deploy, not every day.

    .venv/bin/python scripts/indexnow.py                          every page in the live sitemap
    .venv/bin/python scripts/indexnow.py / /print-whatsapp-chat   only these pages

One request is enough: the search engines that take part pass it on to each other. Google is not one of them.
"""
import re
import sys
from pathlib import Path

import httpx

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from server.app import INDEXNOW, OFFER  # noqa: E402

SITE = OFFER["site"]
MEANS = {200: "Received.", 202: "Received. They still have to check the key file, which they do by themselves.",
         400: "They could not read the request.", 403: "They could not confirm the key file.",
         422: "An address is not on our site, or the key does not fit.", 429: "Asked too often. Try again tomorrow."}


def tell(only=(), http=None):
    """Gives back (did it work, what to say)."""
    http = http or httpx.Client(timeout=30)
    key_file = f"{SITE}/{INDEXNOW}.txt"
    r = http.get(key_file)
    if r.status_code != 200 or r.text.strip() != INDEXNOW:
        return False, "The key file is not on the live site yet. Push, wait for the deploy, then try again."
    pages = re.findall(r"<loc>([^<]+)</loc>", http.get(f"{SITE}/sitemap.xml").text)
    if only:
        wanted = [SITE + p for p in only]
        unknown = [w for w in wanted if w not in pages]
        if unknown:
            return False, "Not in the live sitemap: " + ", ".join(unknown)
        pages = wanted
    if not pages:
        return False, "The live sitemap is empty."
    r = http.post("https://api.indexnow.org/indexnow", json={"host": SITE.removeprefix("https://"), "key": INDEXNOW, "keyLocation": key_file, "urlList": pages})
    return r.status_code in (200, 202), "\n".join([*pages, "", f"{len(pages)} pages sent. Answer {r.status_code}: {MEANS.get(r.status_code, r.text[:200])}"])


if __name__ == "__main__":
    try:
        worked, words = tell(sys.argv[1:])
    except httpx.HTTPError as e:
        worked, words = False, f"Could not connect ({type(e).__name__}). Try again."
    print(words)
    sys.exit(not worked)
