import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parseChat } from '../src/core/parse.js';
import { Type } from '../src/core/type.js';
import { Pdf } from '../src/core/pdf.js';
import { PAGE, bookPages, wrapCover } from '../src/core/book.js';
import { COVERS } from '../src/core/covers.js';

let type;
beforeAll(() => {
  const fonts = Object.fromEntries(readdirSync('public/fonts').map((f) => [f.slice(0, -4), new Uint8Array(readFileSync('public/fonts/' + f)).slice()]));
  type = new Type(fonts, JSON.parse(readFileSync('public/emoji.json', 'utf8')));
});
const chatOf = (texts, who = (i) => 'AB'[i % 2]) => parseChat(texts.map((t, i) => `${String(1 + Math.floor(i / 40) % 28).padStart(2, '0')}/${String(1 + Math.floor(i / 1120)).padStart(2, '0')}/2024, 10:${String(i % 40).padStart(2, '0')} - ${who(i)}: ${t}`).join('\n'), { order: 'dmy' });
async function make(chat, photo = async () => null) { const pages = [], it = bookPages(chat, type, photo); let r; while (!(r = await it.next()).done) pages.push(r.value); return { pages, stats: r.value }; }
const textOf = (p) => p.items.filter((i) => i.t === 'word').flatMap((i) => i.word.items.map((x) => x.text)).join('');
const squash = (s) => s.replace(/\s/g, '');

describe('letters', () => {
  it('joins Hindi conjuncts instead of showing loose halves', () => {
    const one = (s) => type.word(s).items[0].g.length / 4;
    expect(one('क्ष')).toBe(1); expect(one('ज्ञ')).toBe(1); expect(one('त्र')).toBe(1);
    const dotted = type.fonts.deva.font.nominalGlyph(0x25cc);
    for (const w of 'विद्यार्थी राष्ट्रीय दुसऱ्या म्हणाली कर्त्तव्य ज़िंदगी'.split(' ')) expect(type.word(w).items[0].g.filter((_, i) => i % 4 === 0)).not.toContain(dotted);
  });
  it('puts the short i sign before its letter', () => {
    const g = type.word('कि').items[0].g, ka = type.fonts.deva.font.nominalGlyph('क'.codePointAt(0));
    expect(g[4]).toBe(ka);
  });
  it('treats joined emoji as one picture', () => {
    for (const e of ['👨\u200d👩\u200d👧', '🇮🇳', '👍🏽', '❤\ufe0f', '❤\ufe0f\u200d🔥', '1\ufe0f⃣', '👩🏽\u200d💻']) { const w = type.word(e); expect(w.items).toHaveLength(1); expect(w.items[0].emoji, e).toBeTruthy(); }
  });
  it('reports what it cannot print', () => { type.missing.clear(); type.cache.clear(); type.word('வணக்கம்'); expect(type.missing.size).toBeGreaterThan(0); });
  it('never makes a line wider than asked, even for long links', () => {
    for (const l of type.lines('x https://a.com/' + 'abc'.repeat(90) + ' नमस्ते दुनिया '.repeat(20), 10, 150)) expect(l.w).toBeLessThanOrEqual(150.01);
  });
});

describe('the book', () => {
  it('contains every message, whole and in order', async () => {
    const texts = Array.from({ length: 900 }, (_, i) => `#${i} ` + ['ok', 'मैं घर पहुँच गई', 'a fairly long message that will need to wrap over more than one line in the book', '😂❤\ufe0f'][i % 4]);
    const chat = chatOf(texts), { pages, stats } = await make(chat);
    expect(stats.messages).toBe(900);
    const all = squash(pages.map(textOf).join('')); let at = 0;
    for (const t of texts) { const p = all.indexOf(squash(t), at); expect(p, t).toBeGreaterThanOrEqual(0); at = p; }
  });
  it('splits a message longer than a page without losing a word', async () => {
    const words = Array.from({ length: 1500 }, (_, i) => `w${i}`), { pages } = await make(chatOf(['hi', words.join(' '), 'bye']));
    const body = pages.filter((p) => p.kind === 'chat');
    expect(body.length).toBeGreaterThan(2);
    const all = body.map((p) => p.items.filter((i) => i.t === 'word').flatMap((i) => i.word.items.map((x) => x.text)).join(' ')).join(' ');
    for (const w of words) expect(all).toContain(w);
  });
  it('keeps everything inside the page and has no empty chat pages', async () => {
    const photo = async () => ({ id: 1, w: 900, h: 1600 });
    const texts = Array.from({ length: 300 }, (_, i) => (i % 9 === 4 ? 'IMG-1.jpg (file attached)' : 'hello there '.repeat(1 + (i * 7) % 40)));
    const { pages } = await make(chatOf(texts), photo);
    for (const p of pages.filter((x) => x.kind === 'chat')) {
      expect(p.items.some((i) => i.t !== 'word')).toBe(true);
      for (const i of p.items) {
        const bottom = i.t === 'word' ? i.y : i.y + i.h, right = i.t === 'word' ? i.x + (i.word.w - i.word.space) * i.size : i.x + i.w;
        expect(i.x).toBeGreaterThan(30); expect(right).toBeLessThan(PAGE.width - 30); expect(i.y).toBeGreaterThan(20); expect(bottom).toBeLessThan(PAGE.height - 20);
        if (i.t !== 'word') expect(bottom).toBeLessThanOrEqual(PAGE.height - PAGE.bottom + 0.01);
      }
    }
  });
  it('counts photos that are missing from the export', async () => {
    const { stats } = await make(chatOf(['IMG-1.jpg (file attached)', 'hi', '<Media omitted>']));
    expect(stats).toMatchObject({ photos: 0, photosMissing: 2 });
  });
  it('works for groups and for a chat with one person', async () => {
    expect((await make(chatOf(['a', 'b', 'c', 'd'], (i) => ['Ana Roy', '+91 98765 43210', 'Dev', 'Zoya'][i]))).stats.messages).toBe(4);
    expect((await make(chatOf(['a', 'b'], () => 'Me'))).stats.messages).toBe(2);
  });
  it('writes a PDF whose index points at real objects', async () => {
    const chat = chatOf(['नमस्ते 😄', 'hello']), pdf = new Pdf({ ...PAGE, title: 'Test' });
    for await (const p of bookPages(chat, type, async () => null)) pdf.page(p.items, type);
    const s = Buffer.concat(pdf.finish(type)).toString('latin1'), x = +/startxref\n(\d+)/.exec(s)[1];
    const rows = s.slice(x).split('\n').slice(3).filter((l) => / 00000 n/.test(l));
    expect(rows.length).toBeGreaterThan(10);
    rows.forEach((l, i) => expect(s.slice(+l.slice(0, 10), +l.slice(0, 10) + 12)).toContain(`${i + 1} 0 obj`));
  });
});

describe('cover colours', () => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const light = (h) => { const [r, g, b] = hex(h).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const front = async (color) => (await bookPages(chatOf(['Hello', 'Hi']), type, async () => null, { color }).next()).value;
  it('paints the PDF cover and the previewed cover in the chosen colour', async () => {
    for (const [name, c] of Object.entries(COVERS)) {
      expect((await front(name)).items[0].c).toEqual(hex(c.ground));
      expect(wrapCover(chatOf(['Hello', 'Hi']), type, 20, { color: name }).items[0].c).toEqual(hex(c.ground));
    }
  });
  it('uses the first colour when the name is missing or unknown', async () => {
    for (const name of [undefined, 'nope', 'constructor']) expect((await front(name)).items[0].c).toEqual(hex(COVERS.clay.ground));
  });
  it('keeps the letters readable', () => {
    for (const c of Object.values(COVERS)) { expect(contrast(c.ground, '#fdf4e6')).toBeGreaterThan(4.5); expect(contrast(c.shape, '#fdf4e6')).toBeGreaterThan(3); expect(contrast(c.soft, c.shape)).toBeGreaterThan(3); }
  });
});
