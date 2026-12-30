// Builds the website: scripts and styles, then every page written out as plain HTML, then compressed copies of large files.
import { readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';

await build({ logLevel: 'warn' });
await build({ logLevel: 'warn', publicDir: false, build: { ssr: 'src/web/prerender.jsx', outDir: 'dist/.render', rolldownOptions: { input: 'src/web/prerender.jsx' } } });
const { pages, html } = await import(pathToFileURL('dist/.render/prerender.js'));
const offer = JSON.parse(readFileSync('offer.json', 'utf8')), site = offer.site.replace(/\/$/, ''), listed = [];
const attr = (x) => x.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const text = (x) => x.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
for (const name of Object.keys(pages)) {
  const file = `dist/${name}.html`; let page = readFileSync(file, 'utf8');
  if (!page.includes('<!--page-->')) throw new Error(`${file} has no place for its content`);
  page = page.replace('<!--page-->', () => html(name));
  // Pages that search engines may list get their address, a share preview and a place in the sitemap.
  if (!page.includes('content="noindex"')) {
    const path = name === 'index' ? '/' : `/${name}`, url = site + path;
    const title = text(page.match(/<title>([^<]*)<\/title>/)[1]), description = text(page.match(/<meta name="description" content="([^"]*)">/)[1]);
    const head = [`<link rel="canonical" href="${attr(url)}">`, '<meta property="og:type" content="website">', `<meta property="og:site_name" content="${attr(offer.name)}">`,
      `<meta property="og:title" content="${attr(title)}">`, `<meta property="og:description" content="${attr(description)}">`, `<meta property="og:url" content="${attr(url)}">`,
      `<meta property="og:image" content="${attr(site)}/pictures/share.jpg">`, '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      '<meta property="og:image:alt" content="A WhatsApp chat turned into a book">', `<meta property="og:locale" content="${page.includes('<html lang="hi') ? 'hi_IN' : 'en_IN'}">`, '<meta name="twitter:card" content="summary_large_image">'];
    page = page.replace('</head>', `${head.join('\n')}\n</head>`);
    listed.push(url);
  }
  writeFileSync(file, page);
}
writeFileSync('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${listed.map((u) => `  <url><loc>${attr(u)}</loc></url>`).join('\n')}\n</urlset>\n`);
rmSync('dist/.render', { recursive: true });
let before = 0, after = 0;
for (const f of readdirSync('dist', { recursive: true })) {
  if (!/\.(js|css|json|ttf|wasm)$/.test(f) || statSync(`dist/${f}`).size < 1500) continue;
  const raw = readFileSync(`dist/${f}`), small = gzipSync(raw, { level: 9 }); writeFileSync(`dist/${f}.gz`, small); before += raw.length; after += small.length;
}
console.log(`Site built. Large files: ${(before / 1e6).toFixed(1)} MB, sent as ${(after / 1e6).toFixed(1)} MB.`);
