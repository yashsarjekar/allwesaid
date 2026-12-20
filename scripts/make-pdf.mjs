// Makes a book from an export on this computer.
//   node scripts/make-pdf.mjs chat.zip out.pdf [--from 2024-01-01] [--to 2024-06-30] [--best 120] [--print hard|soft]
// --best chooses the best moments that fit that many pages. --print also writes out-cover.pdf and leaves the cover out of out.pdf.
import { parseArgs } from 'node:util';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { openExport } from '../src/core/zip.js';
import { parseChat } from '../src/core/parse.js';
import { Type } from '../src/core/type.js';
import { Pdf } from '../src/core/pdf.js';
import { PAGE, bookPages, bookTitle, wrapCover } from '../src/core/book.js';
import { between, bestMoments, only } from '../src/core/choose.js';
import { jpegInfo } from '../src/core/jpeg.js';

const { values: o, positionals: [input, output] } = parseArgs({ allowPositionals: true, options: { from: { type: 'string' }, to: { type: 'string' }, best: { type: 'string' }, print: { type: 'string' } } });
const t0 = performance.now(), src = await openExport(new Blob([readFileSync(input)])), whole = parseChat(src.text);
const fonts = Object.fromEntries(readdirSync('public/fonts').map((f) => [f.slice(0, -4), new Uint8Array(readFileSync('public/fonts/' + f)).slice()]));
const type = new Type(fonts, JSON.parse(readFileSync('public/emoji.json', 'utf8')));
const size = async (name) => { const d = await src.read(name); return d && jpegInfo(d); };

let picked = between(whole, o.from, o.to); const outOf = whole.messages.length;
// Two pages at the front and one at the end hold no messages.
if (o.best) ({ picked } = await bestMoments(whole, picked, type, size, { pages: +o.best - 3, outOf }));
type.missing.clear();
const chat = only(whole, picked), pdf = new Pdf({ ...PAGE, title: bookTitle(chat), print: !!o.print });
const photo = async (name) => { const data = await src.read(name), i = data && jpegInfo(data); return i ? pdf.jpeg({ data, ...i }) : null; };
const it = bookPages(chat, type, photo, { print: !!o.print, outOf }); let r;
while (!(r = await it.next()).done) pdf.page(r.value.items, type);
writeFileSync(output, Buffer.concat(pdf.finish(type)));
if (o.print) {
  const c = wrapCover(chat, type, r.value.total, { binding: o.print, outOf }), sheet = new Pdf({ width: c.width, height: c.height, title: `${bookTitle(chat)}, cover`, print: true });
  sheet.page(c.items, type); writeFileSync(output.replace(/\.pdf$/, '-cover.pdf'), Buffer.concat(sheet.finish(type)));
}
const s = r.value;
console.log({ found: outOf, inBook: s.messages, notices: whole.notices.length, pages: s.total ?? s.pages, photos: s.photos, photosMissing: s.photosMissing, dateOrder: whole.dateOrder, dateSure: whole.dateSure, cannotPrint: [...type.missing].slice(0, 20), MB: +(pdf.size / 1e6).toFixed(2), seconds: +((performance.now() - t0) / 1000).toFixed(2), peakMB: Math.round(process.resourceUsage().maxRSS / 1024) });
