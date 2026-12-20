import offer from '../../offer.json';
export const OFFER = offer;
export const NAME = offer.name;
export const rupees = (x) => `₹${x.toLocaleString('en-IN')}`;
export const num = (x) => x.toLocaleString('en-IN');
export const pdfPrice = (india) => (india ? rupees(OFFER.pdf.inr) : `$${OFFER.pdf.usd}`);
/** A guess from the phone's time zone. The buyer can change it, and the payment page asks for the country anyway. */
export const inIndia = () => { try { return ['Asia/Kolkata', 'Asia/Calcutta'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return true; } };

/** Counts a step once for each visit. Sends only the name of the step. */
export function count(what) {
  try { if (sessionStorage.getItem(`seen-${what}`)) return; sessionStorage.setItem(`seen-${what}`, '1'); } catch { /* private mode */ }
  fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what }), keepalive: true }).catch(() => {});
}
