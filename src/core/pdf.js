// A small PDF writer. Pages are finished and packed one at a time to keep memory low on phones.
import { zlibSync } from 'fflate';
import { inkDrawing, toInk } from './ink.js';

const enc = new TextEncoder();
const n = (x) => String(Math.round(x * 1000) / 1000);
const hex4 = (x) => x.toString(16).padStart(4, '0');
const utf16 = (s) => { let o = ''; for (let i = 0; i < s.length; i++) o += hex4(s.charCodeAt(i)); return o; };
const KEEP = ['cvt ', 'fpgm', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'prep'];

export class Pdf {
  /** Set `print` to write printing inks instead of screen colours. Photos keep their own colours either way. */
  constructor({ width, height, title, print = false }) {
    Object.assign(this, { width, height, title, print, parts: [], size: 0, at: [], pages: [], fonts: new Map(), emoji: new Map() });
    this.raw('%PDF-1.7\n%âãÏÓ\n');
    this.root = this.id(); this.tree = this.id(); this.res = this.id(); this.info = this.id();
  }
  id() { this.at.push(0); return this.at.length; }
  raw(x) { const b = typeof x === 'string' ? enc.encode(x) : x; this.parts.push(b); this.size += b.length; }
  obj(id, body) { this.at[id - 1] = this.size; this.raw(`${id} 0 obj\n${body}\nendobj\n`); return id; }
  stream(id, dict, data, packed = false) {
    const body = packed ? data : zlibSync(typeof data === 'string' ? enc.encode(data) : data, { level: 6 });
    this.at[id - 1] = this.size;
    this.raw(`${id} 0 obj\n<<${dict}${packed ? '' : '/Filter/FlateDecode'}/Length ${body.length}>>\nstream\n`);
    this.raw(body); this.raw('\nendstream\nendobj\n');
    return id;
  }
  jpeg({ data, w, h, gray }) {
    return { id: this.stream(this.id(), `/Type/XObject/Subtype/Image/Width ${w}/Height ${h}/ColorSpace/Device${gray ? 'Gray' : 'RGB'}/BitsPerComponent 8/Filter/DCTDecode`, data, true), w, h };
  }
  fontRef(f) { if (!this.fonts.has(f.name)) this.fonts.set(f.name, { f, id: this.id(), used: new Set() }); return this.fonts.get(f.name); }
  emojiRef(key, ops) {
    let id = this.emoji.get(key);
    if (!id) { this.emoji.set(key, id = this.id()); this.stream(id, `/Type/XObject/Subtype/Form/BBox[0 0 36 36]/Matrix[.0277778 0 0 -.0277778 0 1]/Resources ${this.res} 0 R`, this.print ? inkDrawing(ops) : ops); }
    return id;
  }

  /** Draws one page from the layout's list of things to draw. y runs down from the top, as on screen. */
  page(items, type) {
    const out = [], pics = new Map(), H = this.height; let fill = '';
    const color = (c) => { const s = this.print ? toInk(c).map(n).join(' ') + ' k' : c.map(n).join(' ') + ' rg'; if (s !== fill) { out.push(s); fill = s; } };
    const draw = (list) => { for (const it of list) {
      // Text that runs down the spine: the list inside is drawn turned a quarter to the right.
      if (it.t === 'turn') { const was = fill; out.push(`q 0 -1 1 0 ${n(it.x - H)} ${n(H - it.y)} cm`); draw(it.items); out.push('Q'); fill = was; }
      else if (it.t === 'box') { color(it.c); out.push(round(it.x, H - it.y - it.h, it.w, it.h, it.r ?? 0) + ' f'); }
      else if (it.t === 'img') {
        pics.set(it.img.id, 1);
        out.push('q', round(it.x, H - it.y - it.h, it.w, it.h, it.r ?? 0) + ' W n', `${n(it.w)} 0 0 ${n(it.h)} ${n(it.x)} ${n(H - it.y - it.h)} cm /I${it.img.id} Do Q`);
      } else if (it.t === 'word') {
        for (const r of it.word.items) {
          const x = it.x + r.x * it.size, y = H - it.y;
          if (r.emoji) {
            const id = this.emojiRef(r.emoji, type.emoji[r.emoji]), s = it.size * 1.12;
            out.push(`/Span<</ActualText<feff${utf16(r.text)}>>>BDC q ${n(s)} 0 0 ${n(s)} ${n(x + it.size * 0.05)} ${n(y - it.size * 0.2)} cm /E${id} Do Q EMC`);
          } else if (r.box) { color([0.6, 0.6, 0.6]); out.push(`${n(x + 0.5)} ${n(y)} ${n(r.w * it.size - 1)} ${n(it.size * 0.62)} re f`); }
          else { color(it.c); out.push(this.glyphs(r, x, y, it.size, type)); }
        }
      }
    } };
    draw(items);
    const content = this.stream(this.id(), '', out.join('\n'));
    const x = [...pics.keys()].map((i) => `/I${i} ${i} 0 R`).join('');
    this.pages.push(this.obj(this.id(), `<</Type/Page/Parent ${this.tree} 0 R/Contents ${content} 0 R/Resources<<${this.shared()}/XObject<<${x}${[...this.pageEmoji(out)].map((i) => `/E${i} ${i} 0 R`).join('')}>>>>>>`));
  }
  *pageEmoji(out) { const seen = new Set(); for (const s of out) { const m = /\/E(\d+) Do/.exec(s); if (m && !seen.has(m[1])) { seen.add(m[1]); yield m[1]; } } }
  shared() {
    // The font and opacity lists are shared by every page and written at the end.
    this.fontsId ??= this.id(); this.gsId ??= this.id();
    return `/Font ${this.fontsId} 0 R/ExtGState ${this.gsId} 0 R`;
  }

  glyphs(r, x, y, size, type) {
    const ref = this.fontRef(r.font), out = [`BT /${fontKey(r.font.name)} ${n(size)} Tf 1 0 0 1 ${n(x)} ${n(y)} Tm`];
    let tj = '', run = '', pen = 0, want = 0, rise = 0;
    const flush = () => { if (run) { tj += `<${run}>`; run = ''; } };
    const show = () => { flush(); if (tj) out.push(`[${tj}]TJ`); tj = ''; };
    for (let i = 0; i < r.g.length; i += 4) {
      const [g, dx, dy, adv] = [r.g[i], r.g[i + 1], r.g[i + 2], r.g[i + 3]];
      ref.used.add(g);
      if (Math.abs(dy - rise) > 1e-4) { show(); out.push(`${n(dy * size)} Ts`); rise = dy; }
      const gap = want + dx - pen;
      if (Math.abs(gap) > 4e-4) { flush(); tj += n(-gap * 1000); pen += gap; }
      run += hex4(g); pen += type.advance(r.font, g); want += adv;
    }
    show();
    if (rise) out.push('0 Ts');
    out.push('ET');
    return r.complex ? `/Span<</ActualText<feff${utf16(r.text)}>>>BDC ${out.join(' ')} EMC` : out.join(' ');
  }

  finish(type) {
    const list = [];
    for (const [name, { f, id, used }] of this.fonts) {
      const file = this.stream(this.id(), '', slim(f.data));
      const gids = [...used].sort((a, b) => a - b), bbox = new DataView(f.data.buffer, f.data.byteOffset), head = find(f.data, 'head');
      const box = [36, 38, 40, 42].map((o) => Math.round(bbox.getInt16(head + o) * 1000 / f.upem));
      const ps = 'Book' + name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
      const desc = this.obj(this.id(), `<</Type/FontDescriptor/FontName/${ps}/Flags 4/FontBBox[${box.join(' ')}]/ItalicAngle 0/Ascent ${box[3]}/Descent ${box[1]}/CapHeight 700/StemV 80/FontFile2 ${file} 0 R>>`);
      const widths = gids.map((g) => `${g}[${n(type.advance(f, g) * 1000)}]`).join('');
      const cid = this.obj(this.id(), `<</Type/Font/Subtype/CIDFontType2/BaseFont/${ps}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/CIDToGIDMap/Identity/FontDescriptor ${desc} 0 R/DW 0/W[${widths}]>>`);
      const maps = gids.filter((g) => f.text.has(g)).map((g) => `<${hex4(g)}><${utf16(f.text.get(g))}>`);
      let cmap = '/CIDInit/ProcSet findresource begin 12 dict begin begincmap/CMapName/X def/CMapType 2 def 1 begincodespacerange<0000><ffff>endcodespacerange\n';
      for (let i = 0; i < maps.length; i += 100) cmap += `${Math.min(100, maps.length - i)} beginbfchar\n${maps.slice(i, i + 100).join('\n')}\nendbfchar\n`;
      const uni = this.stream(this.id(), '', cmap + 'endcmap end end');
      this.obj(id, `<</Type/Font/Subtype/Type0/BaseFont/${ps}/Encoding/Identity-H/DescendantFonts[${cid} 0 R]/ToUnicode ${uni} 0 R>>`);
      list.push(`/${fontKey(name)} ${id} 0 R`);
    }
    this.obj(this.fontsId, `<<${list.join('')}>>`);
    let gs = ''; if (!this.print) for (let i = 1; i < 100; i++) gs += `/O${i}<</ca ${i / 100}>>`;
    this.obj(this.gsId, `<<${gs}>>`);
    this.obj(this.res, `<</ExtGState ${this.gsId} 0 R>>`);
    this.obj(this.tree, `<</Type/Pages/MediaBox[0 0 ${n(this.width)} ${n(this.height)}]/Count ${this.pages.length}/Kids[${this.pages.map((p) => `${p} 0 R`).join(' ')}]>>`);
    this.obj(this.root, `<</Type/Catalog/Pages ${this.tree} 0 R/PageLayout/TwoPageRight/ViewerPreferences<</DisplayDocTitle true>>>>`);
    this.obj(this.info, `<</Title<feff${utf16(this.title)}>>>`);
    const xref = this.size;
    this.raw(`xref\n0 ${this.at.length + 1}\n0000000000 65535 f \n${this.at.map((a) => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${this.at.length + 1}/Root ${this.root} 0 R/Info ${this.info} 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
    return this.parts;
  }
}

const fontKey = (name) => 'F' + name.replace('-', '');
function round(x, y, w, h, r) {
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  if (!(tl || tr || br || bl)) return `${n(x)} ${n(y)} ${n(w)} ${n(h)} re`;
  const k = 0.5523, X = x + w, Y = y + h;
  return [`${n(x + bl)} ${n(y)} m ${n(X - br)} ${n(y)} l`, `${n(X - br + k * br)} ${n(y)} ${n(X)} ${n(y + br - k * br)} ${n(X)} ${n(y + br)} c`,
    `${n(X)} ${n(Y - tr)} l ${n(X)} ${n(Y - tr + k * tr)} ${n(X - tr + k * tr)} ${n(Y)} ${n(X - tr)} ${n(Y)} c`,
    `${n(x + tl)} ${n(Y)} l ${n(x + tl - k * tl)} ${n(Y)} ${n(x)} ${n(Y - tl + k * tl)} ${n(x)} ${n(Y - tl)} c`,
    `${n(x)} ${n(y + bl)} l ${n(x)} ${n(y + bl - k * bl)} ${n(x + bl - k * bl)} ${n(y)} ${n(x + bl)} ${n(y)} c h`].join(' ');
}
function find(u, tag) { const v = new DataView(u.buffer, u.byteOffset); for (let i = 0; i < v.getUint16(4); i++) if (String.fromCharCode(...u.subarray(12 + i * 16, 16 + i * 16)) === tag) return v.getUint32(20 + i * 16); return -1; }
/** Keeps only the font tables a PDF needs. */
function slim(u) {
  const v = new DataView(u.buffer, u.byteOffset), t = [];
  for (let i = 0; i < v.getUint16(4); i++) { const tag = String.fromCharCode(...u.subarray(12 + i * 16, 16 + i * 16)); if (KEEP.includes(tag)) t.push({ tag, sum: v.getUint32(16 + i * 16), at: v.getUint32(20 + i * 16), len: v.getUint32(24 + i * 16) }); }
  const total = 12 + t.length * 16 + t.reduce((s, x) => s + ((x.len + 3) & ~3), 0), o = new Uint8Array(total), d = new DataView(o.buffer);
  const p2 = Math.floor(Math.log2(t.length));
  d.setUint32(0, 0x00010000); d.setUint16(4, t.length); d.setUint16(6, 16 << p2); d.setUint16(8, p2); d.setUint16(10, t.length * 16 - (16 << p2));
  let p = 12 + t.length * 16;
  t.forEach((x, i) => { o.set(enc.encode(x.tag), 12 + i * 16); d.setUint32(16 + i * 16, x.sum); d.setUint32(20 + i * 16, p); d.setUint32(24 + i * 16, x.len); o.set(u.subarray(x.at, x.at + x.len), p); p += (x.len + 3) & ~3; });
  return o;
}
