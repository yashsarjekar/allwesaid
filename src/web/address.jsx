import { useEffect, useRef, useState } from 'react';
import STATES from './states.json';
import { OFFER, num, rupees } from './site.js';

const EMPTY = { name: '', phone: '', email: '', line1: '', line2: '', city: '', state: '', pin: '', agreed: false };

/** Sends one file and reports how much has gone. fetch cannot report that, so this uses the older way. */
function send(part, blob, key, onGone) {
  return new Promise((ok, no) => {
    const x = new XMLHttpRequest(); x.open('PUT', `/api/orders/files/${part}`); x.setRequestHeader('x-order-key', key); x.responseType = 'json';
    // A phone that loses its signal may never say so. If nothing moves for a while, stop waiting and tell the buyer.
    let quiet; const moving = () => { clearTimeout(quiet); quiet = setTimeout(() => { x.abort(); no(new Error('Sending your book has stopped. Nothing was charged. Check your connection and try again.')); }, 45_000); };
    moving(); x.onloadend = () => clearTimeout(quiet);
    x.upload.onprogress = (e) => { moving(); onGone(e.loaded); };
    x.onload = () => (x.status === 200 ? ok() : no(Object.assign(new Error(x.response?.problem ?? 'The book could not be sent. Please try again.'), { status: x.status })));
    x.onerror = () => no(new Error('The connection dropped while sending your book. Nothing was charged. Please try again.'));
    x.send(blob);
  });
}
async function post(url, body, key) {
  const r = await fetch(url, { method: 'POST', headers: { ...(body && { 'content-type': 'application/json' }), ...(key && { 'x-order-key': key }) }, body: body && JSON.stringify(body) }).catch(() => null);
  if (!r) throw new Error('You seem to be offline. Nothing was charged. Please try again.');
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.problem ?? 'Something went wrong. Nothing was charged. Please try again.'), { fields: data.fields, status: r.status });
  return data;
}

export function Address({ heading, book, engine, example, leave }) {
  const [v, setV] = useState(EMPTY), [wrong, setWrong] = useState({}), [problem, setProblem] = useState(''), [doing, setDoing] = useState(null);
  const files = useRef(null), order = useRef(null), form = useRef(null);
  // The printer's files are made while the buyer types, so there is less to wait for.
  const start = () => { const p = engine.current.ask('make', { print: 'hard' }, (s) => setDoing((d) => d && s.step === 'making' ? { text: 'Making the printer’s files', part: s.n / s.total } : d)); p.catch(() => {}); return p; };
  useEffect(() => { files.current = start(); }, []);

  // Take the buyer to the first field that needs fixing, once it can be typed in again.
  useEffect(() => { if (!doing) form.current?.querySelector('[aria-invalid=true]')?.focus(); }, [doing]);

  const change = (k) => (e) => { const x = e.target.type === 'checkbox' ? e.target.checked : e.target.value; setV((o) => ({ ...o, [k]: x })); if (wrong[k]) setWrong(({ [k]: _, ...rest }) => rest); };
  const submit = async (e) => {
    e.preventDefault(); setProblem(''); setWrong({}); setDoing({ text: 'Checking your details' });
    try {
      const details = { ...v, title: book.title.slice(0, 160) }, same = JSON.stringify(details);
      if (order.current?.same !== same) {
        order.current = { ...(await post('/api/orders', details)), same };
        try { localStorage.setItem('order-key', order.current.key); } catch { /* private mode: the link still works */ }
      }
      setDoing({ text: 'Making the printer’s files' });
      const made = await files.current.catch(() => (files.current = start()));
      const { inside, cover } = made.files, all = inside.size + cover.size;
      const gone = (before) => (n) => setDoing({ text: `Sending your book, ${num(Math.ceil(all / 1e6))} MB`, part: Math.min(1, (before + n) / all) });
      gone(0)(0); await send('cover', cover, order.current.key, gone(0)); await send('inside', inside, order.current.key, gone(cover.size));
      setDoing({ text: 'Opening the payment page' });
      const { url } = await post('/api/orders/pay', null, order.current.key);
      leave(); location.assign(url);
    } catch (err) {
      setDoing(null);
      if (err.status === 409) { leave(); return location.assign('/order'); }
      if (err.status === 404) order.current = null;
      if (err.fields) setWrong(err.fields);
      setProblem(err.message);
    }
  };
  const field = (k, label, more = {}) => <label key={k} className={more.wide ? 'full' : more.half ? '' : 'roomy'}>{label}
    <input name={k} value={v[k]} onChange={change(k)} disabled={!!doing} required={k !== 'line2'} aria-invalid={!!wrong[k]} aria-describedby={wrong[k] ? `${k}-wrong` : undefined} {...{ ...more, wide: undefined, half: undefined }} />
    {wrong[k] && <small id={`${k}-wrong`} className="bad">{wrong[k]}</small>}</label>;

  return <>
    <h1 ref={heading} tabIndex="-1">Where should it go?</h1>
    <div className="orderbox">
      <form ref={form} onSubmit={submit}>
        {field('name', 'Full name', { autoComplete: 'name', maxLength: 80, minLength: 2, wide: 1 })}
        {field('phone', 'Mobile number', { type: 'tel', inputMode: 'tel', autoComplete: 'tel', maxLength: 18 })}
        {field('email', 'Email', { type: 'email', autoComplete: 'email', maxLength: 120 })}
        {field('line1', 'House and street', { autoComplete: 'address-line1', maxLength: 120, minLength: 4, wide: 1 })}
        {field('line2', 'Area or landmark (optional)', { autoComplete: 'address-line2', maxLength: 120, wide: 1 })}
        {field('pin', 'PIN code', { inputMode: 'numeric', autoComplete: 'postal-code', maxLength: 7, half: 1 })}
        {field('city', 'City or town', { autoComplete: 'address-level2', maxLength: 60, minLength: 2, half: 1 })}
        <label className="full">State<select name="state" value={v.state} onChange={change('state')} disabled={!!doing} required aria-invalid={!!wrong.state} autoComplete="address-level1"><option value="" disabled>Choose a state</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>{wrong.state && <small className="bad">{wrong.state}</small>}</label>
        <label className="full tick"><input type="checkbox" name="agreed" checked={v.agreed} onChange={change('agreed')} disabled={!!doing} required aria-invalid={!!wrong.agreed} /><span>I am 18 or older. I have read my pages and I am happy for both sides of this chat to be printed. I understand that staff at the printing company may see it.</span></label>
        {problem && <p className="bad full" role="alert">{problem}</p>}
        {doing && <div className="full doing" role="status"><p>{doing.text}…</p><progress value={doing.part} max="1" /><small>Please keep this page open.</small></div>}
        <button className="go full" disabled={!!doing}>{doing ? 'One moment…' : `Pay ${rupees(OFFER.price)} (test)`}</button>
      </form>
      <aside><h2>{book.title}</h2><dl><dt>Hardcover, A5, colour</dt><dd>{book.pages} pages</dd><dt>Messages</dt><dd>{num(book.messages)}</dd>{book.photos > 0 && <><dt>Photos</dt><dd>{num(book.photos)}</dd></>}<dt>Delivery in India</dt><dd>Included</dd><dt className="sum">Total</dt><dd className="sum">{rupees(OFFER.price)}</dd></dl>
        <p><small>{example ? 'This is the example book, so you can try every step. ' : ''}Your book is sent to us when you press Pay. If you do not finish paying, we erase it after about 24 hours. <a href="/privacy" target="_blank">What we keep</a></small></p></aside>
    </div>
  </>;
}
