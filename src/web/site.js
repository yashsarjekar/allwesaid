import offer from '../../offer.json';
export const OFFER = offer;
export const NAME = offer.name;
export const ASKS = offer.pdf.phone === 'required' ? 'email and phone number' : 'email'; // what the payment window asks for
export const rupees = (x) => `₹${x.toLocaleString('en-IN')}`;
export const num = (x) => x.toLocaleString('en-IN');
export const pdfPrice = (india) => (india ? rupees(OFFER.pdf.inr) : `$${OFFER.pdf.usd}`);
/** A guess from the phone's time zone. The buyer can change it, and the payment page asks for the country anyway. */
export const inIndia = () => { try { return ['Asia/Kolkata', 'Asia/Calcutta'].includes(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return true; } };

/** True once real payments are on. The server writes it into the page, so one setting switches everything. */
export const isLive = () => typeof document !== 'undefined' && document.documentElement.dataset.pay === 'live';

const SHORT = { yt: 'youtube', ig: 'instagram', x: 'x', tw: 'x', li: 'linkedin', rd: 'reddit', wa: 'whatsapp', ph: 'producthunt', hn: 'hackernews', fb: 'facebook' };
const SITES = [[/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'], [/(^|\.)instagram\.com$/, 'instagram'], [/^(t\.co|x\.com|twitter\.com)$/, 'x'], [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'], [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'], [/(^|\.)producthunt\.com$/, 'producthunt'], [/^news\.ycombinator\.com$/, 'hackernews'], [/(^|\.)facebook\.com$/, 'facebook'], [/^(www\.)?google\.[a-z.]+$/, 'google'], [/(^|\.)bing\.com$/, 'bing']];
/** Which place a visit came from: our own ?from=yt link first, then the name of the site before ours. Only one of these few words is ever sent. */
export function cameFrom(search, referrer, ours) {
  const asked = new URLSearchParams(search).get('from')?.toLowerCase();
  if (asked) return SHORT[asked] ?? (Object.values(SHORT).includes(asked) ? asked : 'other');
  let host; try { host = new URL(referrer).hostname; } catch { return ''; }
  if (host === ours) return '';
  return SITES.find(([is]) => is.test(host))?.[1] ?? 'other';
}
function source() {
  try {
    let from = sessionStorage.getItem('from');
    if (from === null || new URLSearchParams(location.search).has('from')) { from = cameFrom(location.search, document.referrer, location.hostname); sessionStorage.setItem('from', from); }
    return from;
  } catch { return ''; }
}

/** Counts a step once for each visit. Sends only the name of the step, and which kind of place the visit came from. */
export function count(what) {
  try { if (sessionStorage.getItem(`seen-${what}`)) return; sessionStorage.setItem(`seen-${what}`, '1'); } catch { /* private mode */ }
  fetch('/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ what, source: source() }), keepalive: true }).catch(() => {});
}
