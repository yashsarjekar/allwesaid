"""The server. Serves the built pages, opens the payment page for a PDF and says when it is paid.
The printed book (orders, print files, Razorpay) is kept for later and runs only when offer.json says "sell": "print".

Run on this computer:  npm run site
"""
import asyncio
import html
import json
import logging
import mimetypes
import re
import shutil
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated, Literal

import psycopg
from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, StringConstraints, field_validator
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import Headers
from starlette.exceptions import HTTPException as WebError

from .admin import admin_pages
from .payments import Dodo, PaymentError, PdfStandIn, Razorpay, StandIn, dodo_webhook_is_real, webhook_is_real
from .settings import OFFER, ROOT, Settings
from .store import PARTS, Store, look_at_pdf, tidy

log = logging.getLogger("orders")
STATES = json.loads((ROOT / "src/web/states.json").read_text())
PAGES = {"/": "index.html", "/make": "make.html", "/privacy": "privacy.html", "/terms": "terms.html", "/refunds": "refunds.html",
         "/contact": "contact.html", "/print-whatsapp-chat": "print-whatsapp-chat.html", "/whatsapp-chat-to-pdf": "whatsapp-chat-to-pdf.html",
         "/how-to-export-whatsapp-chat": "how-to-export-whatsapp-chat.html", "/whatsapp-chat-book-gift": "whatsapp-chat-book-gift.html",
         "/whatsapp-chat-ka-print-kaise-nikale": "whatsapp-chat-ka-print-kaise-nikale.html"}
MOVED = {"/print-it": "/print-whatsapp-chat"}  # old addresses, sent on for good (301)
SELLING = {"pdf": {"/paid": "paid.html"}, "print": {"/order": "order.html"}}
BOOK = r"[0-9a-f]{64}"
CSP = ("default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; worker-src 'self'; "
       "connect-src 'self'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")
LOOSE = ("emoji.json", "icon.svg", "example-chat.zip", "sitemap.xml")
INDEXNOW = "436339a3000054764475c3656afbfaa1"  # proves to Bing and others that we own the site (scripts/indexnow.py). It opens nothing, so it need not be a secret.
WWW = "www." + OFFER["site"].removeprefix("https://")
# Where a visit came from. A short fixed list, so nobody can fill the table with made-up names.
FROM = Literal["", "youtube", "instagram", "x", "linkedin", "reddit", "whatsapp", "producthunt", "hackernews", "facebook", "google", "bing", "other"]
TESTBAR = re.compile(r'<p class="testbar">.*?</p>', re.S)
EVENTS = Literal["visit", "chat_opened", "book_read", "order_started", "downloaded", "example_downloaded"]


def text(least, most):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=least, max_length=most)]


def packed(path, headers):
    """The build leaves a compressed copy beside each large file. The emoji drawings shrink to about a quarter."""
    small = Path(f"{path}.gz")
    if "gzip" not in headers.get("accept-encoding", "") or not small.is_file():
        return None
    kind = mimetypes.guess_type(path)[0] or "application/octet-stream"
    return FileResponse(small, media_type=kind, headers={"Content-Encoding": "gzip", "Vary": "Accept-Encoding"})


class Packed(StaticFiles):
    async def get_response(self, path, scope):
        r = await super().get_response(path, scope)
        if r.status_code == 200 and isinstance(r, FileResponse):
            return packed(r.path, Headers(scope=scope)) or r
        return r


class NewOrder(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: text(2, 80)
    phone: str
    email: text(5, 120)
    line1: text(4, 120)
    line2: text(0, 120) = ""
    city: text(2, 60)
    state: str
    pin: str
    title: text(1, 160)
    agreed: Literal[True]

    @field_validator("name", "line1", "line2", "city", "title")
    @classmethod
    def plain(cls, v):
        if re.search(r"[\x00-\x1f\x7f‪-‮⁦-⁩]", v):
            raise ValueError("has characters that cannot be printed")
        return v

    @field_validator("phone")
    @classmethod
    def indian_mobile(cls, v):
        digits = re.sub(r"[\s()-]", "", v)
        digits = re.sub(r"^(\+91|0091|91(?=\d{10}$)|0(?=\d{10}$))", "", digits)
        if not re.fullmatch(r"[6-9][0-9]{9}", digits):
            raise ValueError("Enter a 10-digit Indian mobile number.")
        return digits

    @field_validator("email")
    @classmethod
    def looks_like_email(cls, v):
        if not re.fullmatch(r"[^\s@<>\"',;]+@[^\s@<>\"',;]+\.[A-Za-z]{2,}", v):
            raise ValueError("Enter a full email address.")
        return v

    @field_validator("pin")
    @classmethod
    def indian_pin(cls, v):
        v = v.replace(" ", "")
        if not re.fullmatch(r"[1-9][0-9]{5}", v):
            raise ValueError("Enter a 6-digit PIN code.")
        return v

    @field_validator("state")
    @classmethod
    def indian_state(cls, v):
        if v not in STATES:
            raise ValueError("Choose a state.")
        return v


class Checkout(BaseModel):
    model_config = ConfigDict(extra="forbid")
    book: Annotated[str, StringConstraints(pattern=f"^{BOOK}$")]
    country: Literal["IN", ""] = ""  # all we need to know: India, or somewhere else


class Event(BaseModel):
    what: EVENTS
    source: FROM = ""


class Limits:
    """Counts requests for each visitor in memory. Enough for one small server."""

    def __init__(self):
        self.seen = defaultdict(deque)

    def ask(self, who, what, most, seconds):
        now, q = time.monotonic(), self.seen[(who, what)]
        while q and q[0] < now - seconds:
            q.popleft()
        if len(q) >= most:
            raise HTTPException(429, "Too many tries. Please wait a few minutes and try again.")
        q.append(now)
        if len(self.seen) > 20_000:
            self.seen.clear()


def make_app(settings: Settings | None = None, payments=None, pdf_payments=None) -> FastAPI:
    s = (settings or Settings()).check()
    store = Store(s.database_url, s.data)
    pay = payments or (Razorpay(s.razorpay_id, s.razorpay_secret) if s.razorpay_id else StandIn())
    pdfpay = pdf_payments or (Dodo(s.dodo_key, s.dodo_product) if s.dodo_key else PdfStandIn())
    limits = Limits()

    async def every_hour():
        while True:
            try:
                await run_in_threadpool(tidy, store, s, pay, None, pdfpay)
            except Exception as e:  # one bad hour must not stop the next one
                log.error("tidy failed: %s", type(e).__name__)
            await asyncio.sleep(3600)

    @asynccontextmanager
    async def life(_):
        job = asyncio.create_task(every_hour())
        yield
        job.cancel()
        await run_in_threadpool(store.close)

    app = FastAPI(lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
    app.state.store, app.state.payments, app.state.pdf_payments, app.state.settings = store, pay, pdfpay, s

    def visitor(request):
        if s.trust_proxy and request.headers.get("x-real-ip"):
            return request.headers["x-real-ip"]
        return request.client.host if request.client else "?"

    # ---- errors and headers ----

    def page(name, status=200):
        f = s.site / name
        if not f.is_file():
            if status == 404:
                return HTMLResponse("<h1>Page not found</h1>", 404)
            return HTMLResponse("<h1>The pages are not built yet</h1><p>Run <code>npm run build</code>.</p>", 503)
        text = f.read_text("utf-8")
        if s.payments == "live":  # the pages are built with the yellow test bar; real payments take it away
            text = TESTBAR.sub("", text).replace("<html ", '<html data-pay="live" ', 1)
        r = HTMLResponse(text, status)
        if name == "make.html":
            # Dodo's payment window opens inside this page. A bank may show its own page in that window, at an address we cannot know.
            r.headers["Content-Security-Policy"] = CSP.replace("frame-src 'none'", "frame-src https:")
        return r

    @app.exception_handler(WebError)
    async def web_error(request, e):
        if request.url.path.startswith("/api/"):
            return JSONResponse({"problem": e.detail}, e.status_code, headers=e.headers)
        if e.status_code == 404:
            return page("404.html", 404)
        return HTMLResponse(f"<h1>{e.status_code}</h1><p>{html.escape(str(e.detail))}</p>", e.status_code, headers=e.headers)

    @app.exception_handler(psycopg.OperationalError)
    async def no_database(request, e):
        log.error("database: %s", type(e).__name__)
        sorry = "Something is not working on our side. Please try again in a minute."
        return JSONResponse({"problem": sorry}, 503) if request.url.path.startswith("/api/") else HTMLResponse(f"<h1>Sorry</h1><p>{sorry}</p>", 503)

    @app.exception_handler(RequestValidationError)
    async def bad_details(_, e):
        fields = {}
        for x in e.errors():
            where = str(x["loc"][-1])
            msg = x["msg"].removeprefix("Value error, ")
            fields[where] = msg if x["type"] == "value_error" else {"string_too_short": "Please fill this in.", "string_too_long": "This is too long."}.get(x["type"], "Please check this.")
        return JSONResponse({"problem": "Please check the details you entered.", "fields": fields}, 422)

    @app.middleware("http")
    async def headers(request, call_next):
        if request.headers.get("host", "").lower().split(":")[0] == WWW:  # one address for the site, so people and search engines see one
            query = f"?{request.url.query}" if request.url.query else ""
            r = RedirectResponse(OFFER["site"] + request.url.path + query, 308)
        else:
            r = await call_next(request)
        h = r.headers
        h["X-Content-Type-Options"] = "nosniff"
        h["X-Frame-Options"] = "DENY"
        h["Referrer-Policy"] = "no-referrer"
        h["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if not s.search_open:
            h["X-Robots-Tag"] = "noindex"  # nothing is listed by search engines before launch
        # The text engine is WebAssembly, which needs its own permission here.
        h.setdefault("Content-Security-Policy", CSP)
        if s.base_url.startswith("https://"):
            h["Strict-Transport-Security"] = "max-age=31536000"
        path = request.url.path
        if path.startswith("/assets/"):
            h["Cache-Control"] = "public, max-age=31536000, immutable"
        elif path.startswith(("/fonts/", "/pictures/", "/emoji")):
            h["Cache-Control"] = "public, max-age=86400"
        else:
            h["Cache-Control"] = "no-store" if path.startswith(("/api/", "/admin", "/pay/", "/paid")) else "no-cache"
        return r

    @app.post("/api/event", status_code=204)
    def event(e: Event, request: Request):
        limits.ask(visitor(request), "event", 60, 600)
        store.count(e.what)
        if e.source:
            store.count(f"{e.what}:{e.source}")
        return Response(status_code=204)

    # ---- the PDF ----

    def settle_sale(sale):
        """Asks the payment company whether this checkout was paid, and notes it."""
        if not sale["paid_at"] and sale["session"] and sale["pay_with"] == pdfpay.name:
            got = pdfpay.check(sale["session"])
            if got and store.sale_paid(sale["ref"], **got):
                store.count("paid")
        return store.sale(sale["ref"]) or sale

    if s.sell == "pdf":
        @app.post("/api/pdf/checkout")
        def checkout(c: Checkout, request: Request):
            limits.ask(visitor(request), "checkout", 20, 3600)
            ref = store.add_sale(c.book, c.country, pdfpay.name)
            try:
                session, url = pdfpay.create(ref, c.country, f"{s.base_url}/paid?ref={ref}", c.book)
            except PaymentError as e:
                store.erase_sale(ref)
                log.error("payment page: %s", e)
                raise HTTPException(502, "The payment page did not open. Nothing was charged. Please try again.") from None
            store.set_sale(ref, session=session, url=url)
            store.count("pay_started")
            return {"ref": ref, "url": url, "mode": s.payments}

        @app.get("/api/pdf/status/{ref}")
        def sale_status(ref: str, request: Request):
            limits.ask(visitor(request), "status", 240, 600)
            sale = store.sale(ref)
            if not sale:
                raise HTTPException(404, "We could not find this payment.")
            try:
                sale = settle_sale(sale)
            except PaymentError as e:
                log.error("checking a payment: %s", e)
            return {"paid": bool(sale["paid_at"])}

        @app.get("/api/pdf/book/{book}")
        def book_paid(book: str, request: Request):
            """Is this chat already paid for? A buyer who lost the tab opens the same chat again and downloads without paying twice."""
            limits.ask(visitor(request), "book", 60, 600)
            if not re.fullmatch(BOOK, book):
                raise HTTPException(404)
            for sale in store.sales_for(book, pdfpay.name):
                if not sale["paid_at"] and sale["created"] > time.time() - 48 * 3600:
                    try:
                        sale = settle_sale(sale)
                    except PaymentError as e:
                        log.error("checking a payment: %s", e)
                if sale["paid_at"]:
                    return {"paid": True, "ref": sale["ref"]}
            return {"paid": False}

        @app.post("/api/dodo")
        async def dodo_webhook(request: Request):
            body = b""
            async for piece in request.stream():
                body += piece
                if len(body) > 200_000:
                    raise HTTPException(413, "Too big.")
            h = request.headers
            if not dodo_webhook_is_real(body, h.get("webhook-id", ""), h.get("webhook-timestamp", ""), h.get("webhook-signature", ""), s.dodo_webhook_secret):
                raise HTTPException(400, "Not signed by Dodo.")
            try:
                told = json.loads(body)
                ref = told["data"]["metadata"]["ref"] if told.get("type") == "payment.succeeded" else None
            except (ValueError, KeyError, TypeError):
                ref = None
            sale = await run_in_threadpool(store.sale, str(ref)) if ref else None
            if sale:
                try:
                    await run_in_threadpool(settle_sale, sale)
                except PaymentError:
                    raise HTTPException(503, "Please send this again.") from None
            return {"ok": True}

        if isinstance(pdfpay, PdfStandIn):
            @app.get("/pay/pdf/{session}")
            def pdf_test_page(session: str):
                sale = store.sale_by_session(session)
                if not sale:
                    raise HTTPException(404)
                price = f"₹{OFFER['pdf']['inr']}" if sale["country"] == "IN" else f"${OFFER['pdf']['usd']}"
                return HTMLResponse((Path(__file__).parent / "pay.html").read_text("utf-8")
                                    .replace("₹{{price}}", price).replace("Order {{id}}", f"Payment {sale['ref']}").replace("Razorpay", "Dodo Payments")
                                    .replace("{{off}}", "disabled" if sale["paid_at"] else "").replace("/pay/test/{{link}}", f"/pay/pdf/{html.escape(session)}"))

            @app.post("/pay/pdf/{session}/{choice}")
            def pdf_test_pay(session: str, choice: Literal["pay", "fail"]):
                sale = store.sale_by_session(session)
                if not sale:
                    raise HTTPException(404)
                if choice == "pay":
                    pdfpay.settle(session)
                    settle_sale(sale)
                return RedirectResponse(f"/paid?ref={sale['ref']}" + ("" if choice == "pay" else "&stopped=1"), 303)

    # ---- the printed book, kept for later ----

    if s.sell == "print":
        # ---- orders ----

        def mine(key):
            order = store.by_key(key) if key and len(key) < 100 else None
            if not order:
                raise HTTPException(404, "We could not find this order. Unpaid orders are erased after a day.")
            return order

        @app.post("/api/orders", status_code=201)
        def new_order(details: NewOrder, request: Request):
            limits.ask(visitor(request), "order", 10, 3600)
            order_id, key = store.add(details.model_dump(exclude={"agreed"}), s.price, s.hold_hours)
            store.count("order_started")
            return {"id": order_id, "key": key, "price": s.price}

        @app.put("/api/orders/files/{part}")
        async def upload(part: Literal["inside", "cover"], request: Request, x_order_key: Annotated[str, Header()] = ""):
            order = await run_in_threadpool(mine, x_order_key)
            limits.ask(visitor(request), "upload", 30, 3600)
            if order["step"] != "new":
                raise HTTPException(409, "This order is already paid, so its files can no longer change.")
            most = s.inside_most if part == "inside" else s.cover_most
            too_big = HTTPException(413, f"This file is too big. The most we can take is {most // 1_000_000} MB.")
            said = request.headers.get("content-length", "")
            if said.isdigit() and int(said) > most:
                raise too_big
            if shutil.disk_usage(s.data).free < most * 3:
                log.error("the disk is nearly full")
                raise HTTPException(503, "We cannot take more books right now. Please try again later.")
            folder = store.files(order["id"])
            folder.mkdir(parents=True, exist_ok=True)
            draft, size = folder / f"{part}.{time.monotonic_ns()}.part", 0
            try:
                with draft.open("wb") as f:
                    async for piece in request.stream():
                        size += len(piece)
                        if size > most:
                            raise too_big
                        await run_in_threadpool(f.write, piece)
                facts = await run_in_threadpool(look_at_pdf, draft)
                good = facts and (
                    (facts["pages"] % 2 == 0 and abs(facts["width"] - 419.53) < 1 and abs(facts["height"] - 595.28) < 1)
                    if part == "inside" else (facts["pages"] == 1 and 900 < facts["width"] < 1100 and 700 < facts["height"] < 760)
                )
                if not good:
                    raise HTTPException(422, "This file did not arrive complete. Please try again.")
                if part == "inside" and not s.pages_least <= facts["pages"] <= s.pages_most:
                    raise HTTPException(422, f"This book has {facts['pages']} pages. It must have {s.pages_least} to {s.pages_most}.")
                # The order may have been paid in another tab while this file was on its way.
                if (await run_in_threadpool(store.by_id, order["id"]) or {}).get("step") != "new":
                    raise HTTPException(409, "This order can no longer change.")
                draft.replace(folder / f"{part}.pdf")
                if part == "inside":
                    await run_in_threadpool(store.change, order["id"], pages=facts["pages"])
            finally:
                draft.unlink(missing_ok=True)
            return {"part": part, "pages": facts["pages"], "bytes": size}

        @app.post("/api/orders/pay")
        def start_payment(request: Request, x_order_key: Annotated[str, Header()] = ""):
            order = mine(x_order_key)
            limits.ask(visitor(request), "pay", 20, 3600)
            if order["step"] != "new":
                raise HTTPException(409, "This order is already paid.")
            if not all((store.files(order["id"]) / f"{p}.pdf").is_file() for p in PARTS):
                raise HTTPException(409, "The book has not been sent yet. Please send it first.")
            now = time.time()
            try:
                if order["link"]:
                    payment = pay.check(order["link"], order["price"])
                    if payment:
                        if store.paid(order["id"], payment):
                            store.count("paid")
                        raise HTTPException(409, "This order is already paid.")
                    if order["link_until"] > now and order["pay_with"] == pay.name:
                        return {"url": order["link_url"]}
                until = now + (s.hold_hours - 4) * 3600
                link, url = pay.create(order, order["attempt"] + 1, f"{s.base_url}/pay/back/{x_order_key}", until)
            except PaymentError as e:
                log.error("payment page: %s", e)
                raise HTTPException(502, "The payment page did not open. Nothing was charged. Please try again.") from None
            # The files must outlive the payment page, or someone could pay for a book we have erased.
            store.change(order["id"], link=link, link_url=url, link_until=until, pay_with=pay.name, attempt=order["attempt"] + 1, expires=now + s.hold_hours * 3600)
            return {"url": url}

        def settle(order):
            """Asks the payment company whether this order was paid, and notes it."""
            if order["step"] == "new" and order["link"]:
                payment = pay.check(order["link"], order["price"])
                if payment and store.paid(order["id"], payment):
                    store.count("paid")
            return store.by_id(order["id"]) or order

        @app.get("/api/orders/mine")
        def my_order(request: Request, x_order_key: Annotated[str, Header()] = ""):
            limits.ask(visitor(request), "look", 240, 600)
            o = mine(x_order_key)
            ready = all((store.files(o["id"]) / f"{p}.pdf").is_file() for p in PARTS)
            return {k: o[k] for k in ("id", "step", "price", "pages", "title", "city", "courier", "tracking", "created", "expires")} | {
                "first_name": o["name"].split()[0], "files_ready": ready, "test": True}

        @app.get("/pay/back/{key}")
        def back(key: str, request: Request):
            """Where the payment page sends the buyer. What the address says is ignored: we ask the payment company."""
            limits.ask(visitor(request), "back", 60, 600)
            order = mine(key)
            try:
                settle(order)
            except PaymentError as e:
                log.error("checking a payment: %s", e)
            return RedirectResponse(f"/order#{key}", 303)

        @app.post("/api/razorpay")
        async def webhook(request: Request, x_razorpay_signature: Annotated[str, Header()] = ""):
            body = b""
            async for piece in request.stream():
                body += piece
                if len(body) > 200_000:
                    raise HTTPException(413, "Too big.")
            if not webhook_is_real(body, x_razorpay_signature, s.webhook_secret):
                raise HTTPException(400, "Not signed by Razorpay.")
            try:
                link = json.loads(body)["payload"]["payment_link"]["entity"]["id"]
            except (ValueError, KeyError, TypeError):
                return {"ok": True}
            order = await run_in_threadpool(store.by_link, str(link))
            if order:
                try:
                    await run_in_threadpool(settle, order)
                except PaymentError:
                    raise HTTPException(503, "Please send this again.") from None
            return {"ok": True}

        # ---- the stand-in payment page, only when there are no Razorpay keys ----

        if isinstance(pay, StandIn):
            @app.get("/pay/test/{link}")
            def test_page(link: str):
                order = store.by_link(link)
                if not order:
                    raise HTTPException(404)
                paid = order["step"] != "new"
                return HTMLResponse((Path(__file__).parent / "pay.html").read_text("utf-8")
                                    .replace("{{price}}", f"{order['price']:,}").replace("{{id}}", order["id"])
                                    .replace("{{off}}", "disabled" if paid else "").replace("{{link}}", html.escape(link)))

            @app.post("/pay/test/{link}/{choice}")
            def test_pay(link: str, choice: Literal["pay", "fail"]):
                order = store.by_link(link)
                if not order:
                    raise HTTPException(404)
                if choice == "pay":
                    pay.settle(link)
                    settle(order)
                # The buyer's browser kept the key to the order, so this address does not need it.
                return RedirectResponse("/order" + ("" if choice == "pay" else "?stopped=1"), 303)

    # ---- pages ----

    admin_pages(app, store, s, limits, visitor)

    for path, name in (PAGES | SELLING[s.sell]).items():
        app.add_api_route(path, (lambda n: lambda: page(n))(name), methods=["GET", "HEAD"], include_in_schema=False)

    @app.get("/healthz")
    def healthy():
        store.totals()
        return {"ok": True}

    for old, new in MOVED.items():
        app.add_api_route(old, (lambda to: lambda: RedirectResponse(to, 301))(new), methods=["GET", "HEAD"], include_in_schema=False)

    @app.api_route("/robots.txt", methods=["GET", "HEAD"])
    def robots():
        if not s.search_open:  # opens up only when we launch, with SEARCH=open
            return Response("User-agent: *\nDisallow: /\n", media_type="text/plain")
        return Response(f"User-agent: *\nDisallow: /api/\nDisallow: /admin\nDisallow: /pay/\nDisallow: /paid\n\nSitemap: {OFFER['site']}/sitemap.xml\n", media_type="text/plain")

    @app.api_route(f"/{INDEXNOW}.txt", methods=["GET", "HEAD"])
    def indexnow_key():
        if not s.search_open:
            raise HTTPException(404)
        return Response(INDEXNOW, media_type="text/plain")

    for folder in ("assets", "fonts", "pictures"):
        app.mount(f"/{folder}", Packed(directory=s.site / folder, check_dir=False))

    @app.api_route("/{name}", methods=["GET", "HEAD"])
    def loose_file(name: str, request: Request):
        f = s.site / name
        if name not in LOOSE or not f.is_file():
            raise HTTPException(404)
        return packed(f, request.headers) or FileResponse(f)

    return app
