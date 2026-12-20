// The pages that are only for reading. They are turned into plain HTML when the site is built.
import { NAME, OFFER, rupees } from './site.js';

const PRICE = `${rupees(OFFER.pdf.inr)} in India, $${OFFER.pdf.usd} elsewhere`;

export function Top({ small }) {
  return <>
    <p className="testbar">Test version: no real payments.</p>
    <header className={`top ${small ? 'small' : ''}`}>
      <a className="brand" href="/"><img src="/icon.svg" alt="" width="32" height="32" />{NAME}</a>
      {!small && <nav aria-label="Main"><a href="/#how">How it works</a><a href="/#price">Price</a><a href="/print-it">Print it</a></nav>}
    </header>
  </>;
}
export const Foot = () => <footer className="foot">
  <p>{NAME} turns chats you export yourself into books. It is not connected with WhatsApp or Meta.</p>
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

export const Home = () => <>
  <div className="hero">
    <Top />
    <div className="heroin">
      <h1><span className="say theirs">Phones change. <br />Chats get lost.</span> <span className="say mine">Keep yours <br />as a book.</span></h1>
      <div className="stage" aria-hidden="true"><div className="book"><img src="/pictures/cover.webp" alt="" width="723" height="1025" /></div></div>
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
      <ol className="steps">
        <li><h3>Export the chat</h3><p>WhatsApp can save any chat as a file. It takes a minute or two.</p></li>
        <li><h3>Choose what goes in</h3><p>Keep every message, or let us find the photos, long messages and big days from each month.</p></li>
        <li><h3>Read your book</h3><p>See every page free. Tap any message to take it out.</p></li>
        <li><h3>Pay once, download</h3><p>Save the PDF on your phone and computer. Print it if you like.</p></li>
      </ol>
    </section>

    <section id="price" className="price" aria-labelledby="priceh">
      <div><h2 id="priceh">One chat, one price</h2><p className="big">{rupees(OFFER.pdf.inr)}</p><p>In India. ${OFFER.pdf.usd} everywhere else. No subscription, no account.</p><a className="go" href="/make">Make your book</a></div>
      <ul>
        <li>The whole book as one PDF, cover first</li>
        <li>A5 pages, about 15 by 21 cm, ready for any print shop</li>
        <li>Photos from the chat, next to the words that came with them</li>
        <li>Hindi, Marathi, English and emoji</li>
        <li>Change your choices later and download again, free</li>
      </ul>
    </section>

    <section aria-labelledby="printh" className="two-up">
      <div><h2 id="printh">Want it on paper?</h2><p>Take the PDF to a print shop and ask for A5, colour, both sides, with a spiral, soft or hard binding. We wrote down exactly what to ask for.</p></div>
      <p><a className="plain" href="/print-it">How to print your book</a></p>
    </section>

    <section id="export" aria-labelledby="exporth">
      <h2 id="exporth">How to export your chat</h2>
      <ExportHelp />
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
      <details><summary>My chat has 50,000 messages. Will it fit?</summary><p>Yes, a PDF has no page limit. A very long book works best on a computer, and costs more to print. You can also choose a shorter time, or let us pick the best moments from every month, up to {OFFER.pdf.best} pages. WhatsApp itself may leave the oldest messages out of a very long export.</p></details>
      <details><summary>Can I take out a private message?</summary><p>Yes. Tap it in the preview and it is gone from the book. When we pick the best moments, we also try to leave out codes and account numbers, but please read your pages.</p></details>
      <details><summary>What about voice messages and videos?</summary><p>A page cannot play them. The book shows a short note, such as “Voice message”, in their place.</p></details>
      <details><summary>I changed phones and lost my chats. Can you get them back?</summary><p>No. We can only use a chat you can still open and export. That is the reason to make a book while you still have it.</p></details>
      <details><summary>Do I need the other person’s permission?</summary><p>They wrote half of this book. If it is a gift, think about whether they would be happy to see it on paper, and take out anything they would not want there.</p></details>
    </section>
  </main>
  <Foot />
</>;

export const ExportHelp = () => <div className="two">
  <div><h3>On Android</h3><ol><li>Open the chat and tap the three dots at the top.</li><li>Tap <b>More</b>, then <b>Export chat</b>.</li><li>Choose <b>Include media</b> if you want photos.</li><li>Save the file to your phone or to Drive.</li></ol></div>
  <div><h3>On iPhone</h3><ol><li>Open the chat and tap the name at the top.</li><li>Scroll down and tap <b>Export Chat</b>.</li><li>Choose <b>Attach Media</b> if you want photos.</li><li>Tap <b>Save to Files</b>.</li></ol></div>
  <p className="note"><b>No export button?</b> Someone in the chat may have turned on Advanced Chat Privacy, which blocks exports. Ask them to turn it off.</p>
</div>;

const Draft = ({ what }) => <p className="hint"><b>Draft.</b> {what} These words are not final and have not been checked by a lawyer.</p>;

export const Privacy = () => <><Top small /><main className="read">
  <h1>Your chat and privacy</h1>
  <p>This page describes what the test version does today.</p>
  <h2>Your messages and photos</h2>
  <p>Your chat file is opened by your own browser. Choosing, reading and making the PDF happen on your device. The messages and photos are never sent to us, and we cannot see them.</p>
  <h2>What we receive</h2>
  <ul>
    <li><b>A code made from your chat</b>, called a fingerprint. It is the same every time you open the same chat file, so we can tell that a book is paid for without seeing it. It cannot be turned back into your messages.</li>
    <li><b>A record of each payment:</b> its number, the date, the amount, the currency and whether you are in India. Kept for our accounts.</li>
    <li><b>Plain totals</b> of visits, chats opened, books previewed, payments and PDFs made. No names, and nothing from your chat.</li>
  </ul>
  <p>Unpaid payment attempts are erased after about 24 hours.</p>
  <h2>The payment company</h2>
  <p>Payments are handled by Dodo Payments, which sells the book on our behalf. It receives your email, your country and your card or UPI details, and keeps them under its own privacy policy. We do not see your card details.</p>
  <h2>The other person in the chat</h2>
  <p>Their words are in your book too. Please share or print it only if you think they would be happy with that.</p>
  <p><a className="go" href="/make">Make your book</a></p>
</main><Foot /></>;

export const Terms = () => <><Top small /><main className="read">
  <h1>Terms</h1>
  <Draft what="To be finished before we take real payments." />
  <h2>What you buy</h2>
  <p>A PDF book made on your own device from a chat you exported. You see every page before you pay. The price is {PRICE}, shown before you pay. The payment company adds any tax your country requires.</p>
  <h2>Who sells it</h2>
  <p>Dodo Payments sells the book on our behalf and handles the payment, receipts and tax. {NAME} makes the website and the book.</p>
  <h2>Your chat</h2>
  <p>Only use chats you are part of. The book is for you and the people in the chat. Do not use it to harm, shame or expose anyone.</p>
  <h2>Using the PDF</h2>
  <p>You may keep, copy and print your book for yourself and the people in it. One payment covers one chat file, as often as you make the PDF from it.</p>
  <h2>If something goes wrong</h2>
  <p>See <a href="/refunds">refunds</a>. Our responsibility is limited to the price you paid.</p>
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

export const PrintIt = () => <><Top small /><main className="read">
  <h1>How to print your book</h1>
  <p>Your PDF has A5 pages, about 15 by 21 cm, with the cover first. Any print shop that prints in colour can make it. Ask for a quote first: prices vary a lot between shops and bindings.</p>
  <h2>What to ask for</h2>
  <ul>
    <li><b>Size:</b> A5 (148 × 210 mm), printed at actual size, not “fit to page”.</li>
    <li><b>Colour</b>, on <b>both sides</b> of the paper. The empty pages in the PDF are there on purpose, so the left and right pages come out right.</li>
    <li><b>Paper:</b> 100 to 130 gsm for the pages. Matt paper is easy to read; coated paper makes photos brighter.</li>
    <li><b>Cover:</b> the first page, on thick card (250 to 300 gsm), one side only.</li>
  </ul>
  <h2>Choosing a binding</h2>
  <ul>
    <li><b>Spiral:</b> the cheapest and quickest. Opens flat.</li>
    <li><b>Soft cover</b> (perfect binding): looks like a paperback. Best with about 40 pages or more.</li>
    <li><b>Hard cover:</b> the nicest gift. Shops that bind college projects and theses often do it.</li>
  </ul>
  <h2>Before you print it all</h2>
  <ul>
    <li>Print one page with a photo first, to check the colours and the size.</li>
    <li>Shop staff will see the pages. Take out anything private in the preview before you make the PDF.</li>
    <li>Ask the shop to delete the file from their computer afterwards, or copy it from a pen drive you keep.</li>
  </ul>
  <p><a className="go" href="/make">Make your book</a></p>
</main><Foot /></>;

export const Missing = () => <><Top small /><main className="read"><h1>This page does not exist</h1><p>The address may have a typing mistake, or the page has moved.</p><p><a className="go" href="/">Go to the first page</a></p></main><Foot /></>;
