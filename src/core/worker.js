// Does all the work away from the page, so the phone stays responsive. Nothing here is sent anywhere.
import { openExport } from './zip.js';
import { parseChat, ChatError } from './parse.js';
import { Type } from './type.js';
import { Pdf } from './pdf.js';
import { Painter } from './paint.js';
import { PAGE, bookPages, bookTitle, heights, wrapCover } from './book.js';
import { between, bestMoments, dayText, only, roughPages } from './choose.js';
import { jpegInfo } from './jpeg.js';
import { chatFingerprint } from './sha256.js';

const FONTS = ['latin', 'latin-bold', 'latin-italic', 'deva', 'deva-bold', 'other', 'symbols'];
let ready;
async function engine() {
  const get = async (u) => { const r = await fetch(u).catch(() => null); if (!r?.ok) throw new ChatError('offline', 'We could not load everything we need. Check your internet connection and try again.'); return r; };
  const [emoji, ...fonts] = await Promise.all([get('/emoji.json').then((r) => r.json()), ...FONTS.map((f) => get(`/fonts/${f}.ttf`).then((r) => r.arrayBuffer()))]);
  return new Type(Object.fromEntries(FONTS.map((f, i) => [f, new Uint8Array(fonts[i])])), emoji);
}
/** A failed download must not be remembered, or trying again would fail for ever. */
const load = () => (ready ??= engine().catch((e) => { ready = null; throw e; }));

// 212 points wide at 300 dots per inch is about 900 pixels, so larger photos are made smaller first.
async function shrink(data) {
  // A photo that is already small and upright goes in untouched. That is faster and loses no quality.
  const info = jpegInfo(data);
  if (info?.plain && data.length < 180_000) return { data, ...info };
  let pic;
  try { pic = await createImageBitmap(new Blob([data])); } catch { return null; }
  const k = Math.min(1, 1000 / Math.max(pic.width, pic.height)), w = Math.round(pic.width * k), h = Math.round(pic.height * k);
  const canvas = new OffscreenCanvas(w, h), c = canvas.getContext('2d', { alpha: false });
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.imageSmoothingQuality = 'high'; c.drawImage(pic, 0, 0, w, h); pic.close();
  // Safari writes much larger files than Chrome at the same setting, so lower the quality until the photo is a sensible size.
  let blob;
  for (const quality of [0.85, 0.72, 0.6]) { blob = await canvas.convertToBlob({ type: 'image/jpeg', quality }); if (blob.size < 190_000) break; }
  canvas.width = canvas.height = 0;
  if (info?.plain && blob.size >= data.length) return { data, ...info };
  return { data: new Uint8Array(await blob.arrayBuffer()), w, h, gray: false };
}

const OTHER_PAGES = 3; // two pages at the front and one at the end hold no messages
let open = null; // the chat being worked on: {src, chat, tall, made, picked, me, color, book}

/** Photos made ready once, then reused, because best moments lays the book out more than once. */
async function preparePhoto(name) {
  if (open.made.has(name)) return open.made.get(name);
  const raw = await open.src.read(name), jpg = raw ? await shrink(raw) : null;
  if (open.made.size < 400) open.made.set(name, jpg);
  return jpg;
}

async function read(file, say) {
  const type = await load(), src = await openExport(file), chat = parseChat(src.text);
  open = { src, chat, tall: heights(chat, type), made: new Map() };
  const m = chat.messages;
  say({ step: 'read', chat: { total: m.length, people: chat.people.map((p) => p.name), first: dayText(m[0]), last: dayText(m.at(-1)), dateOrder: chat.dateOrder, dateSure: chat.dateSure } });
}

/** How big the book would be. Answers at once, so it can run every time a date changes. */
function guess({ from, to }, say) {
  const idx = between(open.chat, from, to), pages = roughPages(open.tall, idx) + OTHER_PAGES;
  say({ step: 'guess', messages: idx.length, pages: pages + (pages % 2) });
}

/** Decides which messages go in, then lays the book out. */
async function choose({ from, to, best = 0, me }, say) {
  const type = await load(); let picked = between(open.chat, from, to);
  if (best) { say({ step: 'choosing' }); ({ picked } = await bestMoments(open.chat, picked, type, preparePhoto, { pages: best - OTHER_PAGES, tall: open.tall, outOf: open.chat.messages.length, me })); }
  Object.assign(open, { picked, me });
  return layOut({ without: [] }, say);
}

/** Lays out every page for reading. `without` lists messages the buyer took out. */
async function layOut({ without }, say) {
  const type = await load(), gone = new Set(without), kept = open.picked.filter((i) => !gone.has(i)), outOf = open.chat.messages.length;
  if (!kept.length) throw new ChatError('empty-range', 'Every message was taken out. Put one back to see your book.');
  type.missing.clear();
  const chat = only(open.chat, kept), pages = [], size = async (name) => { const j = await preparePhoto(name); return j && { w: j.w, h: j.h, name }; };
  const it = bookPages(chat, type, size, { print: true, outOf, me: open.me, onMessage: tick(say, kept.length) }); let r;
  while (!(r = await it.next()).done) { pages.push(r.value); await say.breathe(); }
  const wrap = wrapCover(chat, type, r.value.total, { outOf, color: open.color });
  open.book = { chat, kept, pages, wrap, total: r.value.total };
  const spots = pages.map((p) => (p.spots ?? []).map((s) => ({ id: kept[s.n], y: s.y / PAGE.height, h: s.h / PAGE.height, from: chat.messages[s.n].from, text: snippet(chat.messages[s.n]) })));
  say({ step: 'book', book: { pages: r.value.total, messages: kept.length, outOf, photos: r.value.photos, photosMissing: r.value.photosMissing, title: bookTitle(chat), spots, kinds: pages.map((p) => p.kind), cannotPrint: [...type.missing.keys()].slice(0, 30) } });
}
/** Changes the cover's colour. Only the cover is drawn again, so it is quick for a long book too. */
async function recolor({ color }, say) {
  const type = await load(), b = open.book;
  open.color = color; b.wrap = wrapCover(b.chat, type, b.total, { outOf: open.chat.messages.length, color });
  say({ step: 'recolor' });
}
const snippet = (m) => (m.text ? m.text.slice(0, 160) : m.kind === 'photo' ? 'Photo' : m.kind);

let painter = null, pictures = new Map();
async function picture(img) {
  if (pictures.has(img.name)) { const p = pictures.get(img.name); pictures.delete(img.name); pictures.set(img.name, p); return p; }
  const jpg = await preparePhoto(img.name), pic = jpg && await createImageBitmap(new Blob([jpg.data], { type: 'image/jpeg' })).catch(() => null);
  pictures.set(img.name, pic);
  // Open photos take a lot of memory, so only the last few are kept.
  if (pictures.size > 12) { const [old, p] = pictures.entries().next().value; p?.close(); pictures.delete(old); }
  return pic;
}
/** One page as a picture. Page -1 is the front cover. */
async function paint({ page, width, mark = '' }, say) {
  if (!open?.book) return say({ step: 'page', page, image: null });
  const type = await load(), { pages, wrap } = open.book, cover = page < 0;
  painter ??= new Painter(type, picture);
  const w = cover ? wrap.w : PAGE.width, h = cover ? wrap.h : PAGE.height, k = width / w, canvas = new OffscreenCanvas(width, Math.round(h * k)), c = canvas.getContext('2d', { alpha: false });
  c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.scale(k, k);
  if (cover) c.translate(-(wrap.edge + wrap.w + wrap.spine), -wrap.edge);
  await painter.page(c, cover ? wrap.items : pages[page]?.items ?? []);
  if (mark) watermark(c, cover ? { x: wrap.edge + wrap.w + wrap.spine, y: wrap.edge, w: wrap.w, h: wrap.h } : { x: 0, y: 0, w, h }, mark);
  const image = canvas.transferToImageBitmap();
  say({ step: 'page', page, image }, [image]);
}

/** Light writing across a preview page, so the free preview is not the finished book. The PDF never has it. */
function watermark(c, box, text) {
  c.save(); c.translate(box.x + box.w / 2, box.y + box.h / 2); c.rotate(-Math.PI / 6);
  c.font = '700 21px sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(74, 44, 99, 0.16)';
  for (let y = -box.h * 0.75; y <= box.h * 0.75; y += 92) c.fillText(text, (y / 92) % 2 ? 60 : -60, y);
  c.restore();
}

/** The fingerprint that ties a payment to this chat. Only the fingerprint is ever sent. */
function fingerprint(_, say) { say({ step: 'fingerprint', fingerprint: chatFingerprint(open.src.text) }); }

/** Writes the book that was laid out. With `print` this makes the printer's two files, without it one file for reading. */
async function make({ print = '' }, say) {
  const type = await load(), { chat, kept } = open.book, outOf = open.chat.messages.length, title = bookTitle(chat);
  const pdf = new Pdf({ ...PAGE, title, print: !!print }), done = [];
  const photo = async (name) => { const jpg = await preparePhoto(name); return jpg ? pdf.jpeg(jpg) : null; };
  const it = bookPages(chat, type, photo, { print: !!print, outOf, me: open.me, color: open.color, onMessage: tick(say, kept.length) }); let r;
  while (!(r = await it.next()).done) {
    pdf.page(r.value.items, type);
    // Finished pages go into a Blob, which browsers can keep out of memory.
    if (pdf.parts.length > 400) { done.push(new Blob(pdf.parts)); pdf.parts = []; }
    await say.breathe();
  }
  const files = { inside: new Blob([...done, ...pdf.finish(type)], { type: 'application/pdf' }) };
  if (print) {
    const c = wrapCover(chat, type, r.value.total, { binding: print, outOf, title, color: open.color }), sheet = new Pdf({ width: c.width, height: c.height, title: `${title}, cover`, print: true });
    sheet.page(c.items, type); files.cover = new Blob(sheet.finish(type), { type: 'application/pdf' });
  }
  say({ step: 'done', files, pages: r.value.total });
}

const tick = (say, total) => { let n = 0; say.n = () => ({ step: 'making', n, total }); return () => n++; };

// Jobs run one at a time, in the order they were asked for. Pages being drawn go first, so reading stays smooth.
const jobs = { file: read, guess, choose, layOut, recolor, paint, make, fingerprint }, waiting = []; let busy = false;
async function next() {
  if (busy) return; busy = true;
  while (waiting.length) {
    const i = waiting.findIndex((d) => d.paint), data = waiting.splice(Math.max(i, 0), 1)[0], kind = Object.keys(jobs).find((k) => data[k]);
    const say = (m, move) => self.postMessage({ ...m, id: data.id }, move); let last = performance.now();
    say.breathe = async () => { if (performance.now() - last > 120) { last = performance.now(); if (say.n) say(say.n()); await new Promise((f) => setTimeout(f)); } };
    try { await jobs[kind](data[kind], say); } catch (e) { say({ step: 'error', during: kind, code: e.code ?? 'unknown', message: e.code ? e.message : `Something went wrong: ${e.message}` }); }
  }
  busy = false;
}
self.onmessage = ({ data }) => { waiting.push(data); next(); };
// The text engine loads before this line runs, and a message sent earlier would be lost. So we ask for the file now.
self.postMessage({ step: 'ready' });
