# All We Said: chat books as PDFs

Turns an exported WhatsApp chat into a book. The buyer makes, reads and downloads the book on their own device. The chat is never sent to the server: only a fingerprint of it, so a payment can be tied to one chat.

**Status, 20 December 2026:** the PDF version works in test mode on this Mac, with a stand-in payment page. Nothing is online. The server refuses live Dodo and Razorpay keys. Dodo has only been tried with made-up answers shaped like its documentation. The printed book is switched off but kept (see the end). The trademark of the name has not been checked (see `../docs/names.md`).

## Set up

Needs Node 22 or newer, Python 3.13 and PostgreSQL 14 or newer (`brew install postgresql`).

    npm install
    npm run assets                  # copies fonts and converts the emoji
    node scripts/make-example.mjs   # writes the made-up chat visitors can try
    python3 -m venv .venv
    .venv/bin/pip install -r requirements-mac.txt
    createdb allwesaid              # once: an empty database; the server makes the tables
    npm test

The tests start a temporary PostgreSQL of their own and delete it afterwards. They never touch your databases.

## Run the site

    ADMIN_PASSWORD="at least twelve characters" npm run site

- Site: http://127.0.0.1:4180
- Your orders: http://127.0.0.1:4180/admin (any user name, with the password you chose). Without a password this page does not exist.

Sales and totals are kept in PostgreSQL. `npm run site` uses the database `allwesaid` on this Mac unless `DATABASE_URL` says otherwise. An older `data/orders.db` is from the SQLite version and is no longer read. Payment uses a stand-in page until you add Dodo test keys.

| Setting | What it does |
|---|---|
| `DATABASE_URL` | The PostgreSQL address. The server does not start without it. It holds a password, so treat it like one |
| `ADMIN_PASSWORD` | Opens `/admin`. At least 12 characters |
| `DODO_API_KEY` | Test key only, starting with `dodo_test_` |
| `DODO_PRODUCT_ID` | The product you made in Dodo (below) |
| `DODO_WEBHOOK_SECRET` | Starts with `whsec_`. Lets Dodo report a payment to `/api/dodo` (event `payment.succeeded`) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | Printed books only. Test keys starting with `rzp_test_` |
| `SEARCH` | `open` lets search engines list the site. Leave it unset until launch: the server then answers `Disallow: /` and `X-Robots-Tag: noindex` |
| `BASE_URL` | The site's own address. Razorpay sends the buyer back here |
| `DATA_DIR` | Printed books only: where the files of each order are kept |
| `TRUST_PROXY` | `1` only on a host that writes the visitor's address in `X-Real-IP` |

Never put these in a file that is shared or uploaded.

The name, prices, contact address and what is sold (`"sell": "pdf"` or `"print"`) are in `offer.json`. The website and the server both read it, so rebuild after a change. The domain is **allwesaid.com** (bought 20 December 2026). The contact email is **helloallwesaid@gmail.com**. `site` is the address used in canonical tags, share previews and `sitemap.xml`.

## Search

The plan, with every question mapped to one page, is in `../docs/seo-plan.md`. Each guide in `src/web/guides.jsx` answers the questions people ask Google, and the same answers go into its structured data. The build adds a canonical address and a share preview to every page that may be listed, and writes `dist/sitemap.xml`. The share picture is `public/pictures/share.jpg`; draw it again with `.venv/bin/python scripts/make-share.py` after changing the cover.

## Set up Dodo Payments (you do this, in test mode)

1. Create the account yourself at dodopayments.com and stay in **test mode**.
2. Make one product: one-time payment, tax category e-book, base price **$9 USD**, **Tax Inclusive Pricing on** (or Indian buyers pay more than the ₹299 on the site). Add a localized price for country **India: ₹299**. These must match `offer.json`.
3. Create a test API key (Developer → API Keys) and a webhook for `BASE_URL/api/dodo` with the event `payment.succeeded` (Developer → Webhooks). Copy its secret.
4. Check the key and prices: `.venv/bin/python scripts/check-dodo.py`. It asks for the key without showing it and charges nothing.
5. Run with `DODO_API_KEY`, `DODO_PRODUCT_ID` and `DODO_WEBHOOK_SECRET` set. Pay with Dodo's test card `4242 4242 4242 4242`, or UPI `success@upi` in India. A chat unlocked with the stand-in page has to be paid for again, and so will a test payment once real payments are on.

Before Dodo approves live payments it checks the website: a published HTTPS address, what is sold and its price, terms, privacy, a refund policy and a contact address. The refund rules are decided (20 December 2026: you chose to keep the drafted ones). The terms page was finished on 24 December 2026. It has not been checked by a lawyer.

## How a sale works

1. The buyer opens their chat. The browser makes a fingerprint of it (SHA-256) and asks `/api/pdf/book/…` whether it was paid before.
2. **Pay** opens Dodo's checkout in a new tab, so the chat stays open in the first one.
3. Dodo sends the buyer to `/paid`. That page asks the server, the server asks Dodo, and the first tab is told through the browser (BroadcastChannel). The first tab also asks every few seconds.
4. The buyer presses **Make my PDF**. It is made on their device, without the preview's watermark.

A buyer who closed the tab opens the same chat file again, and it opens as paid. The PDF is made on the buyer's device, so a skilled person could get around the payment. That is accepted.

Unpaid checkouts are erased after 24 hours, after asking Dodo once more.

## When a printed book is paid (only with `"sell": "print"`)

1. Open `/admin` and download both files.
2. Run the print check, and look through every page of the result:

       .venv/bin/python scripts/print-ready.py ORDER-inside.pdf ORDER-cover.pdf out-folder

3. Upload the two new files to Pothi. Set **Who can buy?** to **Only Me**. Otherwise the book could be listed in their shop, with sample pages shown.
4. Press **Sent to the printer**, then **Posted to the buyer** with the tracking number, then **Delivered**.

The server erases unpaid orders after 24 hours. It erases book files 7 days after delivery, or 45 days after sending at the latest. Copies on your Mac and at Pothi are yours to erase.

## Put it on Railway (not done yet)

- Railway finds the `Dockerfile` and builds from it. It makes the fonts and pages itself, so leave the build and start commands empty.
- Set the health check path to `/healthz`.
- `www.allwesaid.com` is sent on to `allwesaid.com` by the server. Add both addresses in Railway.
- Add Railway's PostgreSQL to the project and set the app's `DATABASE_URL` to `${{Postgres.DATABASE_URL}}`. Use the private address, not the public one.
- Railway backups need the Pro plan ($20 a month). On Hobby, export the `sales` table from DBeaver. Erased rows stay in a backup until that backup expires.
- Only with `"sell": "print"`: add a volume and point `DATA_DIR` at it, or the book files disappear when the app restarts.
- Run one copy only. The limits on repeated requests are counted in memory.
- Set `BASE_URL`, `ADMIN_PASSWORD` and `TRUST_PROXY=1`, and check that Railway really writes `X-Real-IP`.
- The site tells search engines to stay away until it runs with `SEARCH=open`.

## Make a PDF on this computer

    node scripts/make-sample.mjs 180 android samples/chat.zip samples/photos
    node scripts/make-pdf.mjs samples/chat.zip samples/chat.pdf

Choose part of the chat with `--from 2024-01-01 --to 2024-06-30`, or the best moments that fit a page limit with `--best 120`.

## Make files for the printer

    node scripts/make-pdf.mjs samples/chat.zip samples/book.pdf --best 120 --print hard
    .venv/bin/python scripts/print-ready.py samples/book.pdf samples/book-cover.pdf samples/print

The second step changes photos to printing inks, checks both files against Pothi's published rules, and stops with an error if anything is wrong. It uses the Mac's own general ink profile; pass `--profile` if the printer supplies one.

## Test on a phone

The phone must be on the same Wi-Fi.

    npm run phone
    ipconfig getifaddr en0      # in a second terminal: this Mac's address

On the phone, open `http://` followed by that address and `:4180`. While it runs, anyone on that Wi-Fi can open the site. A chat stays on the phone unless you go through the order step. Press Ctrl+C to stop.

## Where things are

| File | Job |
|---|---|
| `src/core/parse.js` | Reads Android and iPhone exports |
| `src/core/zip.js` | Opens the .zip one file at a time |
| `src/core/type.js` | Joins letters (HarfBuzz) and breaks lines |
| `src/core/choose.js` | Date range, page estimate and best moments |
| `src/core/book.js` | Page layout, design and the wraparound cover |
| `src/core/covers.js` | The four cover colours. Add one here and it appears in the picker |
| `src/core/ink.js` | Turns screen colours into printing inks |
| `src/core/pdf.js` | Writes the PDF |
| `src/core/worker.js` | Runs all of it in the background |
| `src/core/paint.js` | Draws the same pages on screen |
| `src/web/` | The website (React) |
| `src/web/guides.jsx`, `src/web/seo.jsx` | The guides, and what search engines read |
| `scripts/build-site.mjs` | Builds the site and writes each page as plain HTML |
| `src/core/sha256.js` | The chat fingerprint |
| `src/web/buy.jsx`, `src/web/paid.jsx` | Paying and downloading |
| `server/app.py` | Payments, limits and pages; printed orders when switched on |
| `server/payments.py` | Dodo and Razorpay test payments, and the stand-in pages |
| `server/store.py` | The database and erasing what we promised not to keep |
| `server/admin.py` | Your sales page |

Fonts: Source Serif 4 and Noto (SIL Open Font License). Emoji: Twemoji. Check its graphics licence and credit line before launch.
