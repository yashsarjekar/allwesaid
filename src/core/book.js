// Lays the chat out as book pages. Gives back one page at a time, so big chats stay light.
import { COVERS, FIRST_COVER } from './covers.js';

export const PAGE = { width: 419.53, height: 595.28, inner: 50, outer: 38, top: 58, bottom: 54 };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export const STYLE = {
  ink: hex('#2b2622'), soft: hex('#8c8177'), accent: hex('#a8452e'), line: hex('#d9cfc4'),
  coverInk: hex('#fdf4e6'),
  mine: hex('#f7e1d3'), theirs: hex('#eceee6'),
  names: ['#a8452e', '#3f6b5c', '#7a5195', '#b0741a', '#2f6690', '#8c3b60'].map(hex),
};
/** The colours of one cover. A name we do not know gets the first one. */
const paints = (color) => { const c = Object.hasOwn(COVERS, color ?? '') ? COVERS[color] : COVERS[FIRST_COVER]; return { cover: hex(c.ground), coverShape: hex(c.shape), coverSoft: hex(c.soft), coverInk: STYLE.coverInk }; };
const SIZE = 9.6, LEAD = 14.6, PADX = 9, PADY = 6.2, SKIP = 24;
const LABEL = { video: 'Video', audio: 'Voice message', sticker: 'Sticker', gif: 'GIF', document: 'Document', contact: 'Contact card', media: 'Photo or video not in the export', photo: 'Photo not in the export', deleted: 'This message was deleted' };
const dayKey = (m) => m.y * 10000 + m.m * 100 + m.d;
export const longDate = (m) => `${DAYS[new Date(Date.UTC(m.y, m.m - 1, m.d)).getUTCDay()]}, ${m.d} ${MONTHS[m.m - 1]} ${m.y}`;
const clock = (m) => `${m.h % 12 || 12}:${String(m.min).padStart(2, '0')} ${m.h < 12 ? 'am' : 'pm'}`;

/**
 * Each chat page also lists its `spots`: which message (by position) sits where, so a reader can point at one.
 * @param chat   from parseChat
 * @param type   the Type text engine
 * @param photo  async (fileName) => {id, w, h} or null when the file is missing
 * @param opts   me, title, dedication, onMessage; print: leave out the cover, which printers want as its own file;
 *               outOf: how many messages the whole chat has, when only some were chosen; color: a name from COVERS
 */
export async function* bookPages(chat, type, photo, opts = {}) {
  const S = STYLE, people = chat.people.map((p) => p.name);
  const me = opts.me ?? people[1] ?? people[0], group = people.length > 2;
  const first = chat.messages[0], last = chat.messages.at(-1);
  const title = opts.title ?? bookTitle(chat);
  const stats = { messages: 0, photos: 0, photosMissing: 0, pages: 0, days: new Set(), emoji: new Map() };

  if (!opts.print) { yield cover(type, title, first, last, opts.color); yield { items: [], kind: 'blank' }; }
  yield dedication(type, title, opts.dedication, chat.messages.length, first, last, opts.outOf);
  yield { items: [], kind: 'blank' };

  const bottom = PAGE.height - PAGE.bottom;
  let number = 0, items = [], spots = [], y = PAGE.top, left = 0, width = PAGE.width - PAGE.inner - PAGE.outer, empty = true, headed = null;
  const open = () => { number++; items = []; spots = []; y = PAGE.top; left = number % 2 ? PAGE.inner : PAGE.outer; empty = true; headed = null; };
  const close = () => {
    const odd = number % 2, size = 7.6;
    if (headed) line(type, items, `${MONTHS[headed.m - 1]} ${headed.y}`, odd ? left + width : left, PAGE.top - 24, size, S.soft, odd ? 'right' : 'left', '-italic');
    line(type, items, String(number), odd ? left + width : left, PAGE.height - 36, 8.2, S.soft, odd ? 'right' : 'left');
    return { items, kind: 'chat', number, spots };
  };
  open();

  let day = 0, before = null;
  for (let i = 0; i < chat.messages.length; i++) {
    const m = chat.messages[i], next = chat.messages[i + 1];
    const newDay = dayKey(m) !== day, skip = !!m.cut && !newDay, follows = !newDay && !skip && before?.from === m.from;
    const ends = !next || next.cut || next.from !== m.from || dayKey(next) !== dayKey(m);
    const block = await measure(m, { type, photo, width, stats, group, mine: m.from === me, follows, ends, showTime: ends || next.h !== m.h || next.min !== m.min, color: S.names[people.indexOf(m.from) % S.names.length] });

    const dayGap = newDay ? (empty ? 26 : 44) : 0, gap = empty || newDay ? 0 : skip ? SKIP : follows ? 3 : 9;
    const room = bottom - y - dayGap - gap, least = block.lines ? Math.min(block.h, block.head + PADY * 2 + LEAD * 2) : block.h;
    const full = bottom - PAGE.top - 26;
    if (!empty && block.h > room && (block.h <= full * 0.4 || least > room)) { yield close(); open(); }
    if (newDay) {
      if (!empty) y += 18;
      const label = longDate(m), w = textWidth(type, label, 8.4, '-italic'), mid = left + width / 2;
      line(type, items, label, mid, y + 9, 8.4, S.accent, 'center', '-italic');
      for (const x of [left, mid + w / 2 + 10]) items.push({ t: 'box', x, y: y + 6, w: width / 2 - w / 2 - 10, h: 0.5, c: S.line });
      y += 26; empty = false; day = dayKey(m);
    } else if (!empty) {
      // Three small dots show that some messages in between were left out.
      if (skip) for (const dx of [-8, 0, 8]) items.push({ t: 'box', x: left + width / 2 + dx - 1.1, y: y + SKIP / 2 - 1.1, w: 2.2, h: 2.2, r: 1.1, c: S.soft });
      y += gap;
    }
    headed ??= m;

    // Long messages continue on the next page at a line break, never in the middle of a line.
    let from = 0;
    while (block.lines && from < block.lines.length) {
      const head = from ? 0 : block.head, fits = Math.floor((bottom - y - head - PADY * 2) / LEAD + 1e-6);
      const left2 = block.lines.length - from;
      let take = Math.min(left2, fits);
      if (take < left2 && (take < 2 || (left2 - take < 2 && take > 2))) take = take < 2 ? 0 : take - 1;
      if (take <= 0) { yield close(); open(); headed = m; continue; }
      const top = y; y += block.draw(items, left, y, from, from + take); spots.push({ n: i, y: top, h: y - top }); from += take; empty = false;
      if (from < block.lines.length) { yield close(); open(); headed = m; }
    }
    if (!block.lines) { spots.push({ n: i, y, h: block.h }); y += block.draw(items, left, y); empty = false; }
    stats.messages++; opts.onMessage?.(); stats.days.add(day); before = m;
  }
  yield close();
  stats.pages = number;
  yield ending(type, stats, people, chat, number, opts.outOf);
  // A sheet of paper has two sides, so a printed book needs an even number of pages.
  if (opts.print) { stats.total = 2 + number + 1; if (stats.total % 2) { yield { items: [], kind: 'blank' }; stats.total++; } }
  return stats;
}

/** Roughly how much page height each message needs. Quick enough to update a page count while someone changes the dates. */
export function heights(chat, type) {
  const people = chat.people.map((p) => p.name), group = people.length > 2, me = people[1] ?? people[0], out = new Float32Array(chat.messages.length);
  const width = PAGE.width - PAGE.inner - PAGE.outer, odd = new Map(type.missing); let before = null;
  chat.messages.forEach((m, i) => {
    const newDay = !before || dayKey(before) !== dayKey(m), follows = !newDay && before.from === m.from;
    out[i] = tallness(m, type, width, group && !follows && m.from !== me) + (newDay ? 44 : follows ? 3 : 9); before = m;
  });
  type.missing = odd;
  return out;
}
function tallness(m, type, width, named) {
  const head = named ? 13 : 0, max = width * 0.76;
  if ((m.kind === 'photo' || m.kind === 'sticker') && m.file) return head + (m.kind === 'photo' ? 185 : 84) + (m.text ? type.lines(m.text, SIZE, 190).length * LEAD + 5 : 0);
  const text = m.kind === 'text' ? m.text || ' ' : LABEL[m.kind] + (m.text ? `: ${m.text}` : '');
  return head + PADY * 2 + LEAD * type.lines(text, m.kind === 'text' ? SIZE : 8.6, max - PADX * 2).length;
}

export const bookTitle = (chat) => chat.people.slice(0, chat.people.length > 2 ? 3 : 2).map((p) => short(p.name)).join(' & ');
const short = (name) => (/^[+\d\s()-]+$/.test(name) ? name : name.split(/\s+/)[0]);

async function measure(m, c) {
  const { type, stats, width, mine, follows, ends } = c, S = STYLE;
  const max = width * 0.76, name = c.group && !follows && !mine ? m.from : null;
  const at = (left, w) => (mine ? left + width - w : left);
  const stamp = (items, left, w, yEnd) => { if (c.showTime) line(type, items, clock(m), mine ? left + width - w - 6 : left + w + 6, yEnd - 3.4, 6.2, S.soft, mine ? 'right' : 'left'); };
  const label = (items, left, y) => { if (name) line(type, items, name, left + 2, y + 8, 7.6, c.color, 'left', '-bold'); };
  const head = name ? 13 : 0, tint = mine ? S.mine : S.theirs;
  for (const e of m.text.matchAll(/\p{Extended_Pictographic}/gu)) if (e[0] > '™') stats.emoji.set(e[0], (stats.emoji.get(e[0]) ?? 0) + 1);

  // Android writes one "media omitted" note for photos and videos alike, so we count those together.
  if (m.kind === 'media') stats.photosMissing++;
  let img = null, imgH = 0, imgW = 0;
  if (m.kind === 'photo' || m.kind === 'sticker') {
    img = m.file ? await c.photo(m.file) : null;
    if (m.kind === 'photo') img ? stats.photos++ : stats.photosMissing++;
    if (img) {
      const bw = m.kind === 'sticker' ? 84 : Math.min(max, 212), bh = m.kind === 'sticker' ? 84 : 248, k = Math.min(bw / img.w, bh / img.h);
      imgW = img.w * k; imgH = img.h * k;
    }
  }
  // One to three emoji on their own are shown large, as in the chat.
  const alone = !img && m.kind === 'text' && /^(?:\p{RI}{2}|\p{Extended_Pictographic}[\p{EMod}\ufe0f]*(?:\u200d\p{Extended_Pictographic}[\p{EMod}\ufe0f]*)*|\s){1,5}$/u.test(m.text);
  if (alone) {
    const size = 25, ls = type.lines(m.text, size, max), w = ls[0].w;
    return { h: head + 33, head, draw(items, left, y) { label(items, left, y); words(items, ls[0], at(left, w), y + head + 26, size, S.ink); stamp(items, left, w, y + head + 33); return head + 33; } };
  }
  if (img) {
    const cap = m.text ? type.lines(m.text, SIZE, Math.max(imgW, 120) - PADX) : [], w = imgW, capH = cap.length ? cap.length * LEAD + 5 : 0;
    const capW = Math.max(w, ...cap.map((l) => l.w));
    return { h: head + imgH + capH, head, draw(items, left, y) {
      label(items, left, y); const x = at(left, capW);
      items.push({ t: 'img', img, x: mine ? x + capW - w : x, y: y + head, w, h: imgH, r: m.kind === 'sticker' ? 0 : 7 });
      cap.forEach((l, i) => words(items, l, mine ? x + capW - l.w : x, y + head + imgH + 5 + i * LEAD + 9.6, SIZE, S.ink));
      stamp(items, left, capW, y + head + imgH + capH); return head + imgH + capH;
    } };
  }
  const quiet = m.kind !== 'text', size = quiet ? 8.6 : SIZE;
  const text = quiet ? LABEL[m.kind] + (m.text ? `: ${m.text}` : '') : m.text || ' ';
  const lines = type.lines(text, size, max - PADX * 2, quiet ? '-italic' : '');
  const w = Math.max(16, ...lines.map((l) => l.w)) + PADX * 2;
  return { lines, head, h: head + PADY * 2 + lines.length * LEAD, draw(items, left, y, from, to) {
    const h = PADY * 2 + (to - from) * LEAD, top = from ? 0 : head, x = at(left, w), R = 8.5, tail = ends && to === lines.length ? 2 : R;
    if (!from) label(items, left, y);
    items.push({ t: 'box', x, y: y + top, w, h, c: tint, r: [from ? 2 : R, from ? 2 : R, mine ? tail : R, mine ? R : tail] });
    for (let i = from; i < to; i++) words(items, lines[i], x + PADX, y + top + PADY + (i - from) * LEAD + 10.6, size, quiet ? S.soft : S.ink);
    if (to === lines.length) stamp(items, left, w, y + top + h);
    return top + h;
  } };
}

function words(items, l, x, y, size, c) { for (const { word, x: dx } of l.words) items.push({ t: 'word', word, x: x + dx, y, size, c }); }
function textWidth(type, s, size, style = '') { return type.lines(s, size, 1e6, style)[0].w; }
function line(type, items, s, x, y, size, c, align = 'left', style = '') {
  const l = type.lines(s, size, 1e6, style)[0];
  words(items, l, align === 'right' ? x - l.w : align === 'center' ? x - l.w / 2 : x, y, size, c);
}
function fit(type, s, most, max, style) { const w = textWidth(type, s, 1, style); return Math.min(most, max / w); }
const span = (a, b) => { const A = `${MONTHS[a.m - 1]} ${a.y}`, B = `${MONTHS[b.m - 1]} ${b.y}`; return A === B ? A : `${A} to ${B}`; };

function cover(type, title, a, b, color) {
  const S = paints(color);
  return { items: [{ t: 'box', x: 0, y: 0, w: PAGE.width, h: PAGE.height, c: S.cover }, ...front(type, title, a, b, S)], kind: 'cover' };
}

/** The front cover's artwork. `reach` is how far the first shape carries on to the left, around the spine. */
function front(type, title, a, b, S, reach = 60) {
  const H = PAGE.height, items = [];
  // Two large speech shapes: one speaking, one answering.
  items.push({ t: 'box', x: -reach, y: 74, w: 270 + reach, h: 190, c: S.coverShape, r: [46, 46, 46, 6] });
  items.push({ t: 'box', x: 168, y: 216, w: 420, h: 168, c: S.coverInk, r: [46, 0, 0, 46] });
  const names = title.split(' & ');
  if (names.length === 2) {
    const s0 = fit(type, names[0], 47, 205), s1 = fit(type, names[1], 47, 190);
    line(type, items, names[0], 40, 178, s0, S.coverInk);
    line(type, items, names[1], 200, 314, s1, S.cover);
    line(type, items, '&', 148, 246, 30, S.coverSoft, 'left', '-italic');
  } else {
    const ls = type.lines(title, 34, 200);
    ls.slice(0, 3).forEach((l, i) => words(items, l, 200, 290 + i * 38 - (ls.length - 1) * 16, Math.min(34, 34 * 200 / Math.max(200, l.w)), S.cover));
  }
  line(type, items, span(a, b), 40, H - 62, 11.5, S.coverInk, 'left', '-italic');
  return items;
}

const INCH = 72;
/** Cover sizes from pothi.com/print-book-cover-specification, checked on 14 December 2026. Inches, for an A5 book. */
const BINDING = {
  hard: { edge: 0.787, w: 6.106, h: 8.664, spine: (pages) => 0.157 + 0.001968 * pages },
  soft: { edge: 0.2, w: 5.83, h: 8.27, spine: (pages) => 0.001968 * pages },
};
export function coverSize(pages, binding = 'hard') {
  const b = BINDING[binding], spine = b.spine(pages) * INCH, edge = b.edge * INCH, w = b.w * INCH, h = b.h * INCH;
  return { width: 2 * edge + 2 * w + spine, height: 2 * edge + h, spine, edge, w, h };
}

/** One flat sheet: back cover, spine, front cover, and the edge that is folded in or cut off. */
export function wrapCover(chat, type, pages, { title = bookTitle(chat), binding = 'hard', outOf = 0, color } = {}) {
  const S = paints(color), c = coverSize(pages, binding), a = chat.messages[0], b = chat.messages.at(-1);
  const frontX = c.edge + c.w + c.spine + (c.w - PAGE.width) / 2, topY = c.edge + (c.h - PAGE.height) / 2;
  const items = [{ t: 'box', x: 0, y: 0, w: c.width, h: c.height, c: S.cover }];
  for (const it of front(type, title, a, b, S, (c.w - PAGE.width) / 2 + c.spine + 104)) items.push({ ...it, x: it.x + frontX, y: it.y + topY });
  // Below the shape that wraps around the spine, so the letters sit on one plain colour.
  if (c.spine >= 14) {
    const size = fit(type, title, Math.min(12, c.spine * 0.48), PAGE.height - 296 - 40), words = []; line(type, words, title, 0, 0, size, S.coverInk);
    items.push({ t: 'turn', x: c.edge + c.w + c.spine / 2 - size * 0.33, y: topY + 296, items: words });
  }
  const mid = c.edge + c.w / 2, low = topY + PAGE.height - 62, n = chat.messages.length;
  line(type, items, outOf > n ? `${n.toLocaleString('en-IN')} of our ${outOf.toLocaleString('en-IN')} messages` : `${n.toLocaleString('en-IN')} messages`, mid, low - 18, 10, S.coverInk, 'center');
  line(type, items, span(a, b), mid, low, 10, S.coverSoft, 'center', '-italic');
  return { items, kind: 'wrap', ...c };
}

function dedication(type, title, text, count, a, b, outOf) {
  const S = STYLE, items = [], mid = PAGE.width / 2 + 6;
  line(type, items, title, mid, 220, fit(type, title, 26, 300), S.ink, 'center');
  items.push({ t: 'box', x: mid - 14, y: 238, w: 28, h: 1, c: S.accent });
  type.lines(text ?? (outOf > count ? 'Some of our favourite moments.' : 'Every word, just as we said it.'), 11, 240, '-italic').forEach((l, i) => words(items, l, mid - l.w / 2, 268 + i * 17, 11, S.soft));
  line(type, items, outOf > count ? `${count.toLocaleString('en-IN')} of our ${outOf.toLocaleString('en-IN')} messages` : `${count.toLocaleString('en-IN')} messages`, mid, PAGE.height - 92, 8.6, S.soft, 'center');
  line(type, items, `${longDate(a)} to ${longDate(b)}`, mid, PAGE.height - 78, 8.6, S.soft, 'center');
  return { items, kind: 'title' };
}

function ending(type, stats, people, chat, number, outOf) {
  const S = STYLE, items = [], left = (number + 1) % 2 ? PAGE.inner : PAGE.outer, width = PAGE.width - PAGE.inner - PAGE.outer;
  const some = outOf > stats.messages;
  line(type, items, some ? 'In this book' : 'All of it, counted', left, 120, 22, S.ink);
  items.push({ t: 'box', x: left, y: 136, w: 28, h: 1, c: S.accent });
  let y = 184;
  const row = (big, small) => { line(type, items, big, left, y, 27, S.accent); line(type, items, small, left, y + 15, 9, S.soft, 'left', '-italic'); y += 62; };
  row(stats.messages.toLocaleString('en-IN'), 'messages');
  row(stats.days.size.toLocaleString('en-IN'), some ? 'days' : 'days we talked');
  if (stats.photos) row(stats.photos.toLocaleString('en-IN'), 'photos');
  const top = [...stats.emoji].sort((a, b) => b[1] - a[1]).slice(0, 5);
  if (top.length) { line(type, items, top.map((e) => e[0]).join(' '), left, y + 2, 25, S.ink); line(type, items, 'our most used emoji', left, y + 19, 9, S.soft, 'left', '-italic'); }
  return { items, kind: 'end', width };
}
