// Turns text into positioned glyphs. HarfBuzz does the joining, so Hindi conjuncts come out right.
import * as hb from 'harfbuzzjs';
import emojiRegex from 'emoji-regex';

const EMOJI = emojiRegex();
const isDeva = (c) => (c >= 0x900 && c <= 0x97f) || (c >= 0xa8e0 && c <= 0xa8ff) || (c >= 0x1cd0 && c <= 0x1cff) || c === 0x25cc;
const joins = (c) => c === 0x200c || c === 0x200d || (c >= 0xfe00 && c <= 0xfe0f) || (c >= 0x300 && c <= 0x36f);
const HIDDEN = /[\u0000-\u0008\u000b-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff\ufffc]/g;

export class Type {
  constructor(files, emoji) {
    this.emoji = emoji;
    this.fonts = {};
    for (const [name, data] of Object.entries(files)) {
      const face = new hb.Face(new hb.Blob(data)), font = new hb.Font(face), ext = font.hExtents();
      this.fonts[name] = { name, data: new Uint8Array(data), font, has: new Set(face.collectUnicodes()), upem: new DataView(data.buffer ?? data, data.byteOffset ?? 0).getUint16(tableAt(data, 'head') + 18), adv: new Map(), asc: ext.ascender, text: new Map() };
    }
    // Letters that have their own glyph copy out of the PDF as themselves.
    for (const f of Object.values(this.fonts)) if (f.name.startsWith('deva')) for (const c of f.has) { const g = f.font.nominalGlyph(c); if (g && !f.text.has(g)) f.text.set(g, String.fromCodePoint(c)); }
    this.buffer = new hb.Buffer();
    this.cache = new Map();
    this.missing = new Map();
    this.graphemes = new Intl.Segmenter('hi', { granularity: 'grapheme' });
  }

  advance(f, gid) {
    let a = f.adv.get(gid);
    if (a === undefined) f.adv.set(gid, a = f.font.glyphHAdvance(gid) / f.upem);
    return a;
  }

  emojiKey(s) {
    const cps = [...s].map((c) => c.codePointAt(0).toString(16));
    const bare = cps.filter((c) => c !== 'fe0f');
    for (const k of [cps.includes('200d') ? cps : bare, bare, cps]) if (this.emoji[k.join('-')]) return k.join('-');
    return null;
  }

  /** Shapes one word. Widths are for a size of 1, so the result can be reused at any size. */
  word(text, style = '') {
    const key = style + '\u0000' + text;
    const old = this.cache.get(key);
    if (old) return old;
    const items = []; let w = 0;
    const add = (it) => { it.x = w; w += it.w; items.push(it); };
    let at = 0;
    const plain = (s) => { for (const run of this.runs(s, style)) add(this.shape(run)); };
    for (const m of text.matchAll(EMOJI)) {
      const cp = m[0].codePointAt(0);
      // Signs such as © and ™ stay as text unless the writer asked for the emoji form.
      if (cp < 0x2600 && !m[0].includes('\ufe0f') && this.fonts.latin.has.has(cp)) continue;
      let parts = [m[0]], keys = [this.emojiKey(m[0])];
      if (!keys[0]) { parts = m[0].split('\u200d'); keys = parts.map((p) => this.emojiKey(p)); }
      plain(text.slice(at, m.index)); at = m.index + m[0].length;
      keys.forEach((k, i) => { if (k) add({ emoji: k, text: parts[i], w: 1.22 }); else { this.miss(parts[i]); add({ box: true, text: parts[i], w: 0.8 }); } });
    }
    plain(text.slice(at));
    const out = { w, items, space: 0 };
    const tail = /\s+$/.exec(text);
    if (tail) out.space = tail[0].length * this.advance(this.fonts.latin, this.fonts.latin.font.nominalGlyph(32));
    if (this.cache.size > 60000) this.cache.clear();
    this.cache.set(key, out);
    return out;
  }

  /** The shape of one letter as drawing steps, for a size of 1, with y running down as on screen. */
  outline(f, gid) {
    f.shapes ??= new Map(); let o = f.shapes.get(gid);
    if (!o) {
      if (!this.pen) {
        this.pen = new hb.DrawFuncs(); const add = (op) => (...a) => this.steps.push(op, a);
        this.pen.setMoveToFunc(add('moveTo')); this.pen.setLineToFunc(add('lineTo')); this.pen.setQuadraticToFunc(add('quadraticCurveTo')); this.pen.setCubicToFunc(add('bezierCurveTo')); this.pen.setClosePathFunc(add('closePath'));
      }
      this.steps = []; f.font.drawGlyph(gid, this.pen); o = [];
      const POINTS = { moveTo: 2, lineTo: 2, quadraticCurveTo: 4, bezierCurveTo: 6, closePath: 0 };
      for (let i = 0; i < this.steps.length; i += 2) { const op = this.steps[i]; o.push([op, ...this.steps[i + 1].slice(0, POINTS[op]).map((v, k) => (k % 2 ? -v : v) / f.upem)]); }
      f.shapes.set(gid, o);
    }
    return o;
  }

  miss(s) { this.missing.set(s, (this.missing.get(s) ?? 0) + 1); }

  *runs(s, style) {
    let font = null, text = '';
    const L = this.fonts['latin' + style] ?? this.fonts.latin, D = this.fonts['deva' + style] ?? this.fonts.deva;
    for (const ch of s) {
      const c = ch.codePointAt(0);
      let f = font;
      if (!joins(c) || !font) f = isDeva(c) && D.has.has(c) ? D : L.has.has(c) ? L : this.fonts.other.has.has(c) ? this.fonts.other : this.fonts.symbols?.has.has(c) ? this.fonts.symbols : joins(c) ? L : null;
      if (f !== font || (f === null && text)) { if (text) yield { font, text }; text = ''; font = f; }
      text += ch;
    }
    if (text) yield { font, text };
  }

  shape({ font: f, text }) {
    if (!f) { this.miss(text); return { box: true, text, w: 0.6 }; }
    const b = this.buffer;
    b.reset(); b.addText(text); b.guessSegmentProperties();
    hb.shape(f.font, b);
    const info = b.getGlyphInfos(), pos = b.getGlyphPositions(), g = [];
    let w = 0;
    for (let i = 0; i < info.length; i++) {
      g.push(info[i].codepoint, pos[i].xOffset / f.upem, pos[i].yOffset / f.upem, pos[i].xAdvance / f.upem);
      w += pos[i].xAdvance / f.upem;
      const c = info[i].cluster;
      if (!f.text.has(info[i].codepoint) && info[i + 1]?.cluster !== c && info[i - 1]?.cluster !== c) f.text.set(info[i].codepoint, text.slice(c, info[i + 1]?.cluster ?? text.length));
    }
    return { font: f, g, w, text, complex: f.name.startsWith('deva') };
  }

  /** Breaks text into lines no wider than `max` (in points). Never splits a joined letter. */
  lines(text, size, max, style = '') {
    const out = [];
    for (const para of text.replace(HIDDEN, '').replace(/\t/g, '  ').split('\n')) {
      let line = { words: [], w: 0 }, space = 0;
      const push = (word) => {
        line.words.push({ word, x: line.w + space });
        line.w += space + (word.w - word.space) * size; space = word.space * size;
      };
      const wrap = () => { out.push(line); line = { words: [], w: 0 }; space = 0; };
      for (const { text: tok, style: st } of styled(para, style)) {
        for (const t of tok.match(/\S+\s*|\s+/g) ?? []) {
          const word = this.word(t, st), w = (word.w - word.space) * size;
          if (line.words.length && line.w + space + w > max) wrap();
          if (w <= max) { push(word); continue; }
          let part = '';
          for (const { segment } of this.graphemes.segment(t.trimEnd())) {
            if (part && this.word(part + segment, st).w * size > max) { push(this.word(part, st)); wrap(); part = ''; }
            part += segment;
          }
          push(this.word(part + (/\s$/.test(t) ? ' ' : ''), st));
        }
      }
      wrap();
    }
    while (out.length > 1 && !out.at(-1).words.length) out.pop();
    return out;
  }
}

/** WhatsApp's own *bold* and _italic_ marks become real bold and italic. */
function* styled(s, base) {
  let at = 0;
  for (const m of s.matchAll(/(?<![\p{L}\p{N}*_])([*_])(?=\S)([^*_\n]*?\S)\1(?![\p{L}\p{N}*_])/gu)) {
    if (m.index > at) yield { text: s.slice(at, m.index), style: base };
    yield { text: m[2], style: m[1] === '*' ? '-bold' : '-italic' };
    at = m.index + m[0].length;
  }
  if (at < s.length) yield { text: s.slice(at), style: base };
}

export function tableAt(data, tag) {
  const u = data instanceof Uint8Array ? data : new Uint8Array(data), v = new DataView(u.buffer, u.byteOffset);
  for (let i = 0, n = v.getUint16(4); i < n; i++) if (String.fromCharCode(...u.subarray(12 + i * 16, 16 + i * 16)) === tag) return v.getUint32(20 + i * 16);
  return -1;
}
