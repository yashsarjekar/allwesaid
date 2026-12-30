import { useEffect, useRef, useState } from 'react';
import { ASKS, NAME, count, inIndia, isLive, num, pdfPrice } from './site.js';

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
 * The last step. The payment window opens on top of this page, because the chat lives only in this tab.
 * This tab learns about the payment by asking the server: every few seconds, when the window says something, and when the buyer comes back to the tab.
 */
export function Buy({ heading, book, engine, example, id, paid, setPaidFor, leaving }) {
  const [india, setIndia] = useState(true), [live, setLive] = useState(false), [problem, setProblem] = useState(''), [waiting, setWaiting] = useState(null), [making, setMaking] = useState(null), [file, setFile] = useState(null);
  const free = example || paid, askNow = useRef(null), dodo = useRef(null);
  useEffect(() => { setIndia(inIndia()); setLive(isLive()); }, []);
  useEffect(() => () => file && URL.revokeObjectURL(file.url), [file]);

  // Watch for the payment, wherever the buyer pays.
  const ref = waiting?.ref;
  useEffect(() => {
    if (!ref) return;
    let on = true, tries = 0, timer;
    const check = async () => {
      clearTimeout(timer);
      const r = await fetch(`/api/pdf/status/${ref}`).then((x) => x.json()).catch(() => null);
      if (!on) return;
      if (r?.paid) { remember(id, ref); dodo.current?.closeWindow(); setWaiting(null); setPaidFor(id); return; }
      clearTimeout(timer); if (++tries < 450) timer = setTimeout(check, 4000); // about half an hour
    };
    askNow.current = check;
    const bc = typeof BroadcastChannel === 'function' ? new BroadcastChannel(CHANNEL) : null;
    if (bc) bc.onmessage = (e) => e.data?.ref === ref && check();
    const back = () => document.visibilityState === 'visible' && check();
    document.addEventListener('visibilitychange', back);
    timer = setTimeout(check, 4000);
    return () => { on = false; askNow.current = null; clearTimeout(timer); bc?.close(); document.removeEventListener('visibilitychange', back); };
  }, [ref, id, setPaidFor]);
  // Leaving this step takes the payment window away too.
  useEffect(() => () => { leaving.current = false; dodo.current?.closeWindow(); }, [leaving]);

  const show = async (got) => {
    const say = (state) => setWaiting((w) => (w?.ref === got.ref ? { ...w, state } : w));
    setWaiting({ ...got, state: 'opening' });
    try {
      const d = dodo.current = await import('./dodo.js');
      if (!d.isDodo(got.url)) return say('closed'); // the stand-in page on a developer's computer
      leaving.current = true; // a bank's page may have to open, and the browser must not get in the way
      const slow = setTimeout(() => say('slow'), 15000);
      d.openWindow(got.url, got.mode, (what) => {
        clearTimeout(slow);
        if (what === 'done') askNow.current?.();
        else { if (what !== 'ready') leaving.current = false; say(what); }
      });
    } catch { leaving.current = false; say('broken'); }
  };
  const pay = async () => {
    setProblem('');
    if (!id) return setProblem('Your book is still getting ready. Please try again in a moment.');
    setWaiting({ state: 'opening' });
    try {
      const got = await ask('/api/pdf/checkout', { book: id, country: india ? 'IN' : '' });
      await show({ ...got, url: new URL(got.url, location.href).href });
    } catch (e) { setWaiting(null); setProblem(e.message); }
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
          <button className="go full" onClick={pay}>Pay {price}{live ? '' : ' (test)'}</button>
          <p><small>The payment window opens on this page. It is run by Dodo Payments, who sell the book on our behalf and ask for your {ASKS}. You see the final price, with any tax, before you pay. Your chat is not sent. We send only a code made from it, so we know this book is paid for. <a href="/privacy" target="_blank">Privacy</a>, <a href="/refunds" target="_blank">Refunds</a></small></p>
        </>}
        {!free && waiting && <div role="status">
          {waiting.state === 'opening' ? <p className="spin">Opening the payment window…</p> : <>
            <h2>{waiting.state === 'ready' ? 'Finish paying in the payment window' : waiting.state === 'closed' ? 'Did you pay?' : 'The payment window did not open'}</h2>
            <p>{waiting.state === 'closed' ? 'If you did, your book unlocks here in a few seconds. If not, nothing was charged.' : waiting.state === 'expired' ? 'It was open for too long. Nothing was charged. Please start again.' : 'Your book unlocks here by itself when the payment goes through.'}</p>
            <p>{waiting.state === 'closed' && <button className="go" onClick={() => show(waiting)}>Open it again</button>} {waiting.state !== 'expired' && <a className="plain" href={waiting.url} target="_blank" rel="noopener">Pay in a new tab instead</a>} <button className="plain" onClick={() => setWaiting(null)}>{waiting.state === 'expired' ? 'Start again' : 'I did not pay'}</button></p>
          </>}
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
