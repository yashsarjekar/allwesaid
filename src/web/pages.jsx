// The pages that are only for reading. They are turned into plain HTML when the site is built.
import { GUIDES, SITE, Schema, faqData } from './seo.jsx';
import { ASKS, NAME, OFFER, isLive, rupees } from './site.js';

const PRICE = `${rupees(OFFER.pdf.inr)} in India, $${OFFER.pdf.usd} elsewhere`;

export function Top({ small }) {
  return <>
    {!isLive() && <p className="testbar"><span data-nosnippet="">Test version: no real payments.</span></p>}
    <header className={`top ${small ? 'small' : ''}`}>
      <a className="brand" href="/"><img src="/icon.svg" alt="" width="32" height="32" />{NAME}</a>
      {!small && <nav aria-label="Main"><a href="/#how">How it works</a><a href="/#price">Price</a><a href="/#guides">Guides</a></nav>}
    </header>
  </>;
}
export const Foot = () => <footer className="foot">
  <p>{NAME} turns chats you export yourself into books. It is not connected with WhatsApp or Meta.</p>
  <p className="links">{GUIDES.map(([p, t, , lang]) => <a key={p} href={p} lang={lang}>{t}</a>)}</p>
  <p className="links"><a href="/privacy">Your chat and privacy</a><a href="/terms">Terms</a><a href="/refunds">Refunds</a><a href="/contact">Contact</a></p>
</footer>;

const SHOTS = [
  [1, 'A page from the first day: two people saying hello after sharing an umbrella'], [2, 'A sunset photo, and the day Meera got the job'],
  [3, 'A long birthday message'], [4, 'The day they got the keys to their home'], [5, 'Their first anniversary, reading the old messages again'],
];
// The first messages of the made-up example chat, exactly as they are in its file. The page beside them is made from them.
const FIRST = [
  ['mine', 'So this is your number. Hello, umbrella person ☔', '8:59 am'], ['theirs', 'Hello! I was hoping you would write. Did you get home dry?', '8:59 am'],
  ['mine', 'Half dry. You gave me the bigger half of the umbrella.', '9:02 am'], ['theirs', 'Look at the moon right now', '11:20 am'],
  ['mine', 'Where? Oh. Wow', '11:21 am'], ['theirs', 'Same moon, 9 km apart', '11:24 am'],
];

// The questions people ask Google about chat books, and ours. The same words go into the structured data.
const HOME_QS = [
  { q: 'What is a WhatsApp chat book?', a: 'It is your WhatsApp conversation set as the pages of a book: the messages, photos and emoji, in order, under their dates. Some people call it a message book or a conversation book. Here it is a PDF that you can read on a screen or print.' },
  { q: 'How do I make a WhatsApp chat book?', a: 'Export the chat from WhatsApp, open the file here and choose what goes in. The book is made in your browser in a few minutes, and you can read every page free before you pay.' },
  { q: 'Can I turn my WhatsApp chat into a book for free?', a: `You can read every page of your own book free, and download the example book free. The PDF of your own chat is ${PRICE}, paid once.` },
  { q: 'How much does a chat book cost?', a: `The PDF is ${PRICE}. If you want it on paper, the print shop you choose charges for printing and binding, so ask them for a quote.` },
  { q: 'Is my chat uploaded?', a: 'No. Opening the chat, choosing, reading and making the PDF all happen on your own device. We receive only a code made from the chat, so we know it is paid for.' },
  { q: 'My chat has 50,000 messages. Will it fit?', a: `Yes, a PDF has no page limit. A very long book works best on a computer, and costs more to print. You can also choose a shorter time, or let us pick the best moments from every month, up to ${OFFER.pdf.best} pages. WhatsApp itself may leave the oldest messages out of a very long export.` },
  { q: 'Can I take out a private message?', a: 'Yes. Tap it in the preview and it is gone from the book. When we pick the best moments, we also try to leave out codes and account numbers, but please read your pages.' },
  { q: 'What about voice messages and videos?', a: 'A page cannot play them. The book shows a short note, such as “Voice message”, in their place.' },
  { q: 'I changed phones and lost my chats. Can you get them back?', a: 'No. We can only use a chat you can still open and export. That is the reason to make a book while you still have it.' },
  { q: 'Do I need the other person’s permission?', a: 'They wrote half of this book. If it is a gift, think about whether they would be happy to see it on paper, and take out anything they would not want there.' },
];

const SHOWS = 'A 40 second video without sound: the example chat is opened, a cover colour is picked, the pages are read, one message is taken out and the PDF is saved';

export const Home = () => <>
  <div className="hero">
    <Top />
    <div className="heroin">
      <h1><span className="kicker">The WhatsApp chat book</span><span className="say theirs">Phones change. <br />Chats get lost.</span> <span className="say mine">Keep yours <br />as a book.</span></h1>
      <div className="stage"><div className="book"><img src="/pictures/cover.webp" alt="The cover of an example WhatsApp chat book: Aarav &amp; Meera, June 2024 to May 2025" width="723" height="1025" /></div></div>
      <div className="pitch">
        <p>Turn a WhatsApp chat into a book, with the photos, the emoji and the Hindi in place. Read every page free before you pay. Keep the PDF for ever, or print it at any shop.</p>
        <p className="act"><a className="go" href="/make">Make your book</a><span><b>{rupees(OFFER.pdf.inr)}</b> in India, <b>${OFFER.pdf.usd}</b> elsewhere. Paid once.</span></p>
      </div>
    </div>
  </div>
  <main>
    <section className="demo" aria-labelledby="demoh">
      <h2 id="demoh">One chat becomes one book</h2>
      <p>The first messages of a chat, as they look in WhatsApp, and the first page of the book made from them. Nobody arranged it by hand.</p>
      <div className="before-after">
        <figure className="phone"><div className="screen" role="img" aria-label="The chat on a phone: the first six messages, from Friday 21 June 2024">
          <p className="day">Friday, 21 June 2024</p>
          {FIRST.map(([who, text, time]) => <p key={text} className={`msg ${who}`} aria-hidden="true">{text}<small>{time}</small></p>)}
        </div><figcaption>The chat</figcaption></figure>
        <p className="becomes" aria-hidden="true">becomes</p>
        <figure className="paper"><img src="/pictures/page-1.webp" alt="The book's first page: the same messages set as a page, with the date as a heading and the next day's Marathi messages below" width="723" height="1025" /><figcaption>Page 1 of the book</figcaption></figure>
      </div>
      <p className="small-print">Aarav and Meera are made up, so we can show their chat. <a href="/make?example=1">Open their whole book</a> and download its PDF free, to see exactly what you get.</p>
    </section>

    <section className="wide" aria-labelledby="inside">
      <div className="lead"><h2 id="inside">Every message where it was said</h2><p>More pages from the example book.</p></div>
      <div className="shots" tabIndex="0" role="region" aria-label="Example pages">{SHOTS.map(([n, alt]) => <img key={n} src={`/pictures/page-${n}.webp`} alt={alt} width="723" height="1025" loading="lazy" />)}</div>
    </section>

    <section id="how" aria-labelledby="howh">
      <h2 id="howh">How it works</h2>
      <div className="watch">
      {/* The same story twice: recorded on a computer for wide screens, on a phone for narrow ones. The style sheet shows one, and nothing loads until it is played. */}
      <video className="wide" controls muted playsInline preload="none" poster="/pictures/demo-wide.jpg" width="1600" height="900" aria-label={SHOWS}><source src="/pictures/demo-wide.mp4" type="video/mp4" /></video>
      <video className="tall" controls muted playsInline preload="none" poster="/pictures/demo.jpg" width="720" height="1280" aria-label={SHOWS}><source src="/pictures/demo.mp4" type="video/mp4" /></video>
      <ol className="steps">
        <li><h3>Export the chat</h3><p>WhatsApp can save any chat as a file. It takes a minute or two.</p></li>
        <li><h3>Choose what goes in</h3><p>Keep every message, or let us find the photos, long messages and big days from each month.</p></li>
        <li><h3>Read your book</h3><p>See every page free. Tap any message to take it out.</p></li>
        <li><h3>Pay once, download</h3><p>Save the PDF on your phone and computer. Print it if you like.</p></li>
      </ol>
      </div>
    </section>

    <section id="price" className="price" aria-labelledby="priceh">
      <div><h2 id="priceh">One chat, one price</h2><p className="big">{rupees(OFFER.pdf.inr)}</p><p>In India. ${OFFER.pdf.usd} everywhere else. No subscription, no account.</p><a className="go" href="/make">Make your book</a></div>
      <ul>
        <li>The whole book as one PDF, with the cover in one of four colours</li>
        <li>A5 pages, about 15 by 21 cm, ready for any print shop</li>
        <li>Photos from the chat, next to the words that came with them</li>
        <li>Hindi, Marathi, English and emoji</li>
        <li>Change your choices later and download again, free</li>
      </ul>
    </section>

    <section aria-labelledby="printh" className="two-up">
      <div><h2 id="printh">Want it on paper?</h2><p>Take the PDF to a print shop and ask for A5, colour, both sides, with a spiral, soft or hard binding. We wrote down exactly what to ask for.</p></div>
      <p><a className="plain" href="/print-whatsapp-chat">How to print a WhatsApp chat</a></p>
    </section>

    <section id="export" aria-labelledby="exporth">
      <h2 id="exporth">How to export your chat</h2>
      <ExportHelp />
      <p><a href="/how-to-export-whatsapp-chat">Where to find the file, and what to do if Export chat is missing</a></p>
    </section>

    <section id="guides" aria-labelledby="guidesh">
      <h2 id="guidesh">Guides</h2>
      <ul className="guides told">{GUIDES.map(([p, t, about, lang]) => <li key={p} lang={lang}><a href={p}>{t}</a><p>{about}</p></li>)}</ul>
    </section>

    <section aria-labelledby="private">
      <h2 id="private">Your chat stays on your phone</h2>
      <div className="two">
        <div><h3>The book is made on your device</h3><p>Opening the chat, choosing, reading and making the PDF all happen in your own browser. Your messages and photos are never sent to us.</p></div>
        <div><h3>What we do receive</h3><p>A code made from your chat, so we know it is paid for. It cannot be turned back into your messages. The payment company gets your payment details, as with any online purchase.</p></div>
      </div>
      <p><a href="/privacy">Read exactly what we keep</a></p>
    </section>

    <section aria-labelledby="faq" className="faq">
      <h2 id="faq">Questions</h2>
      {HOME_QS.map(({ q, a }) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
    </section>
  </main>
  <Foot />
  <Schema data={{ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: NAME, url: `${SITE}/`, email: OFFER.contact },
    { '@type': 'WebSite', '@id': `${SITE}/#site`, name: NAME, url: `${SITE}/`, inLanguage: 'en', publisher: { '@id': `${SITE}/#org` } }] }} />
  <Schema data={faqData(HOME_QS)} />
</>;

export const ExportHelp = () => <div className="two">
  <div><h3>On Android</h3><ol><li>Open the chat and tap the three dots at the top.</li><li>Tap <b>More</b>, then <b>Export chat</b>.</li><li>Choose <b>Include media</b> if you want photos.</li><li>Save the file to your phone or to Drive.</li></ol></div>
  <div><h3>On iPhone</h3><ol><li>Open the chat and tap the name at the top.</li><li>Scroll down and tap <b>Export Chat</b>.</li><li>Choose to include media if you want photos.</li><li>Tap <b>Save to Files</b>.</li></ol></div>
  <p className="note"><b>No export button?</b> Someone in the chat may have turned on Advanced Chat Privacy, which blocks exports. Ask them to turn it off.</p>
</div>;

export const Privacy = () => <><Top small /><main className="read">
  <h1>Your chat and privacy</h1>
  <p>This page describes what the website does today.</p>
  <h2>Your messages and photos</h2>
  <p>Your chat file is opened by your own browser. Choosing, reading and making the PDF happen on your device. The messages and photos are never sent to us, and we cannot see them.</p>
  <h2>What we receive</h2>
  <ul>
    <li><b>A code made from your chat</b>, called a fingerprint. It is the same every time you open the same chat file, so we can tell that a book is paid for without seeing it. It cannot be turned back into your messages.</li>
    <li><b>A record of each payment:</b> its number, the date, the amount, the currency and whether you are in India. Kept for our accounts.</li>
    <li><b>Your {ASKS},</b> when a payment goes through. You type this in the payment window, and Dodo Payments passes it to us. We use it only to help you with this purchase, such as finding your payment. We do not send adverts or give it to anyone else. Ask us and we erase it from our records.</li>
    <li><b>Plain totals</b> of visits, chats opened, books previewed, payments and PDFs made, and which kind of place visits came from, such as YouTube or Google. No names, and nothing from your chat.</li>
  </ul>
  <p>Unpaid payment attempts are erased after about 24 hours.</p>
  <h2>Where it is kept</h2>
  <p>The website and these records run on Railway, a hosting company, on computers in Singapore. Like any web host, it handles your internet address when you visit. We use that address only to stop too many repeated requests. It stays in the server’s memory and is never saved with your payment.</p>
  <h2>The payment company</h2>
  <p>Payments are handled by Dodo Payments, which sells the book on our behalf. Its payment window opens on top of our page. It receives your {ASKS}, your country and your card or UPI details, and keeps them under its own privacy policy. We do not see your card details. We send it the code made from your chat along with the payment, so that a lost payment record can be restored. If you ask us for help, we can look up your payment in our Dodo account.</p>
  <h2>The other person in the chat</h2>
  <p>Their words are in your book too. Please share or print it only if you think they would be happy with that.</p>
  <p><a className="go" href="/make">Make your book</a></p>
</main><Foot /></>;

export const Terms = () => <><Top small /><main className="read">
  <h1>Terms</h1>
  <p>Last changed on 24 December 2026. By buying a book on {NAME}, you agree to these terms.</p>
  <h2>Who we are</h2>
  <p>{NAME} is run by an independent developer in India. We make the website and the book. Dodo Payments sells the book on our behalf and handles the payment, receipt and tax, so its own terms also apply to your payment.</p>
  <h2>What you buy</h2>
  <p>A PDF book made on your own device from a chat you exported. It is a digital file. Nothing is posted to you. You can read every page before you pay. The pages you see then have “Preview” written on them, and the PDF you buy does not.</p>
  <h2>Price</h2>
  <p>The price is {PRICE}, paid once. It is not a subscription. The payment page shows the final price, with any tax your country requires, before you pay.</p>
  <h2>One payment, one chat file</h2>
  <p>Your payment covers the chat file you opened. You can open the same file again and make its PDF as often as you like, with different choices, for as long as we run this website. Keep the chat file, and save your PDF: we do not have a copy of either.</p>
  <p>If you export the chat again later and it has new messages, it is a different file and needs a new payment.</p>
  <h2>Your chat</h2>
  <p>Only use chats you are part of. Your messages and photos stay yours, and they are not sent to us. <a href="/privacy">Read what we receive</a>.</p>
  <p>Other people’s words are in your book too. Do not use it to harm, shame or expose anyone, or to break the law.</p>
  <h2>Using the PDF</h2>
  <p>You may keep, copy and print your book for yourself and the people in it. Please do not sell it.</p>
  <h2>Your age</h2>
  <p>You must be 18 or older to buy. If you are younger, ask a parent or guardian to buy it for you.</p>
  <h2>Refunds</h2>
  <p>We refund in full if you were charged twice, if the PDF will not work and we cannot fix it, or if it is different from the preview. The <a href="/refunds">refunds page</a> has the full rules and how to ask.</p>
  <h2>If something goes wrong</h2>
  <p>Write to us first and we will try to fix it. We cannot promise that the website will always be available or work on every device, so check the preview on yours before you pay. As far as the law allows, the most we owe you is the price you paid for the book.</p>
  <p>Nothing here takes away rights that the law gives you as a buyer.</p>
  <h2>Changes and law</h2>
  <p>If we change these terms, the new ones apply to books bought after the change. These terms follow the law of India. If you live elsewhere, you also keep the consumer rights of your own country.</p>
  <h2>Not WhatsApp</h2>
  <p>{NAME} is not connected with WhatsApp or Meta.</p>
  <p>Questions: <a href="/contact">contact us</a>.</p>
</main><Foot /></>;

export const Refunds = () => <><Top small /><main className="read">
  <h1>Refunds</h1>
  <p>You can read every page free before you pay, so we do not refund a change of mind.</p>
  <h2>We refund in full, within 14 days of paying, if</h2>
  <ul>
    <li>you were charged twice for the same chat,</li>
    <li>the PDF will not make or open on your device, and we cannot fix it with you, or</li>
    <li>the PDF is different from the preview you saw, apart from the “Preview” writing.</li>
  </ul>
  <h2>How</h2>
  <p>Write to us from the email on your receipt, with the receipt number, and say what happened. Please do not send your chat. The money goes back to the card or UPI account you paid with. Banks usually take 5 to 10 working days.</p>
  <p><a href="/contact">Contact us</a></p>
</main><Foot /></>;

export const Contact = () => <><Top small /><main className="read">
  <h1>Contact</h1>
  <p>Email <a href={`mailto:${OFFER.contact}`}>{OFFER.contact}</a>. We reply within two working days.</p>
  <p>For a payment, include the email and the receipt number from your receipt.</p>
  <p className="hint">Please never send us your chat, screenshots of it, or your card details. We never need them.</p>
</main><Foot /></>;

export const Missing = () => <><Top small /><main className="read"><h1>This page does not exist</h1><p>The address may have a typing mistake, or the page has moved.</p><p><a className="go" href="/">Go to the first page</a></p></main><Foot /></>;
