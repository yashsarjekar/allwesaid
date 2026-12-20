// Chooses what goes in the book: a date range, then every message or only the best moments.
import { ChatError } from './parse.js';
import { bookPages, heights } from './book.js';

const key = (m) => m.y * 10000 + m.m * 100 + m.d;
const asKey = (s) => +s.replaceAll('-', '');
const minutes = (m) => Date.UTC(m.y, m.m - 1, m.d, m.h, m.min) / 60000;
export const dayText = (m) => `${m.y}-${String(m.m).padStart(2, '0')}-${String(m.d).padStart(2, '0')}`;

/** Positions of the messages from one day to another, both included. Days are written 2024-06-30. Either can be left out. */
export function between(chat, from, to) {
  const a = from ? asKey(from) : 0, b = to ? asKey(to) : Infinity, out = [];
  if (a > b) throw new ChatError('dates-swapped', 'The first date is after the last date.');
  chat.messages.forEach((m, i) => { const k = key(m); if (k >= a && k <= b) out.push(i); });
  if (!out.length) throw new ChatError('empty-range', 'There are no messages between these dates.');
  return out;
}

/** The same chat with only some of its messages. A message after a gap is marked, so the page can show the gap. */
export function only(chat, picked) {
  return { ...chat, messages: picked.map((i, n) => (n && picked[n - 1] !== i - 1 ? { ...chat.messages[i], cut: true } : chat.messages[i])) };
}

// Words that often mark a moment worth keeping, in English, Hindi, Marathi and Hindi typed in English letters.
const LOVE = /\b(i love you|love you|luv u|miss (you|u)|missing you|proud of you|thank you|thanks for|sorry|forever|pyaar|pyar|yaad|shukriya|maaf)\b|प्यार|प्रेम|याद|आठवण|शुक्रिया|धन्यवाद|माफ़|माफ/iu;
const BIG = /\b(happy (birthday|anniversary|new year|diwali|holi|eid)|birthday|anniversary|congrat\w*|engaged|married|marry me|wedding|got the job|selected|passed|pregnant|it'?s a (boy|girl)|first (time|day|date)|pehl[ia] (baar|din)|shaadi|mubarak|badhai)\b|जन्मदिन|वाढदिवस|सालगिरह|शादी|लग्न|बधाई|अभिनंदन|मुबारक|पहली बार|पहिल्यांदा/iu;
const HEART = /[❤♥💕💖💗💘💞😍🥰😘🥹🥺]/u, LAUGH = /[😂🤣]|\b(ha){2,}/iu;
const PRIVATE = /\d[\d\s-]{4,}\d|\b(otp|password|pin code|account (no|number)|ifsc|cvv)\b/iu, LINK = /https?:\/\/|www\./i;

/** How much a message is worth keeping. `times` is how often the same words appear in the chat. */
export function worth(m, times = 1) {
  if (m.kind === 'photo') return m.file ? 6 + (m.text ? 1.5 : 0) : -1;
  if (m.kind !== 'text') return m.kind === 'sticker' && m.file ? 0.5 : -1.5;
  if (PRIVATE.test(m.text)) return -8;
  const words = m.text.split(/\s+/).filter(Boolean).length;
  let s = Math.min(words, 60) / 11;
  if (LOVE.test(m.text)) s += 3;
  if (BIG.test(m.text)) s += 4;
  if (HEART.test(m.text)) s += 0.8;
  if (LAUGH.test(m.text)) s += 0.6;
  if (LINK.test(m.text)) s -= 4;
  return times > 3 && s > 0 ? s * (3 / times) ** 0.5 : s;
}

/** Cuts the chat into short stretches of conversation, so a kept moment still has the messages around it. */
function stretches(chat, idx, tall) {
  const count = new Map(), same = (m) => m.text.toLowerCase().trim();
  for (const i of idx) { const t = same(chat.messages[i]); if (t) count.set(t, (count.get(t) ?? 0) + 1); }
  const out = []; let s = null, before = 0;
  for (const i of idx) {
    const m = chat.messages[i], at = minutes(m), quiet = at - before;
    if (!s || i !== s.at.at(-1) + 1 || quiet > 120 || s.at.length >= 16 || (s.at.length >= 9 && quiet > 4)) out.push(s = { at: [], h: 24, sum: 0, month: m.y * 12 + m.m, risk: false });
    const v = worth(m, count.get(same(m)));
    s.at.push(i); s.h += tall[i]; s.sum += v; if (v <= -8) s.risk = true; before = at;
  }
  for (const x of out) x.value = x.risk ? -1 : x.sum / Math.sqrt(x.h);
  return out;
}

/** Picks the best stretches that fit in `room` points of page height, with every month getting a fair share. */
function best(parts, room) {
  const keep = new Set(), months = new Map(); let used = 0;
  const add = (s) => { if (!keep.has(s)) { keep.add(s); used += s.h; } };
  const ends = [parts[0], parts.at(-1)].filter((s) => !s.risk); ends.forEach((s) => { if (used + s.h <= room || !used) add(s); });
  for (const s of parts) { if (!months.has(s.month)) months.set(s.month, []); months.get(s.month).push(s); }
  const size = (l) => Math.sqrt(l.reduce((a, s) => a + s.h, 0)), all = [...months.values()].reduce((a, l) => a + size(l), 0);
  const ranked = (l) => l.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
  for (const l of months.values()) {
    let share = room * 0.8 * size(l) / all;
    for (const s of ranked(l)) if (!keep.has(s) && s.h <= share && used + s.h <= room) { add(s); share -= s.h; }
  }
  for (const s of ranked(parts)) if (!keep.has(s) && used + s.h <= room) add(s);
  return [...keep].flatMap((s) => s.at).sort((a, b) => a - b);
}

const BODY = 483.28; // height for messages on one page
export const roughPages = (tall, idx) => Math.max(1, Math.ceil(idx.reduce((a, i) => a + tall[i], 0) / BODY * 1.06));

/**
 * Best moments that really fit the page limit. The book is laid out as a trial, because a guess could cost the buyer a page.
 * @param size  async (fileName) => {w, h} or null
 */
export async function bestMoments(chat, idx, type, size, { pages, tall = heights(chat, type), ...opts }) {
  // A chat that fits whole stays whole, apart from codes and account numbers.
  if (roughPages(tall, idx) <= pages + 2) {
    const safe = idx.filter((i) => !PRIVATE.test(chat.messages[i].text)), n = safe.length ? await countPages(only(chat, safe), type, size, opts) : Infinity;
    if (n <= pages) return { picked: safe, pages: n };
  }
  const parts = stretches(chat, idx, tall); let room = pages * BODY * 0.95, done = null;
  for (let turn = 0; turn < 7; turn++) {
    const picked = best(parts, room), n = await countPages(only(chat, picked), type, size, opts);
    if (n <= pages && (!done || picked.length > done.picked.length)) done = { picked, pages: n };
    if ((n <= pages && n >= pages - 2) || (n <= pages && picked.length === idx.length)) break;
    room *= n > pages ? Math.min(0.985, pages / n) : Math.max(1.01, Math.min(1.25, (pages - 0.5) / n));
  }
  if (!done) throw new ChatError('no-fit', 'We could not fit these messages into the book. Try a shorter date range.');
  return done;
}

export async function countPages(chat, type, size, opts = {}) {
  const it = bookPages(chat, type, size, { ...opts, print: true }); let r;
  while (!(r = await it.next()).done);
  return r.value.pages;
}
