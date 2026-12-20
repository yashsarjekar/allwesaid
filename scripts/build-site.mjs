// Builds the website: scripts and styles, then every page written out as plain HTML, then compressed copies of large files.
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

await build({ logLevel: 'warn' });
await build({ logLevel: 'warn', publicDir: false, build: { ssr: 'src/web/prerender.jsx', outDir: 'dist/.render', rolldownOptions: { input: 'src/web/prerender.jsx' } } });
const { pages, html } = await import(pathToFileURL('dist/.render/prerender.js'));
for (const name of Object.keys(pages)) {
  const file = `dist/${name}.html`, page = readFileSync(file, 'utf8');
  if (!page.includes('<!--page-->')) throw new Error(`${file} has no place for its content`);
  writeFileSync(file, page.replace('<!--page-->', () => html(name)));
}
rmSync('dist/.render', { recursive: true });
let before = 0, after = 0;
for (const f of readdirSync('dist', { recursive: true })) {
  if (!/\.(js|css|json|ttf|wasm)$/.test(f) || statSync(`dist/${f}`).size < 1500) continue;
  const raw = readFileSync(`dist/${f}`), small = gzipSync(raw, { level: 9 }); writeFileSync(`dist/${f}.gz`, small); before += raw.length; after += small.length;
}
console.log(`Site built. Large files: ${(before / 1e6).toFixed(1)} MB, sent as ${(after / 1e6).toFixed(1)} MB.`);
