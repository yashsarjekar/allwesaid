import { useCallback, useEffect, useState } from 'react';
import { Foot, Top } from './pages.jsx';
import { rupees } from './site.js';

const STEPS = [['paid', 'Paid', 'We check your book before it goes to the printer.'], ['printing', 'At the printer', 'Your book is being printed and bound.'], ['sent', 'On its way', 'The courier has your book.'], ['delivered', 'Delivered', 'We hope you love it.']];

export function Order() {
  const [key, setKey] = useState(null), [order, setOrder] = useState(null), [problem, setProblem] = useState(''), [busy, setBusy] = useState(false), [copied, setCopied] = useState(false);
  const stopped = typeof location !== 'undefined' && new URLSearchParams(location.search).has('stopped');
  const look = useCallback(async (k) => {
    setProblem('');
    const r = await fetch('/api/orders/mine', { headers: { 'x-order-key': k } }).catch(() => null);
    const data = await r?.json().catch(() => null);
    if (r?.ok) setOrder(data); else setProblem(r ? data?.problem ?? 'Something went wrong. Please try again.' : 'You seem to be offline. Please try again.');
  }, []);
  useEffect(() => {
    let k = location.hash.slice(1); const saved = () => { try { return localStorage.getItem('order-key') ?? ''; } catch { return ''; } };
    k ||= saved();
    if (!k) { setKey(''); return; }
    try { localStorage.setItem('order-key', k); } catch { /* private mode */ }
    history.replaceState(null, '', `/order${location.search}#${k}`); setKey(k); look(k);
  }, [look]);
  const pay = async () => {
    setBusy(true); setProblem('');
    const r = await fetch('/api/orders/pay', { method: 'POST', headers: { 'x-order-key': key } }).catch(() => null), data = await r?.json().catch(() => null);
    if (r?.ok) return location.assign(data.url);
    setBusy(false); if (r?.status === 409) await look(key); else setProblem(data?.problem ?? 'You seem to be offline. Nothing was charged.');
  };
  const copy = async () => { try { await navigator.clipboard.writeText(`${location.origin}/order#${key}`); setCopied(true); } catch { setProblem('Copying did not work. You can bookmark this page instead.'); } };
  const at = STEPS.findIndex(([k]) => k === order?.step);

  return <><Top small /><main className="read orderpage" aria-live="polite">
    {key === '' && <><h1>No order on this device</h1><p>Open the link you saved when you ordered. If you have not ordered yet, start with your chat.</p><p><a className="go" href="/make">Make your book</a></p></>}
    {key !== '' && !order && !problem && <p className="spin">Looking up your order…</p>}
    {!order && problem && <><h1>We could not show this order</h1><p>{problem}</p><p><button className="go" onClick={() => look(key)}>Try again</button></p><p><a href="/make">Make a book</a></p></>}
    {order?.step === 'new' && <>
      <h1>{stopped ? 'You stopped before paying' : 'Not paid yet'}</h1>
      <p>Nothing was charged. {order.files_ready ? 'Your book is saved for about a day, so you can still finish.' : 'Your book did not reach us, so please make it again.'}</p>
      {problem && <p className="bad" role="alert">{problem}</p>}
      <p>{order.files_ready ? <button className="go" disabled={busy} onClick={pay}>{busy ? 'Opening the payment page…' : `Pay ${rupees(order.price)} (test)`}</button> : <a className="go" href="/make">Make your book</a>}</p>
      <p>Order {order.id}: {order.title}</p>
    </>}
    {order?.step === 'cancelled' && <><h1>This order was cancelled</h1><p>Order {order.id}. We have erased the book files.</p></>}
    {at >= 0 && <>
      <h1>{order.step === 'paid' ? `Thank you, ${order.first_name}` : STEPS[at][1]}</h1>
      <p><b>{order.title}</b>, {order.pages} pages, to {order.city}. Order {order.id}.</p>
      <p className="hint">This was a test. Nothing was charged and nothing will be printed.</p>
      <ol className="track">{STEPS.map(([k, name, says], i) => <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><b>{name}</b>{i === at && <span>{says}{k === 'sent' && order.tracking && ` ${order.courier}, tracking number ${order.tracking}.`}</span>}</li>)}</ol>
      <h2>Keep this link</h2><p>We do not send emails yet. This link is the only way back to your order, and anyone who has it can see this page.</p>
      <p><button className="plain" onClick={copy}>{copied ? 'Copied' : 'Copy the link'}</button></p>{problem && <p className="bad" role="alert">{problem}</p>}
    </>}
  </main><Foot /></>;
}
