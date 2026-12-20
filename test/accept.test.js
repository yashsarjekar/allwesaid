// The server must accept what the page really makes, so this sends real files through the server's own check.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { expect, it } from 'vitest';
import { parseChat } from '../src/core/parse.js';
import { Type } from '../src/core/type.js';
import { Pdf } from '../src/core/pdf.js';
import { PAGE, bookPages, wrapCover } from '../src/core/book.js';

it.skipIf(!existsSync('.venv/bin/python'))('the server reads the size and page count of real files', async () => {
  const type = new Type(Object.fromEntries(readdirSync('public/fonts').map((f) => [f.slice(0, -4), new Uint8Array(readFileSync(`public/fonts/${f}`)).slice()])), JSON.parse(readFileSync('public/emoji.json', 'utf8')));
  const chat = parseChat(Array.from({ length: 300 }, (_, i) => `02/03/2024, 10:${String(i % 60).padStart(2, '0')} - ${'AB'[i % 2]}: नमस्ते ${i}`).join('\n'), { order: 'dmy' });
  const dir = mkdtempSync(`${tmpdir()}/book-`), save = (name, pdf) => writeFileSync(`${dir}/${name}`, Buffer.concat(pdf.finish(type)));
  const pdf = new Pdf({ ...PAGE, title: 'A & B', print: true }), it = bookPages(chat, type, async () => null, { print: true }); let r;
  while (!(r = await it.next()).done) pdf.page(r.value.items, type);
  save('inside.pdf', pdf);
  for (const pages of [80, 98, 118, 120]) { const c = wrapCover(chat, type, pages), sheet = new Pdf({ width: c.width, height: c.height, title: 'x', print: true }); sheet.page(c.items, type); save(`cover-${pages}.pdf`, sheet); }
  const out = JSON.parse(execFileSync('.venv/bin/python', ['-c', 'import json,sys;from pathlib import Path;from server.store import look_at_pdf;print(json.dumps({p.name:look_at_pdf(p) for p in Path(sys.argv[1]).iterdir()}))', dir]));
  expect(out['inside.pdf']).toEqual({ width: 419.53, height: 595.28, pages: r.value.total });
  for (const pages of [80, 98, 118, 120]) { expect(out[`cover-${pages}.pdf`]?.pages).toBe(1); expect(out[`cover-${pages}.pdf`].height).toBeCloseTo(737.136, 2); }
});
