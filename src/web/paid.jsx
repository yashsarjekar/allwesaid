import { useEffect, useState } from 'react';
import { Foot, Top } from './pages.jsx';

/** Where the buyer lands after paying in a separate tab, or after a bank's page took over the tab with the chat. It tells the tab with the chat, if there is one. */
export function Paid() {
  const [state, setState] = useState('checking');
  useEffect(() => {
    const q = new URLSearchParams(location.search), ref = q.get('ref') ?? '';
    const known = /^[A-Z0-9]{8}$/.test(ref);
    // Dodo adds the buyer's email to this address. Take it out, so it does not stay in the browser's history.
    history.replaceState(null, '', known ? `/paid?ref=${ref}` : '/paid');
    if (q.has('stopped') || ['failed', 'cancelled'].includes(q.get('status'))) return setState('stopped');
    if (!known) return setState('unknown');
    let on = true, tries = 0;
    const check = async () => {
      const r = await fetch(`/api/pdf/status/${ref}`).then((x) => x.json()).catch(() => null);
      if (!on) return;
      if (r?.paid) {
        setState('paid');
        try { const bc = new BroadcastChannel('allwesaid-pay'); bc.postMessage({ ref }); bc.close(); } catch { /* the other tab asks the server by itself */ }
      } else if (++tries < 40) setTimeout(check, 3000);
      else setState('slow');
    };
    check();
    return () => { on = false; };
  }, []);
  return <><Top small /><main className="read" aria-live="polite">
    {state === 'checking' && <><h1>Checking your payment…</h1><p>This takes a few seconds.</p></>}
    {state === 'paid' && <><h1>Paid. Thank you!</h1>
      <p><b>Open the same chat file again</b> and it opens as paid, with nothing more to pay. Then make your PDF.</p>
      <p><a className="go" href="/make">Open my chat file</a></p>
      <p>Is your book still open in another tab? Go back to it: that tab has already noticed the payment.</p></>}
    {state === 'stopped' && <><h1>The payment did not go through</h1><p>It was stopped or refused, so your book is not unlocked. Go back to the tab with your book, or <a href="/make">open your chat file again</a>, to try once more.</p></>}
    {state === 'slow' && <><h1>We have not heard about the payment yet</h1><p>If money left your account, it will show up in a few minutes. Then open the same chat file again and it opens as paid. If it does not unlock within an hour, <a href="/contact">contact us</a> with the email on your receipt.</p></>}
    {state === 'unknown' && <><h1>We could not find this payment</h1><p>Please go back to the tab with your book. If you paid and it did not unlock, <a href="/contact">contact us</a>.</p></>}
  </main><Foot /></>;
}
