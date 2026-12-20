// Reads the text file inside a WhatsApp chat export.
// Works for Android ("12/06/2024, 9:41 pm - Name: text") and iPhone ("[12/06/24, 9:41:05 PM] Name: text").

const MARKS = /[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;
const DATE = String.raw`(\d{1,4})[./-](\d{1,2})[./-](\d{1,4})`;
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?(?:\s*([ap])\.?\s?m\.?)?`;
const ANDROID = new RegExp(String.raw`^${DATE},?\s+${TIME}\s+[-–]\s+(.*)$`, 'is');
const IPHONE = new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s+(.*)$`, 'is');

const FILE = /([^\s<>:"/\\|?*][^<>:"/\\|?*\n]*?\.(jpe?g|png|webp|gif|heic|mp4|mov|3gp|opus|m4a|mp3|aac|ogg|wav|pdf|docx?|xlsx?|pptx?|vcf|zip|txt))/i;
const ANDROID_FILE = new RegExp(String.raw`^${FILE.source}\s+\([^)\n]+\)(?:\n([\s\S]*))?$`, 'i');
const IPHONE_FILE = /^(?:([\s\S]*?)\s*)?<[^<>:]+:\s*([^<>\n]+\.[a-z0-9]{2,5})>\s*$/i;
const OMITTED = /^(?:<?\s*media omitted\s*>?|(image|photo|video|audio|sticker|gif|document|contact card)\s+omitted|.+•.+document omitted)$/i;
const EDITED = /\s*<this message was edited>\s*$/i;
const DELETED = /^(this message was deleted|you deleted this message|this message was deleted by admin .+)\.?$/i;
const NOTICE = /(messages and calls are end-to-end encrypted|security code .*changed|created (this )?group|changed the (subject|group|name)|changed this group|changed their phone number|turned (on|off) disappearing|^.{0,60}(added|removed) .{1,60}$|^.{0,60} (left|joined using this group's invite link)$|pinned a message|is a contact\.?$)/i;

const KIND = {
  jpg: 'photo', jpeg: 'photo', png: 'photo', heic: 'photo', webp: 'sticker', gif: 'gif',
  mp4: 'video', mov: 'video', '3gp': 'video',
  opus: 'audio', m4a: 'audio', mp3: 'audio', aac: 'audio', ogg: 'audio', wav: 'audio',
  vcf: 'contact',
};
const OMIT_KIND = { image: 'photo', photo: 'photo', video: 'video', audio: 'audio', sticker: 'sticker', gif: 'gif', document: 'document', 'contact card': 'contact' };
export const kindOf = (name) => KIND[name.split('.').pop().toLowerCase()] ?? 'document';

export class ChatError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

/** Decides whether 3/4/24 means 3 April or 4 March, using the whole file. */
export function dateOrder(raw, fallback = 'dmy') {
  if (raw.some((r) => r[0] > 31)) return { order: 'ymd', sure: true };
  const dayFirst = raw.some((r) => r[0] > 12), monthFirst = raw.some((r) => r[1] > 12);
  if (dayFirst && !monthFirst) return { order: 'dmy', sure: true };
  if (monthFirst && !dayFirst) return { order: 'mdy', sure: true };
  // Chats run forward in time, so the order with fewer backward jumps is the right one.
  const jumps = (order) => {
    let last = -Infinity, back = 0;
    for (const r of raw) { const [y, m, d] = ymd(r, order); const n = y * 372 + m * 31 + d; if (n < last) back++; last = n; }
    return back;
  };
  const a = jumps('dmy'), b = jumps('mdy');
  if (a !== b) return { order: a < b ? 'dmy' : 'mdy', sure: true };
  return { order: fallback, sure: new Set(raw.map(String)).size === 1 && raw[0]?.[0] === raw[0]?.[1] };
}

function ymd([a, b, c], order) {
  const full = (y) => (y < 100 ? 2000 + y : y);
  if (order === 'ymd') return [full(a), b, c];
  return order === 'dmy' ? [full(c), b, a] : [full(c), a, b];
}

export function parseChat(text, { order: forced } = {}) {
  const rows = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const clean = line.replace(MARKS, '').replace(/[\u202f\u00a0]/g, ' ');
    const hit = ANDROID.exec(clean) ?? IPHONE.exec(clean);
    if (hit) rows.push({ date: [+hit[1], +hit[2], +hit[3]], h: +hit[4], min: +hit[5], s: +(hit[6] ?? 0), ap: hit[7]?.toLowerCase(), body: hit[8] });
    else if (rows.length) rows.at(-1).body += '\n' + line.replace(MARKS, '');
  }
  if (!rows.length) throw new ChatError('no-messages', 'This file does not look like a WhatsApp chat.');

  const found = dateOrder(rows.map((r) => r.date));
  const order = forced ?? found.order;
  const messages = [], notices = [], counts = new Map();
  for (const r of rows) {
    const [y, m, d] = ymd(r.date, order);
    let h = r.h;
    if (r.ap === 'p' && h < 12) h += 12;
    if (r.ap === 'a' && h === 12) h = 0;
    const at = { y, m, d, h, min: r.min };
    const split = /^([^\n]{1,80}?): ?([\s\S]*)$/.exec(r.body);
    // iPhone writes notices as if the group or contact had sent them.
    if (!split || (NOTICE.test(split[2]) && /end-to-end encrypted/i.test(split[2])) || /^(you|.{1,60}) (changed|created) (the |this )?(subject|group)/i.test(split[1])) {
      notices.push({ ...at, text: r.body.trim() });
      continue;
    }
    const msg = { ...at, from: split[1].trim(), ...readBody(split[2]) };
    counts.set(msg.from, (counts.get(msg.from) ?? 0) + 1);
    messages.push(msg);
  }
  if (!messages.length) throw new ChatError('no-messages', 'This chat has no messages in it.');
  return {
    messages, notices, total: rows.length,
    people: [...counts].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    dateOrder: order, dateSure: forced ? true : found.sure,
  };
}

function readBody(body) {
  let text = body.trim();
  const edited = EDITED.test(text);
  if (edited) text = text.replace(EDITED, '');
  if (DELETED.test(text)) return { text: '', kind: 'deleted' };
  const omitted = OMITTED.exec(text);
  if (omitted) return { text: '', kind: omitted[1] ? OMIT_KIND[omitted[1].toLowerCase()] : /document/i.test(text) ? 'document' : 'media', file: null };
  let m = ANDROID_FILE.exec(text);
  if (m) return { text: (m[3] ?? '').trim(), kind: kindOf(m[1]), file: m[1] };
  m = IPHONE_FILE.exec(text);
  if (m) return { text: (m[1] ?? '').trim(), kind: kindOf(m[2]), file: m[2].trim() };
  return edited ? { text, kind: 'text', edited } : { text, kind: 'text' };
}
