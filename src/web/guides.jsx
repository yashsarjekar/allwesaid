// The guides: one page for each kind of search, answering the questions people ask Google (see docs/seo-plan.md).
// Each answer's first sentences answer the question directly. The same words go into the page's structured data.
import { Foot, Top } from './pages.jsx';
import { GUIDES, SITE, Schema, faqData } from './seo.jsx';
import { NAME, OFFER, rupees } from './site.js';

const PRICE = `${rupees(OFFER.pdf.inr)} in India, $${OFFER.pdf.usd} elsewhere`;

/** A question as a heading, its direct answer, and anything more under it. */
const Ask = ({ q, a, id, children }) => <><h2 id={id}>{q}</h2><p>{a}</p>{children}</>;
const Jump = ({ to, name = 'On this page' }) => <nav className="jump" aria-label={name}><b>{name}</b><ul>{to.map(([id, t]) => <li key={id}><a href={`#${id}`}>{t}</a></li>)}</ul></nav>;

function Guide({ path, title, short, qs, children, first = 'Short answer:', cta = <Cta /> }) {
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: NAME, item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: title, item: `${SITE}${path}` }] };
  return <><Top small /><main className="read guide">
    <nav className="crumbs" aria-label="You are here"><a href="/">{NAME}</a> › <span>Guides</span></nav>
    <h1>{title}</h1>
    <p className="short"><b>{first}</b> {short}</p>
    {children}
    {cta}
    <Others not={path} />
    <Schema data={crumbs} />{qs && <Schema data={faqData(qs)} />}
  </main><Foot /></>;
}

const Cta = () => <aside className="cta" aria-label="Make your book">
  <h2>Turn your chat into a book</h2>
  <p>Open your exported chat and read every page of your book free. The PDF is {PRICE}, paid once. Your chat stays on your device.</p>
  <p className="act"><a className="go" href="/make">Open your chat</a><a className="plain" href="/make?example=1">See the free example</a></p>
</aside>;

const Others = ({ not }) => <nav className="others" aria-label="More guides"><h2>More guides</h2><ul>
  {GUIDES.filter(([p]) => p !== not).map(([p, t, , lang]) => <li key={p} lang={lang}><a href={p}>{t}</a></li>)}
  <li><a href="/">The WhatsApp chat book</a></li></ul></nav>;

const Steps = () => <ol className="numbered">
  <li><b>Export the chat</b> from WhatsApp, with media if you want photos. <a href="/how-to-export-whatsapp-chat">How to export a chat</a>.</li>
  <li><b>Open the file</b> on <a href="/make">{NAME}</a>. The book is made in your browser and you can read every page free.</li>
  <li><b>Take out anything private</b> by tapping it, or choose a shorter time.</li>
  <li><b>Pay {PRICE}</b> and save the PDF.</li>
</ol>;

// ---- Printing ----

const PRINT = [
  { q: 'Can I print a WhatsApp chat?', a: 'Yes, but not from inside WhatsApp: the app has no print button. Export the chat as a file first, turn it into a PDF, and print the PDF like any other document.' },
  { q: 'How do I print an entire WhatsApp chat?', a: `Export the chat from WhatsApp, open the file on ${NAME} to make it into a book of A5 pages, then print the PDF at home or at a print shop. Every message is included, with photos, emoji and dates.` },
  { id: 'iphone', q: 'How do I print a WhatsApp chat from an iPhone?', a: `Open the chat, tap the name at the top, tap Export Chat and choose Save to Files. Open that file on ${NAME} in Safari and save the PDF. Then open the PDF in Files, tap Share, and tap Print. Your printer must support AirPrint; if it does not, print from a computer or at a shop.` },
  { id: 'android', q: 'How do I print a WhatsApp chat from an Android phone?', a: `Open the chat, tap the three dots, then More, then Export chat, and save the file to your phone or Google Drive. Open it on ${NAME} in Chrome and save the PDF. Then open the PDF, tap its menu, and choose Print. The steps are the same on Samsung and other Android phones.` },
  { id: 'computer', q: 'How do I print a WhatsApp chat from a computer or laptop?', a: 'For a chat with photos, export it on your phone, send the file to your computer, for example through Google Drive, and make the PDF there. Then open the PDF and press Ctrl+P, or Command+P on a Mac. On an A4 printer, choose "Fit to page".' },
  { id: 'web', q: 'Can I print a chat from WhatsApp Web?', a: 'Only a small part of it. Ctrl+P in WhatsApp Web prints what is on the screen, not the whole chat. WhatsApp Web can also export a chat, but without its photos. Use it for a few messages or a plain record, and export from your phone for everything else.' },
  { id: 'one', q: 'Can I print a single WhatsApp message?', a: 'Yes. Take a screenshot and print the picture, or press and hold the message, copy it and paste it into a document. For a few messages that is the quickest way.' },
  { id: 'photos', q: 'Can I print a WhatsApp chat with photos?', a: 'Yes, if you export the chat with media. The photos appear next to the messages they came with. Voice messages and videos cannot be printed, so the book shows a short note in their place.' },
  { q: 'How many pages will my chat be?', a: `It depends on how long the messages are and how many photos there are. The preview shows the exact number of pages before you pay. For a long chat, choose a date range, or let us pick the best moments, up to ${OFFER.pdf.best} pages.` },
  { q: 'How do I print a PDF or document someone sent me on WhatsApp?', a: 'Open the document in the chat. On an iPhone, tap Share, then Print. On Android, open it in your PDF app and choose Print from its menu. On a computer, download it from WhatsApp Web, open it and press Ctrl+P.' },
  { id: 'court', q: 'How do I print WhatsApp messages for court?', a: 'Ask your lawyer before you print anything, and keep the phone and the original chat as they are. Courts have their own rules about messages as evidence. Our book is a keepsake, not an evidence copy.' },
];

export const PrintChat = () => <Guide path="/print-whatsapp-chat" title="How to print a WhatsApp chat" qs={PRINT}
  short="WhatsApp has no print button. To print a whole chat, export it from WhatsApp, turn it into a PDF, and print the PDF at home or at a print shop. Screenshots only work for a few messages.">
  <Jump to={[['iphone', 'iPhone'], ['android', 'Android'], ['computer', 'Computer'], ['web', 'WhatsApp Web'], ['photos', 'With photos'], ['shop', 'At a print shop'], ['court', 'For court']]} />
  <Ask {...PRINT[0]} />
  <h2>Three ways to print a WhatsApp chat</h2>
  <div className="table"><table>
    <thead><tr><th>Way</th><th>Good for</th><th>What you get</th></tr></thead>
    <tbody>
      <tr><td>Screenshots</td><td>A few messages</td><td>Cut-off messages and many pages for a long chat</td></tr>
      <tr><td>The exported text file</td><td>A plain record</td><td>Every message as plain lines of text, no photos and no layout</td></tr>
      <tr><td>A chat book PDF</td><td>The whole conversation</td><td>Every message on designed pages, with photos, emoji, dates and a cover</td></tr>
    </tbody></table></div>
  <Ask {...PRINT[1]}><Steps /><p>Then print the PDF, as below.</p></Ask>
  <figure className="pic"><img src="/pictures/page-2.webp" alt="A printed page of a WhatsApp chat book: messages in speech bubbles, a sunset photo and the date as a heading" width="723" height="1025" loading="lazy" /><figcaption>A page from the example book, ready to print</figcaption></figure>
  {PRINT.slice(2, 9).map((x) => <Ask key={x.q} {...x} />)}
  <h2 id="shop">Printing your chat at a shop</h2>
  <p>The PDF has A5 pages, about 15 by 21 cm, with the cover first. Any print shop that prints in colour can make it into a book. Ask for a quote first: prices vary a lot between shops and bindings.</p>
  <h3>What to ask for</h3>
  <ul>
    <li><b>Size:</b> A5 (148 × 210 mm), printed at actual size, not “fit to page”.</li>
    <li><b>Colour</b>, on <b>both sides</b> of the paper. The empty pages in the PDF are there on purpose, so the left and right pages come out right.</li>
    <li><b>Paper:</b> 100 to 130 gsm for the pages. Matt paper is easy to read; coated paper makes photos brighter.</li>
    <li><b>Cover:</b> the first page, on thick card (250 to 300 gsm), one side only.</li>
  </ul>
  <h3>Choosing a binding</h3>
  <ul>
    <li><b>Spiral:</b> the cheapest and quickest. Opens flat.</li>
    <li><b>Soft cover</b> (perfect binding): looks like a paperback. Best with about 40 pages or more.</li>
    <li><b>Hard cover:</b> the nicest gift. Shops that bind college projects and theses often do it.</li>
  </ul>
  <h3>Before you print it all</h3>
  <ul>
    <li>Print one page with a photo first, to check the colours and the size.</li>
    <li>Shop staff will see the pages. Take out anything private in the preview before you make the PDF.</li>
    <li>Ask the shop to delete the file from their computer afterwards, or print from a pen drive you keep.</li>
  </ul>
  {PRINT.slice(9).map((x) => <Ask key={x.q} {...x} />)}
</Guide>;

// ---- PDF ----

const PDF = [
  { q: 'How do I convert a WhatsApp chat to PDF?', a: `Export the chat from WhatsApp, open the file on ${NAME}, read the book free, then pay ${PRICE} and save it as a PDF. The PDF has every message, with photos, emoji and dates, on A5 pages.` },
  { q: 'Can I convert WhatsApp text to a PDF online?', a: `Yes, but check where your chat goes. Many online converters upload the file to their server. ${NAME} makes the PDF in your own browser, so your messages and photos are never sent to us.` },
  { q: 'How do I save a WhatsApp chat as a PDF on iPhone?', a: `Export the chat and choose Save to Files. Then open ${NAME} in Safari, tap "Choose the chat file" and pick the export from Files. When the book is ready, save the PDF to Files.` },
  { q: 'How do I save a WhatsApp chat as a PDF on Android?', a: `Export the chat to your phone or to Google Drive. Then open ${NAME} in Chrome, tap "Choose the chat file" and pick the export. When the book is ready, the PDF saves to Downloads.` },
  { q: 'How do I save a WhatsApp chat as a PDF on a computer?', a: `Export the chat on your phone, send the file to your computer, then open it on ${NAME} in your browser. WhatsApp Web, Windows and Mac can export a chat too, but that file has no photos.` },
  { q: 'Can I convert a WhatsApp chat to PDF for free?', a: `You can read every page of your book free, and download the example book's PDF free. The PDF of your own chat is ${PRICE}, once. A free alternative: open the exported text file and use your phone's Print, then Save as PDF. You get plain text, without photos or layout.` },
  { q: 'Can I use the PDF as evidence?', a: `${NAME} makes keepsakes, not evidence copies. If you need a chat for a legal matter, ask your lawyer how it must be collected.` },
];

export const ChatToPdf = () => <Guide path="/whatsapp-chat-to-pdf" title="How to convert a WhatsApp chat to PDF" qs={PDF}
  short={`WhatsApp cannot save a chat as a PDF by itself. Export the chat as a file, then open the file in a tool that turns it into a PDF. On ${NAME}, the PDF is made in your browser, so your chat is not uploaded anywhere.`}>
  <Ask {...PDF[0]}><Steps /></Ask>
  <Ask {...PDF[1]}><p><a href="/privacy">Read what we receive, and what we never see</a>.</p></Ask>
  <Ask {...PDF[2]} />
  <Ask {...PDF[3]} />
  <Ask {...PDF[4]} />
  <h2>What the PDF looks like</h2>
  <ul>
    <li>Every message with its date and time, in speech bubbles, one person on each side.</li>
    <li>Photos next to the words that came with them.</li>
    <li>Emoji, Hindi, Marathi and English, drawn properly.</li>
    <li>A cover, a title page and A5 pages, ready for a print shop.</li>
  </ul>
  <figure className="pic"><img src="/pictures/page-3.webp" alt="A page of a WhatsApp chat saved as PDF: a long birthday message in a speech bubble with the date above it" width="723" height="1025" loading="lazy" /><figcaption>A page from the example PDF</figcaption></figure>
  <Ask {...PDF[5]} />
  <Ask {...PDF[6]} />
</Guide>;

// ---- Exporting ----

const EXPORT = [
  { q: 'Can I export an entire WhatsApp chat?', a: 'Yes. Export chat saves the conversation that is on your phone, from its first message to the latest, as one zip file. Messages you deleted, view once messages, and messages that did not come back after a phone change cannot be exported. In a very long chat, WhatsApp may leave out the oldest messages, especially with media.' },
  { q: 'Where do I find my exported WhatsApp chat?', a: 'Wherever you sent it. On iPhone, open the Files app and look in the folder you chose. On Android, look in Downloads in the Files app, or in Google Drive or your email if you sent it there. The file name starts with "WhatsApp Chat with".' },
  { q: 'Why is Export chat not showing in WhatsApp?', a: 'Check that you are inside the chat, not on the list of chats, and that WhatsApp is up to date. If it is still missing, someone in the chat may have turned on Advanced Chat Privacy, which stops anyone exporting that chat. They can turn it off in the chat\'s settings.' },
  { q: 'Why can\'t I export a WhatsApp chat with media?', a: 'The file may be too big for where you are sending it, such as email. Save it to Files or Google Drive instead. If that fails, export without media: the book still works, with a short note where each photo was.' },
  { q: 'Can I export all WhatsApp chats at once?', a: 'No. WhatsApp exports one chat at a time, so repeat the steps for each chat you want to keep.' },
  { q: 'Can I export a WhatsApp chat for certain dates only?', a: `On WhatsApp Web, Windows and Mac, yes: choose Custom date range. On a phone, WhatsApp exports the whole chat. You can open that file on ${NAME} and choose the dates there.` },
  { q: 'How do I download or back up a WhatsApp conversation?', a: 'Export each chat you want to keep. A WhatsApp backup to Google Drive or iCloud is only for moving WhatsApp to a new phone: you cannot open it as a file. An exported chat is a file you can keep, read and print, but it cannot be put back into WhatsApp.' },
];

export const ExportChat = () => <Guide path="/how-to-export-whatsapp-chat" title="How to export a WhatsApp chat" qs={EXPORT}
  short="Open the chat, open its menu and choose Export chat. WhatsApp saves the conversation as a zip file, with or without photos. It works on Android, iPhone, WhatsApp Web, Windows and Mac, one chat at a time. For photos, export from your phone.">
  <h2>On Android</h2>
  <ol className="numbered"><li>Open the chat and tap the three dots at the top.</li><li>Tap <b>More</b>, then <b>Export chat</b>.</li><li>Choose <b>Include media</b> if you want photos, or <b>Without media</b>.</li><li>Choose where to save it: your phone's files, Google Drive or email.</li></ol>
  <h2>On iPhone</h2>
  <ol className="numbered"><li>Open the chat and tap the person's or group's name at the top.</li><li>Scroll down and tap <b>Export Chat</b>.</li><li>Choose <b>With all media</b>, <b>With selected media</b> or <b>Without media</b>.</li><li>Tap <b>Save to Files</b>.</li></ol>
  <h2 id="computer">On WhatsApp Web, Windows or Mac</h2>
  <ol className="numbered"><li>Open the chat, open its menu and choose <b>Export chat</b>.</li><li>Choose <b>All messages</b> or <b>Custom date range</b>.</li><li>Click <b>Export</b>. A zip file is saved to your computer.</li></ol>
  <p>This file has no photos, and disappearing messages are left out. For a book with photos, export from your phone.</p>
  <p className="source">Steps checked against <a href="https://faq.whatsapp.com/1180414079177245" rel="noopener">WhatsApp's help page on exporting a chat</a> on 30 December 2026. The names of the buttons can change between versions of WhatsApp.</p>
  {EXPORT.map((x) => <Ask key={x.q} {...x} />)}
  <h2>What can I do with the exported chat?</h2>
  <p>Keep the zip file somewhere safe, such as Google Drive, as a copy of your conversation. Or open it on <a href="/make">{NAME}</a> to read it as a book, <a href="/whatsapp-chat-to-pdf">save it as a PDF</a> or <a href="/print-whatsapp-chat">print it</a>.</p>
</Guide>;

// ---- Gift ----

const GIFT = [
  { q: 'Can I give a chat book as a gift?', a: 'Yes. A chat book is one of the most personal gifts you can make, because the person you give it to wrote half of it: the first hello, the jokes, the photos and the big days.' },
  { q: 'How do I make a WhatsApp chat book as a gift?', a: `Export your chat with that person, open it on ${NAME} and choose what goes in: every message, a time such as your first year, or the best moments. Read every page, take out anything private, pay ${PRICE}, then print and bind the PDF at a local shop.` },
  { q: 'What is the price of a WhatsApp chat book gift?', a: `The PDF is ${PRICE}, paid once. Printing and binding are paid to the print shop you choose, so ask them for a quote. A hard cover costs more than a spiral.` },
  { q: 'Can I make it at the last minute?', a: 'Yes. There is nothing to wait for in the post: the book is made in a few minutes on your phone or computer. Ask your print shop how long binding takes; spiral binding is usually the quickest.' },
];

export const ChatBookGift = () => <Guide path="/whatsapp-chat-book-gift" title="A WhatsApp chat book as a gift" qs={GIFT}
  short="A chat book is your conversation with someone, made into a book. Make it from your WhatsApp chat in a few minutes, read every page free, then print it at a local shop to give.">
  <Ask {...GIFT[0]} />
  <figure className="pic"><img src="/pictures/cover.webp" alt="The cover of a chat book gift with the names Aarav and Meera" width="723" height="1025" loading="lazy" /><figcaption>The cover of the example book</figcaption></figure>
  <Ask {...GIFT[1]}><Steps /><p><a href="/print-whatsapp-chat#shop">What to ask the print shop for</a>.</p></Ask>
  <h2>WhatsApp chat book gift ideas</h2>
  <ul>
    <li><b>For a boyfriend or girlfriend:</b> the weeks before you were together, when both of you were still pretending it was only a chat.</li>
    <li><b>Anniversary:</b> your chat from the first message to the day you met, or your whole first year.</li>
    <li><b>Birthday:</b> a year of messages, from their last birthday to this one.</li>
    <li><b>Long distance:</b> every good morning and good night.</li>
    <li><b>Wedding:</b> the chat from your first hello to the wedding day.</li>
    <li><b>Parents and grandparents:</b> the family group, with the photos everyone shared.</li>
    <li><b>A friend moving away:</b> the years of plans, jokes and voice-note excuses.</li>
  </ul>
  <Ask {...GIFT[2]} />
  <Ask {...GIFT[3]} />
  <h2>Before you give it</h2>
  <ul>
    <li>Read every page. Take out passwords, codes, account numbers and anything the other person would not want on paper.</li>
    <li>For a group chat, think about everyone in it, not only the person you give it to.</li>
  </ul>
</Guide>;

// ---- The same help in Hinglish: Hindi in English letters, the way people type these searches ----

const HINDI = [
  { q: 'WhatsApp chat ka print out kaise nikale?', a: `Pehle WhatsApp se chat export karein. Phir us file ko ${NAME} par kholein aur PDF save karein. Ab PDF ko apne printer par ya kisi print shop par print karein. Isse poori chat ek saath print hoti hai, screenshot lene ki zaroorat nahi.` },
  { q: 'WhatsApp chat book kaise banaye?', a: `Export ki hui file ${NAME} par kholein aur chunein ki kaunsi dates ya kaunse messages chahiye. Aapki chat ek book ban jaati hai, cover aur photos ke saath. Har page free mein padh sakte hain. Pasand aaye to ${rupees(OFFER.pdf.inr)} dekar PDF save karein.` },
  { q: 'Photo ke saath chat ka print kaise nikale?', a: 'Phone se export karte waqt Include media chunein (iPhone par With all media). Tab photos apne messages ke saath hi print hoti hain. Voice message aur video print nahi ho sakte, isliye unki jagah ek chhota note aata hai.' },
  { q: 'Computer ya laptop se WhatsApp chat ka print kaise nikale?', a: 'Phone se chat export karke file ko Google Drive se computer par bhejein, PDF banayein aur Ctrl+P dabayein. WhatsApp Web se bhi chat export hoti hai, lekin usme photos nahi aati.' },
  { q: 'Kya WhatsApp chat ka PDF free mein ban sakta hai?', a: `Poori book free mein padh sakte hain, aur example book ka PDF bhi free hai. Aapki apni chat ka PDF ${rupees(OFFER.pdf.inr)} ka hai, sirf ek baar. Agar sirf sada text chahiye, to export ki hui text file ko seedha print kar sakte hain, bina photo aur design ke.` },
  { q: 'Kya meri chat safe hai?', a: 'Haan. Book aapke phone ya computer par hi banti hai. Aapke messages aur photos hamare paas nahi aate.' },
];

const CtaHindi = () => <aside className="cta" aria-label="Apni book banayein">
  <h2>Apni chat ki book banayein</h2>
  <p>Export ki hui chat kholein aur poori book free mein padhein. PDF {rupees(OFFER.pdf.inr)} ka hai, sirf ek baar. Website English mein hai.</p>
  <p className="act"><a className="go" href="/make">Chat kholein</a><a className="plain" href="/make?example=1">Free example dekhein</a></p>
</aside>;

export const PrintHindi = () => <Guide path="/whatsapp-chat-ka-print-kaise-nikale" title="WhatsApp chat ka print kaise nikale" qs={HINDI} first="Seedha jawab:" cta={<CtaHindi />}
  short="WhatsApp mein print ka button nahi hai. Poori chat print karne ke liye pehle chat export karein, phir uska PDF banayein, aur PDF ko ghar par ya print shop par print karein.">
  <Ask {...HINDI[0]} />
  <h3>Android phone par</h3>
  <ol className="numbered"><li>Chat kholein aur upar teen dots par tap karein.</li><li><b>More</b> par, phir <b>Export chat</b> par tap karein.</li><li>Photos chahiye to <b>Include media</b> chunein.</li><li>File ko phone mein ya Google Drive mein save karein.</li></ol>
  <h3>iPhone par</h3>
  <ol className="numbered"><li>Chat kholein aur upar naam par tap karein.</li><li>Neeche <b>Export Chat</b> par tap karein.</li><li>Photos chahiye to <b>With all media</b> chunein.</li><li><b>Save to Files</b> par tap karein.</li></ol>
  <Ask {...HINDI[1]} />
  <figure className="pic"><img src="/pictures/page-1.webp" alt="WhatsApp chat book ka pehla page: English aur Marathi messages, date ke saath" width="723" height="1025" loading="lazy" /><figcaption>Example book ka pehla page. Hindi, Marathi aur emoji sahi dikhte hain.</figcaption></figure>
  {HINDI.slice(2, 5).map((x) => <Ask key={x.q} {...x} />)}
  <h2>Print shop par kya bolein</h2>
  <ul>
    <li><b>Size:</b> A5, dono side, colour.</li>
    <li><b>Binding:</b> spiral sabse sasti hoti hai. Gift ke liye hard cover achha lagta hai.</li>
    <li><b>Pehle ek page</b> print karke dekhein, aur poore kaam ka rate pehle pooch lein.</li>
    <li>Shop wale pages dekh sakte hain, isliye private messages pehle hi hata dein.</li>
  </ul>
  <Ask {...HINDI[5]}><p><a href="/privacy">Privacy page (English)</a></p></Ask>
</Guide>;
