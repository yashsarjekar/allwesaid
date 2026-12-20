// Copies the fonts and turns every Twemoji drawing into PDF drawing commands, once, ahead of time.
import { readdirSync, readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import svgpath from 'svgpath';

const F = 'node_modules/@expo-google-fonts';
mkdirSync('public/fonts', { recursive: true });
for (const [from, to] of [
  [`${F}/source-serif-4/400Regular/SourceSerif4_400Regular.ttf`, 'latin'],
  [`${F}/source-serif-4/600SemiBold/SourceSerif4_600SemiBold.ttf`, 'latin-bold'],
  [`${F}/source-serif-4/400Regular_Italic/SourceSerif4_400Regular_Italic.ttf`, 'latin-italic'],
  [`${F}/noto-serif-devanagari/400Regular/NotoSerifDevanagari_400Regular.ttf`, 'deva'],
  [`${F}/noto-serif-devanagari/600SemiBold/NotoSerifDevanagari_600SemiBold.ttf`, 'deva-bold'],
  [`${F}/noto-sans/400Regular/NotoSans_400Regular.ttf`, 'other'],
  [`${F}/noto-sans-symbols-2/400Regular/NotoSansSymbols2_400Regular.ttf`, 'symbols'],
]) copyFileSync(from, `public/fonts/${to}.ttf`);

const n = (x) => String(Math.round(x * 100) / 100);
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
const NAMED = { black: '#000', white: '#fff', red: '#f00', green: '#008000', azure: '#f0ffff', navy: '#000080' };
function rgb(c) {
  c = NAMED[c] ?? c;
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c)) throw new Error('colour ' + c);
  const h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join('') : c.slice(1);
  return [0, 2, 4].map((i) => n(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ') + ' rg';
}
const oval = (x, y, a, b) => `M${x - a} ${y}A${a} ${b} 0 1 0 ${x + a} ${y}A${a} ${b} 0 1 0 ${x - a} ${y}Z`;
function shapeOf(tag, name) {
  if (name === 'path') return attr(tag, 'd');
  if (name === 'circle') { const r = +attr(tag, 'r'); return oval(+(attr(tag, 'cx') ?? 0), +(attr(tag, 'cy') ?? 0), r, r); }
  return oval(+(attr(tag, 'cx') ?? 0), +(attr(tag, 'cy') ?? 0), +attr(tag, 'rx'), +attr(tag, 'ry'));
}
function pathOps(d, transform) {
  let s = svgpath(d); if (transform) s = s.transform(transform);
  const out = []; let x = 0, y = 0, sx = 0, sy = 0;
  s.abs().unshort().unarc().iterate((seg) => {
    const [c, ...v] = seg;
    if (c === 'M') { [x, y] = v; [sx, sy] = v; out.push(`${n(x)} ${n(y)} m`); }
    else if (c === 'L') { [x, y] = v; out.push(`${n(x)} ${n(y)} l`); }
    else if (c === 'H') { x = v[0]; out.push(`${n(x)} ${n(y)} l`); }
    else if (c === 'V') { y = v[0]; out.push(`${n(x)} ${n(y)} l`); }
    else if (c === 'C') { out.push(v.map(n).join(' ') + ' c'); x = v[4]; y = v[5]; }
    else if (c === 'Q') {
      const [a, b, X, Y] = v;
      out.push([x + 2 / 3 * (a - x), y + 2 / 3 * (b - y), X + 2 / 3 * (a - X), Y + 2 / 3 * (b - Y), X, Y].map(n).join(' ') + ' c'); x = X; y = Y;
    } else if (c === 'Z') { out.push('h'); x = sx; y = sy; }
  });
  return out.join('\n');
}

const all = {}; let skipped = [];
for (const file of readdirSync('node_modules/@twemoji/svg').filter((f) => f.endsWith('.svg'))) {
  const svg = readFileSync(`node_modules/@twemoji/svg/${file}`, 'utf8');
  try {
    const clips = {}, stack = [{ fill: '#000', transform: '', opacity: 1 }], out = [];
    let inDefs = 0, clipId = null, lastFill = '';
    for (const [tag, close, name, , self] of svg.matchAll(/<(\/?)([a-zA-Z]+)((?:\s[^>]*?)?)(\/?)>/g)) {
      if (close) { if (name === 'defs') inDefs--; else if (name === 'clipPath') clipId = null; else if (name === 'g') { const g = stack.pop(); if (g.clip) { out.push('Q'); lastFill = ''; } } continue; }
      if (name === 'defs') { if (!self) inDefs++; continue; }
      if (name === 'clipPath') { clipId = attr(tag, 'id'); continue; }
      const up = stack.at(-1), clip = /url\(#([^)]+)\)/.exec(attr(tag, 'clip-path') ?? '')?.[1];
      if (name === 'svg') continue;
      const own = { fill: attr(tag, 'fill') ?? up.fill, transform: [up.transform, attr(tag, 'transform')].filter(Boolean).join(' '), opacity: up.opacity * +(attr(tag, 'opacity') ?? attr(tag, 'fill-opacity') ?? 1) };
      if (name === 'g') { if (self) continue; if (clip) { out.push('q', clips[clip], 'W n'); own.clip = true; } stack.push(own); continue; }
      const d = pathOps(shapeOf(tag, name), own.transform);
      if (clipId) { clips[clipId] = d; continue; }
      if (inDefs || own.fill === 'none') continue;
      const c = rgb(own.fill); if (c !== lastFill) { out.push(c); lastFill = c; }
      const evenodd = attr(tag, 'fill-rule') === 'evenodd';
      const paint = d + (evenodd ? '\nf*' : '\nf');
      out.push(own.opacity < 1 ? `q /O${Math.round(own.opacity * 100)} gs\n${paint}\nQ` : paint);
    }
    all[file.slice(0, -4)] = out.join('\n');
  } catch (e) { skipped.push(`${file}: ${e.message}`); }
}
writeFileSync('public/emoji.json', JSON.stringify(all));
console.log(Object.keys(all).length, 'emoji', (JSON.stringify(all).length / 1e6).toFixed(1), 'MB. Skipped:', skipped.length, skipped);
