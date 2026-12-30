"""Your private orders page at /admin. Plain HTML, because only you use it."""
import base64
import html
import secrets
import time
from functools import partial
from typing import Annotated
from urllib.parse import parse_qs

from fastapi import Header, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from starlette.concurrency import run_in_threadpool

from .store import PARTS

NEXT = {"paid": ("printing", "cancelled"), "printing": ("sent", "cancelled"), "sent": ("delivered",), "delivered": (), "cancelled": ()}
NAMES = {"new": "Not paid yet", "paid": "Paid, to check", "printing": "At the printer", "sent": "On its way", "delivered": "Delivered", "cancelled": "Cancelled"}
BUTTON = {"printing": "Sent to the printer", "sent": "Posted to the buyer", "delivered": "Delivered", "cancelled": "Cancel and erase files"}
e = lambda x: html.escape(str(x if x is not None else ""))
day = lambda t: time.strftime("%-d %b, %-I:%M %p", time.gmtime(t + 19800)) if t else ""
CSS = """body{font:16px/1.5 system-ui;margin:0;background:#f3f1f6;color:#231a2c}main{max-width:900px;margin:auto;padding:24px 16px 60px}
h1{font-size:26px;margin:0 0 4px}article{background:#fff;border:1px solid #ddd6e4;border-radius:14px;padding:16px;margin:14px 0}
header{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap}.tag{background:#e9e2f0;border-radius:99px;padding:2px 12px;font-weight:600;font-size:14px}
.paid .tag{background:#ffd27a}.muted{color:#6a5f74}form{display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:10px 0 0}
button,a.b{min-height:44px;padding:9px 16px;border-radius:10px;border:1px solid #4a2c63;background:#4a2c63;color:#fff;font:600 15px/1.5 system-ui;text-decoration:none;cursor:pointer;display:inline-flex;align-items:center;margin:2px 0}.stop{margin-top:14px}summary{cursor:pointer}
button.no{background:#fff;color:#4a2c63}input{min-height:44px;padding:8px 10px;border:1px solid #a99db5;border-radius:10px;font:inherit;max-width:190px}
ul.n{display:flex;gap:22px;flex-wrap:wrap;list-style:none;padding:0}ul.n b{display:block;font-size:24px}pre{white-space:pre-wrap;font:inherit;margin:8px 0}
table{width:100%;border-collapse:collapse;background:#fff;border-radius:14px;overflow:hidden;font-size:15px}td,th{padding:9px 10px;border-bottom:1px solid #eee8f2;text-align:left}"""


def money(sale):
    if not sale["currency"]:
        return "test"
    whole = sale["amount"] / 100
    return f"{'₹' if sale['currency'] == 'INR' else sale['currency'] + ' '}{whole:,.2f}"


def admin_pages(app, store, s, limits, visitor):
    def owner(request: Request, authorization: str):
        if not s.admin_password:
            raise HTTPException(404)
        ask = HTTPException(401, "Please sign in.", headers={"WWW-Authenticate": 'Basic realm="Orders", charset="UTF-8"'})
        if not authorization.startswith("Basic "):
            raise ask
        limits.ask(visitor(request), "admin", 300, 600)
        try:
            given = base64.b64decode(authorization[6:], validate=True).decode().partition(":")[2]
        except ValueError:
            raise ask from None
        if not secrets.compare_digest(given.encode(), s.admin_password.encode()):
            limits.ask(visitor(request), "admin-wrong", 10, 900)
            raise ask

    def order(order_id):
        o = store.by_id(order_id)
        if not o:
            raise HTTPException(404)
        return o

    def card(o):
        files = [p for p in PARTS if (store.files(o["id"]) / f"{p}.pdf").is_file()]
        links = " ".join(f'<a class="b" href="/admin/{o["id"]}/{p}.pdf">Download {"inside pages" if p == "inside" else "cover"}</a>' for p in files)
        act = ""
        for step in NEXT.get(o["step"], ()):
            more = '<label>Courier<br><input name="courier" maxlength="60" required></label><label>Tracking number<br><input name="tracking" maxlength="60" required></label>' if step == "sent" else ""
            form = f'<form method="post" action="/admin/{o["id"]}/{step}">{more}<button class="{"no" if step == "cancelled" else ""}">{BUTTON[step]}</button></form>'
            # Erasing cannot be undone, so it takes two presses.
            act += f'<details class="stop"><summary>Cancel this order</summary><p class="muted">This erases the book files for good. Refund the buyer in Razorpay yourself.</p>{form}</details>' if step == "cancelled" else form
        address = "\n".join(x for x in (o["name"], o["line1"], o["line2"], f'{o["city"]}, {o["state"]} {o["pin"]}', f'+91 {o["phone"]}', o["email"]) if x)
        erased = f'<p class="muted">Files erased {day(o["files_gone"])}</p>' if o["files_gone"] else ""
        track = f'<p>{e(o["courier"])}: {e(o["tracking"])}</p>' if o["tracking"] else ""
        return f"""<article class="{e(o['step'])}"><header><b>{e(o['id'])} · {e(o['title'])}</b><span class="tag">{NAMES[o['step']]}</span></header>
<p class="muted">Ordered {day(o['created'])} · {e(o['pages'] or '?')} pages · ₹{o['price']:,} · TEST{' · ' + e(o['payment']) if o['payment'] else ''}</p>
<details {'open' if o['step'] in ('paid', 'printing') else ''}><summary>Address</summary><pre>{e(address)}</pre></details>{track}<p>{links}</p>{erased}{act}</article>"""

    @app.get("/admin")
    def admin(request: Request, authorization: Annotated[str, Header()] = ""):
        owner(request, authorization)
        orders, t = store.all(), store.totals()
        steps = (("visit", "visits"), ("chat_opened", "chats opened"), ("book_read", "books previewed"))
        steps += (("pay_started", "payments started"), ("paid", "paid"), ("downloaded", "PDFs made")) if s.sell == "pdf" else (("order_started", "orders started"), ("paid", "paid"))
        numbers = "".join(f"<li><b>{t.get(k, 0):,}</b>{label}</li>" for k, label in steps)
        sales = [x for x in store.all_sales() if x["paid_at"]]
        rows = "".join(f"<tr><td>{e(x['ref'])}</td><td>{day(x['paid_at'])}</td><td>{'India' if x['country'] == 'IN' else 'Elsewhere'}</td><td>{e(money(x))}{'' if x['pay_with'] == 'dodo-live' else ' (test)'}</td><td>{e(x['email'])}<br>{e(x['phone'])}</td><td>{e(x['payment'])}</td></tr>" for x in sales[:300])
        body = (f"<h2>PDFs sold</h2><table><tr><th>Number</th><th>Paid</th><th>Buyer</th><th>Amount</th><th>Email and phone</th><th>Payment</th></tr>{rows}</table>" if rows
                else "<article>No PDFs sold yet.</article>") if s.sell == "pdf" else ""
        came = sorted(((k[6:], n) for k, n in t.items() if k.startswith("visit:")), key=lambda x: -x[1])
        if came:
            steps = "".join(f"<tr><td>{e(k)}</td><td>{n:,}</td>" + "".join(f"<td>{t.get(f'{w}:{k}', 0):,}</td>" for w in ("chat_opened", "book_read", "downloaded")) + "</tr>" for k, n in came)
            body += f"<h2>Where visits came from</h2><table><tr><th>From</th><th>Visits</th><th>Chats opened</th><th>Books previewed</th><th>PDFs made</th></tr>{steps}</table>"
        if s.sell == "print" or orders:
            real, waiting = [o for o in orders if o["step"] != "new"], [o for o in orders if o["step"] == "new"]
            body += "<h2>Printed books</h2>" + ("".join(map(card, real[:200])) or "<article>No paid orders yet.</article>")
            body += f"<h2>Not paid yet</h2><p class='muted'>Erased after {s.hold_hours} hours.</p>" + "".join(map(card, waiting[:50])) if waiting else ""
        return HTMLResponse(f"<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width'><meta name=robots content=noindex><title>Sales</title><style>{CSS}</style><main><h1>Sales</h1><p class=muted>{'Live payments are on. This is real money.' if s.payments == 'live' else 'Test mode. No real money has moved.'} Refunds are made in the payment company's dashboard.</p><ul class=n>{numbers}</ul>{body}</main>")

    @app.get("/admin/{order_id}/{part}.pdf")
    def download(order_id: str, part: str, request: Request, authorization: Annotated[str, Header()] = ""):
        owner(request, authorization)
        o = order(order_id)
        f = store.files(o["id"]) / f"{part}.pdf"
        if part not in PARTS or not f.is_file():
            raise HTTPException(404)
        return FileResponse(f, media_type="application/pdf", filename=f"{o['id']}-{part}.pdf")

    @app.post("/admin/{order_id}/{step}")
    async def move(order_id: str, step: str, request: Request, authorization: Annotated[str, Header()] = ""):
        owner(request, authorization)
        # A browser sends your password by itself, so another site must not be able to press these buttons for you.
        if request.headers.get("origin") not in (s.base_url, f"{request.url.scheme}://{request.url.netloc}"):
            raise HTTPException(403, "This button only works from the orders page.")
        o = await run_in_threadpool(order, order_id)
        if step not in NEXT.get(o["step"], ()):
            raise HTTPException(409, "This order has already moved on. Go back and reload the page.")
        body = await request.body() if int(request.headers.get("content-length") or 0) < 2000 else b""
        form = {k: v[0].strip()[:60] for k, v in parse_qs(body.decode("utf-8", "replace")).items()}
        new = {"step": step}
        if step == "sent":
            if not form.get("courier") or not form.get("tracking"):
                raise HTTPException(422, "Add the courier and the tracking number.")
            new |= {"courier": form["courier"], "tracking": form["tracking"], "sent_at": time.time()}
        if step == "delivered":
            new["delivered_at"] = time.time()
        await run_in_threadpool(partial(store.change, o["id"], only_from=(o["step"],), **new))
        if step == "cancelled":
            await run_in_threadpool(store.erase_files, o["id"])
        return RedirectResponse("/admin", 303)
