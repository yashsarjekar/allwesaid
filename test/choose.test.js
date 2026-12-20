import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { parseChat } from '../src/core/parse.js';
import { Type } from '../src/core/type.js';
import { Pdf } from '../src/core/pdf.js';
import { inkDrawing, toInk } from '../src/core/ink.js';
import { PAGE, bookPages, coverSize, heights, wrapCover } from '../src/core/book.js';
import { between, bestMoments, countPages, only, roughPages } from '../src/core/choose.js';

let type;
beforeAll(() => {
  const fonts = Object.fromEntries(readdirSync('public/fonts').map((f) => [f.slice(0, -4), new Uint8Array(readFileSync('public/fonts/' + f)).slice()]));
  type = new Type(fonts, JSON.parse(readFileSync('public/emoji.json', 'utf8')));
});
const two = (x) => String(x).padStart(2, '0');
/** A year of everyday messages: 12 a day on 10 days of every month. `planted` puts a text at one position. */
function year(planted = {}) {
  const small = ['ok', 'on my way', 'did you eat', 'haan bas abhi', '5 min', 'reached', 'call me later', 'kuch nahi', 'where are you', 'coming', 'done', 'see you'], out = [];
  for (let m = 1; m <= 12; m++) for (let d = 1; d <= 10; d++) for (let i = 0; i < 12; i++) out.push(`${two(d * 2)}/${two(m)}/2024, ${two(9 + i)}:${two(i * 3)} - ${'AB'[i % 2]}: ${planted[out.length] ?? small[(i * 5 + d) % 12] + ' ' + (out.length % 37)}`);
  return parseChat(out.join('\n'), { order: 'dmy' });
}
const photoSize = async () => ({ id: 1, w: 1200, h: 900 });
const texts = (chat, picked) => picked.map((i) => chat.messages[i].text);

describe('choosing dates', () => {
  it('includes both the first and the last day', () => {
    const chat = year(), got = between(chat, '2024-02-02', '2024-02-04').map((i) => chat.messages[i]);
    expect(got).toHaveLength(24); expect(new Set(got.map((m) => m.d))).toEqual(new Set([2, 4])); expect(got.every((m) => m.m === 2)).toBe(true);
  });
  it('keeps everything when no dates are given', () => expect(between(year())).toHaveLength(1440));
  it('explains an empty range and swapped dates', () => {
    expect(() => between(year(), '2020-01-01', '2020-02-01')).toThrow(/no messages/);
    expect(() => between(year(), '2024-05-01', '2024-02-01')).toThrow(/after the last/);
  });
  it('guesses the page count closely', async () => {
    const chat = year(), tall = heights(chat, type);
    for (const [a, b] of [[], ['2024-03-01', '2024-06-30'], ['2024-01-01', '2024-01-31']]) {
      const idx = between(chat, a, b), real = await countPages(only(chat, idx), type, photoSize);
      expect(Math.abs(roughPages(tall, idx) - real)).toBeLessThanOrEqual(Math.max(1, real * 0.06));
    }
  });
});

describe('best moments', () => {
  const planted = { 400: 'I love you. I knew it that rainy evening when you gave me half of your umbrella and walked home soaked.', 700: 'आज तुम्हारा जन्मदिन है! जन्मदिन मुबारक हो ❤️', 1000: 'IMG-1.jpg (file attached)', 1200: 'तुझी खूप आठवण येते. लवकर घरी ये.',
    500: 'My OTP is 482913, do not tell anyone, I love you', 900: 'Account number 4411 2288 9933 1020 thank you', 1300: 'https://example.com/a/very/long/link/that/nobody/wants/printed' };
  it('keeps the moments that matter, with the messages around them', async () => {
    const chat = year(planted), { picked } = await bestMoments(chat, between(chat), type, photoSize, { pages: 30 });
    for (const i of [400, 700, 1000, 1200]) expect(picked, String(i)).toContain(i);
    expect(picked.includes(399) || picked.includes(401)).toBe(true);
    expect([...picked].sort((a, b) => a - b)).toEqual(picked);
  });
  it('leaves out codes and account numbers', async () => {
    const chat = year(planted), { picked } = await bestMoments(chat, between(chat), type, photoSize, { pages: 30 }), all = texts(chat, picked).join(' ');
    expect(all).not.toContain('482913'); expect(all).not.toContain('4411');
  });
  it('fills the book without going over the limit, and gives every month a place', async () => {
    for (const pages of [20, 37, 60]) {
      const chat = year(planted), r = await bestMoments(chat, between(chat), type, photoSize, { pages });
      expect(await countPages(only(chat, r.picked), type, photoSize)).toBe(r.pages);
      expect(r.pages).toBeLessThanOrEqual(pages); expect(r.pages).toBeGreaterThanOrEqual(pages - 3);
      expect(new Set(r.picked.map((i) => chat.messages[i].m)).size).toBe(12);
    }
  });
  it('stays inside the chosen dates', async () => {
    const chat = year(planted), { picked } = await bestMoments(chat, between(chat, '2024-03-01', '2024-05-31'), type, photoSize, { pages: 15 });
    expect(picked.every((i) => chat.messages[i].m >= 3 && chat.messages[i].m <= 5)).toBe(true);
  });
  it('copes with a very short chat', async () => {
    const chat = parseChat('01/02/2024, 10:00 - A: hi'); expect((await bestMoments(chat, [0], type, photoSize, { pages: 117 })).picked).toEqual([0]);
  });
  it('keeps a chat whole when it fits, except for codes', async () => {
    const chat = year({ 5: 'My OTP is 482913' }), idx = between(chat, '2024-01-01', '2024-01-31'), { picked } = await bestMoments(chat, idx, type, photoSize, { pages: 117 });
    expect(picked).toEqual(idx.filter((i) => i !== 5));
  });
  it('marks the gaps it leaves', () => {
    const c = only(year(), [0, 1, 5, 6, 9]); expect(c.messages.map((m) => !!m.cut)).toEqual([false, false, true, false, true]); expect(year().messages[5].cut).toBeUndefined();
  });
  it('shows a gap inside one day as three dots, and needs none when the date changes', async () => {
    const dots = async (picked) => { let n = 0; for await (const p of bookPages(only(year(), picked), type, async () => null)) n += p.items.filter((i) => i.t === 'box' && i.w === 2.2).length; return n; };
    expect(await dots([0, 1, 5, 6])).toBe(3); expect(await dots([0, 1, 12, 13])).toBe(0); expect(await dots([0, 1, 2])).toBe(0);
  });
});

describe('files for the printer', () => {
  async function print(chat, opts = {}) {
    const pdf = new Pdf({ ...PAGE, title: 'T', print: true }), pages = [], it = bookPages(chat, type, async () => null, { print: true, ...opts }); let r;
    while (!(r = await it.next()).done) { pages.push(r.value); pdf.page(r.value.items, type); }
    return { pages, total: r.value.total, pdf };
  }
  it('has no cover inside, an even number of pages, and page 1 on the right', async () => {
    for (const n of [3, 40, 90, 130]) {
      const { pages, total } = await print(only(year(), Array.from({ length: n }, (_, i) => i)));
      expect(pages.some((p) => p.kind === 'cover')).toBe(false); expect(total).toBe(pages.length); expect(total % 2).toBe(0);
      expect(pages.findIndex((p) => p.number === 1) % 2).toBe(0);
    }
  });
  it('matches the printer\'s cover sizes', () => {
    const inches = (p, b) => { const c = coverSize(p, b); return [c.width / 72, c.height / 72]; };
    expect(inches(120, 'hard')[0]).toBeCloseTo(0.787 + 6.106 + 0.157 + 0.001968 * 120 + 6.106 + 0.787, 4); expect(inches(120, 'hard')[1]).toBeCloseTo(10.238, 4);
    expect(inches(100, 'soft')[0]).toBeCloseTo(0.2 + 5.83 + 0.1968 + 5.83 + 0.2, 4); expect(inches(100, 'soft')[1]).toBeCloseTo(8.67, 4);
  });
  it('keeps cover words away from the folds, even with long names', () => {
    for (const names of [['Aarav Deshmukh', 'Meera Kulkarni'], ['Venkatanarasimharajuvaripeta Rao', 'Wolfeschlegelsteinhausen B'], ['+91 98765 43210', 'मीनाक्षी']]) for (const binding of ['hard', 'soft']) {
      const chat = parseChat(`01/02/2024, 10:00 - ${names[0]}: hi\n01/02/2024, 10:01 - ${names[1]}: hi`, { order: 'dmy' }), c = wrapCover(chat, type, 120, { binding });
      const frontAt = c.edge + c.w + c.spine;
      for (const i of c.items.filter((x) => x.t === 'word')) {
        const right = i.x + (i.word.w - i.word.space) * i.size, onFront = i.x > frontAt;
        expect(i.x).toBeGreaterThan(onFront ? frontAt + 18 : c.edge + 18); expect(right).toBeLessThan(onFront ? c.width - c.edge - 18 : c.edge + c.w - 18);
      }
      const spine = c.items.find((x) => x.t === 'turn').items, size = spine[0].size, long = Math.max(...spine.map((i) => i.x + i.word.w * i.size));
      expect(size).toBeLessThan(c.spine * 0.7); expect(296 + long).toBeLessThan(PAGE.height - 18);
    }
  });
  it('uses only printing inks and nothing see-through', async () => {
    const { pdf } = await print(parseChat('01/02/2024, 10:00 - A: \u{1F3AF} \u{1F9CA} hi\n01/02/2024, 10:01 - B: नमस्ते ❤️')), file = Buffer.concat(pdf.finish(type)).toString('latin1');
    expect(file).not.toMatch(/DeviceRGB|\/ca /);
    for (const ops of Object.values(type.emoji)) expect(inkDrawing(ops)).not.toMatch(/ rg$| gs$/m);
  });
  it('prints dark text in black ink alone', () => {
    expect(toInk([0x2b, 0x26, 0x22].map((x) => x / 255)).slice(0, 3)).toEqual([0, 0, 0]);
    expect(toInk([0, 0, 0])).toEqual([0, 0, 0, 1]); expect(toInk([1, 1, 1])[3]).toBeCloseTo(0);
    for (const c of [[1, 0, 0], [0.1, 0.5, 0.9], [0.4, 0.27, 0]]) for (const v of toInk(c)) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); }
  });
});
