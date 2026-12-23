import { useEffect, useRef, useState } from 'react';
import { NAME, count, inIndia, num, pdfPrice } from './site.js';

const CHANNEL = 'allwesaid-pay';
const remember = (id, ref) => { try { localStorage.setItem(`paid-${id}`, ref); } catch { /* private mode: the server still knows */ } };

async function ask(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {}).catch(() => null);
  if (!r) throw new Error('You seem to be offline. Nothing was charged. Please try again.');
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.problem ?? 'Something went wrong. Nothing was charged. Please try again.');
  return data;
}

const forget = (id) => { try { localStorage.removeItem(`paid-${id}`); } catch { /* private mode */ } };

/**
 * Is this chat already paid for? Asked when a chat opens, so a buyer who lost the tab does not pay twice.
 * The server decides. The note in this browser counts only when the server cannot answer, so an old test payment does not open a book for ever.
 */
export async function alreadyPaid(id) {
  const r = await fetch(`/api/pdf/book/${id}`).then((x) => (x.ok ? x.json() : null)).catch(() => null);
  if (typeof r?.paid === 'boolean') { if (r.paid) remember(id, r.ref); else forget(id); return r.paid; }
  try { return !!localStorage.getItem(`paid-${id}`); } catch { return false; }
}

/**
 * The last step. The chat stays in this tab, so the payment page opens in a new one.
 * This tab learns about the payment three ways: a message from the "paid" page, asking the server every few seconds, and coming back to the tab.
 */
export function Buy({ heading, book, engine, example, id, paid, setPaidFor }) {
  const [india, setIndia] = useState(true), [problem, setProblem] = useState(''), [waiting, setWaiting] = useState(null), [making, setMaking] = useState(null), [file, setFile] = useState(null);
  const free = example || paid;
  useEffect(() => setIndia(inIndia()), []);
  useEffect(() => () => file && URL.revokeObjectURL(file.url), [file]);

  // Watch for the payment while the buyer pays in the other tab.
  const ref = waiting?.ref;
  useEffect(() => {
    if (!ref) return;
    let on = true, tries = 0, timer;
    const check = async () => {
      const r = await fetch(`/api/pdf/status/${ref}`).then((x) => x.json()).catch(() => null);
      if (!on) return;
      if (r?.paid) { remember(id, ref); setWaiting(null); setPaidFor(id); return; }
      clearTimeout(timer); if (++tries < 450) timer = setTimeout(check, 4000); // about half an hour
    };
    const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
    if (bc) bc.onmessage = (e) => e.data?.ref === ref && check();
    const back = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', back);
    timer = setTimeout(check, 4000);
    return () => { on = false; clearTimeout(timer); bc?.close(); document.removeEventListener('visibilitychange', back); };
  }, [ref, id, setPaidFor]);

  const pay = async () => {
    setProblem('');
    if (!id) return setProblem('Your book is still getting ready. Please try again in a moment.');
    // Opened straight away, while the tap still counts, or the browser would block it.
    const tab = window.open('', '_blank');
    try {
      const got = await ask('/api/pdf/checkout', { book: id, country: india ? 'IN' : '' });
      const url = new URL(got.url, location.href).href;
      if (tab) { tab.opener = null; tab.location.href = url; }
      setWaiting({ ref: got.ref, url, blocked: !tab });
    } catch (e) { tab?.close(); setProblem(e.message); }
  };

  const make = async () => {
    setProblem(''); setMaking({ part: 0 });
    try {
      const r = await engine.current.ask('make', { print: '' }, (s) => s.step === 'making' && setMaking({ part: s.n / s.total }));
      setFile({ url: URL.createObjectURL(r.files.inside), name: `${book.title.replace(/[\\/:*?"<>|]+/g, '')}.pdf`, mb: r.files.inside.size / 1e6 });
      count(example ? 'example_downloaded' : 'downloaded');
    } catch (e) { setProblem(e.message); }
    setMaking(null);
  };

  const price = pdfPrice(india);
  return <>
    <h1 ref={heading} tabIndex="-1">{free ? 'Your book is ready' : 'Get your book as a PDF'}</h1>
    <div className="orderbox">
      <div className="buy">
        {!free && !waiting && <>
          <p className="big">{price}</p>
          <p>Paid once, for this chat. {india ? <>Not in India? <button className="text" onClick={() => setIndia(false)}>See the price in dollars</button></> : <>In India? <button className="text" onClick={() => setIndia(true)}>See the price in rupees</button></>}</p>
          <ul className="ticks">
            <li>The whole book as one PDF, without the “Preview” writing</li>
            <li>Ready to print: A5 pages, cover first. <a href="/print-whatsapp-chat#shop" target="_blank">How to print it at a shop</a></li>
            <li>Change the dates or take messages out later and download again, free, whenever you open this same chat file</li>
          </ul>
          {problem && <p className="bad" role="alert">{problem}</p>}
          <button className="go full" onClick={pay}>Pay {price} (test)</button>
          <p><small>The payment opens in a new tab, handled by Dodo Payments, who sell the book on our behalf. You see the final price, with any tax, before you pay. Your chat is not sent. We send only a code made from it, so we know this book is paid for. <a href="/refunds" target="_blank">Refunds</a></small></p>
        </>}
        {!free && waiting && <div role="status">
          <h2>Finish paying in the other tab</h2>
          <p>This page will notice by itself when the payment goes through. Keep this tab open: your chat is here.</p>
          {waiting.blocked && <p className="hint">Your browser did not open the new tab. <a href={waiting.url} target="_blank" rel="noopener">Open the payment page</a></p>}
          <p><a className="plain" href={waiting.url} target="_blank" rel="noopener">Open the payment page again</a> <button className="plain" onClick={() => setWaiting(null)}>I did not pay</button></p>
        </div>}
        {free && <>
          {example ? <p>This is our made-up example, so its PDF is free. It is exactly what a buyer gets.</p> : <p className="good" role="status">Paid. Thank you! Make the PDF as often as you like with this chat file.</p>}
          {problem && <p className="bad" role="alert">{problem}</p>}
          {making && <div className="doing" role="status"><p>Making your PDF…</p><progress value={making.part} max="1" /><small>A long book can take a minute. Please keep this page open.</small></div>}
          {!making && !file && <button className="go full" onClick={make}>Make my PDF</button>}
          {file && <><a className="go full" href={file.url} download={file.name}>Save the PDF ({num(Math.max(1, Math.round(file.mb)))} MB)</a>
            <p>Next: <a href="/print-whatsapp-chat#shop">print it at a shop near you</a>, or keep it safe on your phone and computer. Changed something? <button className="text" onClick={() => setFile(null)}>Make it again</button></p></>}
        </>}
      </div>
      <aside><h2>{book.title}</h2><dl><dt>Pages</dt><dd>{num(book.pages)}</dd><dt>Messages</dt><dd>{num(book.messages)}</dd>{book.photos > 0 && <><dt>Photos</dt><dd>{num(book.photos)}</dd></>}<dt>Size</dt><dd>A5, 15 × 21 cm</dd>{!free && <><dt className="sum">Price</dt><dd className="sum">{price}</dd></>}</dl>
        <p><small>{NAME} never sees your messages. The book is made on this device.</small></p></aside>
    </div>
  </>;
}
