import { useCallback, useEffect, useRef, useState } from 'react';
import { COVERS, FIRST_COVER } from '../core/covers.js';
import { Engine } from './engine.js';
import { ExportHelp, Top } from './pages.jsx';
import { Buy, alreadyPaid } from './buy.jsx';
import { NAME, OFFER, count, inIndia, num, pdfPrice } from './site.js';

const STEPS = [['open', 'Open'], ['choose', 'Choose'], ['read', 'Read'], ['get', 'Download']];
const MARK = `PREVIEW · ${NAME.toUpperCase()}`;
const LONG = 600; // pages: fine on a computer, slow on an older phone

export function Make() {
  const engine = useRef(null), [wanted, showStep] = useState('open'), [busy, setBusy] = useState(null), [problem, setProblem] = useState('');
  const [chat, setChat] = useState(null), [book, setBook] = useState(null), [example, setExample] = useState(false), [out, setOut] = useState([]);
  const [pick, setPick] = useState({ from: '', to: '', what: 'best', me: '' }), heading = useRef(null), leaving = useRef(false);
  const [id, setId] = useState(null), [paidFor, setPaidFor] = useState(null), [color, setColor] = useState(FIRST_COVER);

  const paid = !!id && paidFor === id; // paid for this very chat, not for one opened before it

  // The forward button can ask for a step that has nothing to show any more.
  const step = !chat ? 'open' : !book && (wanted === 'read' || wanted === 'get') ? 'choose' : wanted;
  // Each step is a place in the browser's history, so the phone's back button goes back one step and does not lose the chat.
  const setStep = useCallback((to) => { if ((history.state?.step ?? 'open') !== to) history.pushState({ step: to }, ''); showStep(to); }, []);
  useEffect(() => { const back = (e) => { setProblem(''); showStep(engine.current?.worker ? e.state?.step ?? 'open' : 'open'); }; addEventListener('popstate', back); return () => removeEventListener('popstate', back); }, []);

  const open = useCallback(async (file, isExample = false) => {
    const e = engine.current ??= new Engine();
    setProblem(''); setBusy('Opening your chat'); setBook(null); setOut([]); setId(null); setPaidFor(null); setColor(FIRST_COVER);
    try {
      const c = await e.open(file);
      setChat(c); setExample(isExample); setPick({ from: c.first, to: c.last, what: 'best', me: c.people[1] ?? c.people[0] }); setStep('choose');
      if (!isExample) {
        count('chat_opened');
        // Only this fingerprint leaves the device. It tells us whether this chat was paid for before.
        e.ask('fingerprint', true).then(({ fingerprint: x }) => { setId(x); alreadyPaid(x).then((p) => p && setPaidFor(x)); }, () => {});
      }
    } catch (err) { setProblem(err.message); setStep('open'); }
    setBusy(null);
  }, []);
  const openExample = useCallback(async () => {
    setProblem(''); setBusy('Opening the example');
    const r = await fetch('/example-chat.zip').catch(() => null);
    if (!r?.ok) { setBusy(null); return setProblem('We could not load the example. Check your internet connection and try again.'); }
    open(await r.blob(), true);
  }, [open]);

  useEffect(() => { history.replaceState({ step: 'open' }, ''); count('visit'); if (new URLSearchParams(location.search).has('example')) openExample(); return () => engine.current?.close(); }, [openExample]);
  useEffect(() => { if (step !== 'open') heading.current?.focus({ preventScroll: true }); scrollTo(0, 0); }, [step]);
  useEffect(() => {
    // The chat lives only in this tab, so closing it by mistake would mean starting again.
    const warn = (e) => { if (!leaving.current && step !== 'open' && !example) e.preventDefault(); };
    addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn);
  }, [step, example]);

  const makeBook = async () => {
    setProblem(''); setBusy(pick.what === 'best' ? 'Choosing the best moments' : 'Laying out the pages'); setOut([]);
    try {
      const r = await engine.current.ask('choose', { from: pick.from, to: pick.to, me: pick.me, best: pick.what === 'best' ? OFFER.pdf.best : 0 }, (s) => s.step === 'making' && setBusy('Laying out the pages'));
      setBook(r.book); setStep('read'); if (!example) count('book_read');
    } catch (e) { setProblem(e.message); }
    setBusy(null);
  };
  const takeOut = async (without) => {
    setProblem('');
    try { const r = await engine.current.ask('layOut', { without }); setOut(without); setBook(r.book); } catch (e) { setProblem(e.message); }
  };
  const paintCover = async (to) => {
    setProblem('');
    try { await engine.current.ask('recolor', { color: to }); setColor(to); } catch (e) { setProblem(e.message); }
  };

  const at = STEPS.findIndex(([k]) => k === step);
  return <>
    <Top small />
    <nav className="where" aria-label="Steps"><ol>{STEPS.map(([k, label], i) => <li key={k} aria-current={i === at ? 'step' : undefined} className={i < at ? 'done' : ''}>{i < at ? <button onClick={() => { setProblem(''); setStep(k); }}>{label}</button> : label}</li>)}</ol></nav>
    <main className={`make ${step}`}>
      <div aria-live="polite" className="sr">{busy}</div>
      {step === 'open' && <Open {...{ busy, problem, open, openExample }} />}
      {step === 'choose' && <Choose {...{ heading, chat, pick, setPick, engine, busy, problem, makeBook, example }} />}
      {step === 'read' && <Read {...{ heading, book, engine, out, takeOut, problem, example, color, paintCover }} mark={example || paid ? '' : MARK} paid={paid} next={() => setStep('get')} back={() => setStep('choose')} />}
      {step === 'get' && <Buy {...{ heading, book, engine, example, id, paid, setPaidFor, leaving }} />}
    </main>
  </>;
}

function Open({ busy, problem, open, openExample }) {
  const [over, setOver] = useState(false);
  return <>
    <h1>Open your chat</h1>
    <p>Choose the file you exported from WhatsApp. It opens on this device and is not sent anywhere.</p>
    {problem && <p className="bad" role="alert">{problem}</p>}
    <label className={`drop ${over ? 'over' : ''} ${busy ? 'off' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) open(f); }}>
      <input type="file" disabled={!!busy} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) open(f); }} />
      {busy ? <span className="spin">{busy}…</span> : <><span className="go">Choose the chat file</span><small>A .zip or .txt file. On a computer you can drop it here.</small></>}
    </label>
    <p className="or">No file yet? <button className="text" disabled={!!busy} onClick={openExample}>Try our example chat</button></p>
    <h2>How to get the file</h2>
    <ExportHelp />
  </>;
}

function Choose({ heading, chat, pick, setPick, engine, busy, problem, makeBook, example }) {
  const [size, setSize] = useState(null);
  useEffect(() => { let on = true; engine.current.ask('guess', { from: pick.from, to: pick.to }).then((s) => on && setSize(s), (e) => on && setSize({ problem: e.message })); return () => { on = false; }; }, [engine, pick.from, pick.to]);
  const set = (k) => (e) => { const v = e.target.value; setPick((p) => ({ ...p, [k]: v })); };
  const people = chat.people, long = pick.what === 'all' && size?.pages > LONG;
  return <>
    <h1 ref={heading} tabIndex="-1">Choose what goes in</h1>
    <p>{example ? 'Our made-up example has ' : ''}{num(chat.total)} messages with {people.length > 3 ? `${people.length} people` : people.join(' and ')}.</p>
    <div className="pair">
      <label>From<input type="date" value={pick.from} min={chat.first} max={chat.last} disabled={!!busy} onChange={set('from')} /></label>
      <label>To<input type="date" value={pick.to} min={chat.first} max={chat.last} disabled={!!busy} onChange={set('to')} /></label>
    </div>
    {size?.problem && <p className="bad" role="alert">{size.problem}</p>}
    <fieldset disabled={!!busy}>
      <legend>How much of it?</legend>
      <label className="option"><input type="radio" name="what" value="best" checked={pick.what === 'best'} onChange={set('what')} /><span><b>The best moments</b>Photos, long messages and big days from every month, up to {OFFER.pdf.best} pages. Easy to print.</span></label>
      <label className="option"><input type="radio" name="what" value="all" checked={pick.what === 'all'} onChange={set('what')} /><span><b>Every message</b>{size?.pages ? `About ${num(size.pages)} pages for ${num(size.messages)} messages.` : 'Nothing left out.'}</span></label>
    </fieldset>
    {long && <p className="hint">That is a long book, about {num(size.pages)} pages. It works best on a computer, and printing it would cost more. Fewer dates or the best moments make it shorter.</p>}
    <label>Whose messages go on the right?<select value={pick.me} disabled={!!busy} onChange={set('me')}>{people.map((p) => <option key={p}>{p}</option>)}</select></label>
    {!chat.dateSure && <p className="hint">We could not tell whether the dates in this file are day first or month first. We used {chat.dateOrder === 'dmy' ? 'day first' : 'month first'}. Please check them on the pages.</p>}
    {problem && <p className="bad" role="alert">{problem}</p>}
    <button className="go" disabled={!!busy || !size?.pages} onClick={makeBook}>{busy ? `${busy}…` : 'See my book'}</button>
  </>;
}

function Read({ heading, book, engine, out, takeOut, problem, next, example, mark, paid, color, paintCover }) {
  const [chosen, setChosen] = useState(null), [working, setWorking] = useState(false), box = useRef(null);
  useEffect(() => { if (chosen) box.current?.showModal(); else box.current?.close(); }, [chosen]);
  const change = async (list) => { setChosen(null); setWorking(true); await takeOut(list); setWorking(false); };
  const [india, setIndia] = useState(true);
  useEffect(() => setIndia(inIndia()), []);
  return <>
    <div className="readtop">
      <h1 ref={heading} tabIndex="-1">{book.title}</h1>
      <p className="count">{num(book.messages)}{book.messages < book.outOf ? ` of ${num(book.outOf)}` : ''} messages{book.photos ? ` and ${num(book.photos)} photos` : ''}. Tap a message to take it out.</p>
      {book.photosMissing > 0 && <p className="hint">{num(book.photosMissing)} photos or videos were not in the export. To include photos, export again and choose to include media.</p>}
      {book.cannotPrint.length > 0 && <p className="hint">We cannot print these letters yet, so they show as grey boxes: {book.cannotPrint.join(' ')}</p>}
      {problem && <p className="bad" role="alert">{problem}</p>}
    </div>
    <div className="pages" aria-busy={working}>
      <fieldset className="colors" disabled={working}>
        <legend>Cover colour</legend>
        {Object.entries(COVERS).map(([k, c]) => <label key={k}><input type="radio" name="color" value={k} checked={color === k} onChange={() => paintCover(k)} /><i style={{ background: c.ground }} aria-hidden="true" />{c.name}</label>)}
      </fieldset>
      <Page {...{ engine, book, mark, color }} page={-1} label="Front cover" />
      {book.kinds.map((kind, i) => kind === 'blank' && i > 1 ? null : <Page key={i} {...{ engine, book, mark }} page={i} blank={kind === 'blank'} label={kind === 'chat' ? `Page ${i - 1}` : kind === 'title' ? 'Title page' : kind === 'blank' ? 'Empty page' : 'Last page'} onChoose={setChosen} />)}
    </div>
    <dialog ref={box} onClose={() => setChosen(null)} aria-labelledby="takeout">{chosen && <>
      <h2 id="takeout">Take this message out?</h2>
      <blockquote><b>{chosen.from}</b>{chosen.text}</blockquote>
      <button className="go" onClick={() => change([...out, chosen.id])}>Take it out</button><button className="plain" onClick={() => setChosen(null)}>Keep it</button>
    </>}</dialog>
    <div className="bar">
      <p role="status">{working ? 'Laying out the pages…' : <><b>{num(book.pages)} pages</b>{example ? ' · free example' : paid ? ' · paid' : ` · preview · PDF ${pdfPrice(india)}`}</>}</p>
      {out.length > 0 && <button className="plain" disabled={working} onClick={() => change(out.slice(0, -1))}>Undo ({out.length})</button>}
      <button className="go" disabled={working} onClick={next}>{example || paid ? 'Download the PDF' : 'Get the PDF'}</button>
    </div>
  </>;
}

/** One page. It is drawn only while it is near the screen, so a long book does not fill the phone's memory. */
function Page({ engine, book, page, label, blank, onChoose, mark, color }) {
  const hold = useRef(null), canvas = useRef(null), [near, setNear] = useState(false), [drawn, setDrawn] = useState(false);
  useEffect(() => { const o = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '90% 0px' }); o.observe(hold.current); return () => o.disconnect(); }, []);
  useEffect(() => {
    const el = canvas.current; if (!near || blank) return;
    let on = true; const width = Math.min(1100, Math.round(hold.current.clientWidth * Math.min(devicePixelRatio || 1, 2.5)));
    engine.current.ask('paint', { page, width, mark }).then(({ image }) => {
      if (!on || !image) return image?.close();
      el.width = image.width; el.height = image.height; el.getContext('bitmaprenderer').transferFromImageBitmap(image); setDrawn(true);
    }, () => {});
    return () => { on = false; };
  }, [near, book, page, blank, engine, mark, color]);
  useEffect(() => { if (!near && drawn) { canvas.current.width = canvas.current.height = 1; setDrawn(false); } }, [near, drawn]);
  const spots = book.spots[page] ?? [];
  return <figure className={`page ${page < 0 ? 'front' : ''}`}><div ref={hold} className={drawn || blank ? 'sheet' : 'sheet wait'}>
    <canvas ref={canvas} aria-hidden="true" />
    {page < 0 && <span className="sr">{book.title}</span>}
    {near && spots.map((s) => <button key={s.id + ':' + s.y} className="spot" style={{ top: `${s.y * 100}%`, height: `${s.h * 100}%` }} aria-label={`${s.from}: ${s.text}. Take out.`} onClick={() => onChoose(s)} />)}
  </div><figcaption>{label}</figcaption></figure>;
}
