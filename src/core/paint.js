// Draws a laid-out page on a canvas, from the same list the PDF is written from. So the preview is the book.
const css = (c) => `rgb(${c.map((x) => Math.round(x * 255)).join()})`;

export class Painter {
  /** @param picture  async (img) => something a canvas can draw, or null */
  constructor(type, picture, { Path = globalThis.Path2D } = {}) { Object.assign(this, { type, picture, Path, letters: new Map(), drawings: new Map() }); }

  letter(f, gid) {
    const key = `${f.name}:${gid}`; let p = this.letters.get(key);
    if (!p) { p = new this.Path(); for (const [op, ...a] of this.type.outline(f, gid)) p[op](...a); this.letters.set(key, p); }
    return p;
  }

  /** Draws the page on `c`, already sized so that one unit is one point of the page. */
  async page(c, items, at = null) {
    const photos = new Map();
    for (const it of items) if (it.t === 'img' && !photos.has(it.img)) photos.set(it.img, await this.picture(it.img));
    const base = at ?? c.getTransform();
    for (const it of items) {
      c.setTransform(base);
      if (it.t === 'turn') { c.translate(it.x, it.y); c.rotate(Math.PI / 2); this.words(c, it.items, c.getTransform()); continue; }
      if (it.t === 'box') { c.fillStyle = css(it.c); c.beginPath(); corners(c, it); c.fill(); }
      else if (it.t === 'img') {
        const pic = photos.get(it.img); c.save(); c.beginPath(); corners(c, it); c.clip();
        if (pic) c.drawImage(pic, it.x, it.y, it.w, it.h); else { c.fillStyle = '#e8e2da'; c.fillRect(it.x, it.y, it.w, it.h); }
        c.restore();
      } else if (it.t === 'word') this.words(c, [it], base);
    }
    c.setTransform(base);
  }

  words(c, list, base) {
    for (const it of list) for (const r of it.word.items) {
      const x = it.x + r.x * it.size, s = it.size;
      if (r.emoji) { c.setTransform(base); const k = s * 1.12 / 36; c.translate(x + s * 0.05, it.y + s * 0.2 - s * 1.12); c.scale(k, k); this.drawing(c, r.emoji); }
      else if (r.box) { c.setTransform(base); c.fillStyle = '#999'; c.fillRect(x + 0.5, it.y - s * 0.62, r.w * s - 1, s * 0.62); }
      else {
        c.fillStyle = css(it.c); let pen = x;
        for (let i = 0; i < r.g.length; i += 4) {
          c.setTransform(base); c.translate(pen + r.g[i + 1] * s, it.y - r.g[i + 2] * s); c.scale(s, s);
          c.fill(this.letter(r.font, r.g[i])); pen += r.g[i + 3] * s;
        }
      }
    }
    c.setTransform(base);
  }

  /** Emoji are kept as PDF drawing steps. This plays the same steps on a canvas. */
  drawing(c, key) {
    let steps = this.drawings.get(key);
    if (!steps) this.drawings.set(key, steps = readSteps(this.type.emoji[key], this.Path));
    c.save(); let depth = 0;
    for (const [op, a, b] of steps) {
      if (op === 'q') { c.save(); depth++; } else if (op === 'Q') { if (depth) { c.restore(); depth--; } }
      else if (op === 'color') c.fillStyle = a; else if (op === 'see') c.globalAlpha = a;
      else if (op === 'fill') c.fill(a, b); else if (op === 'clip') c.clip(a);
    }
    while (depth--) c.restore();
    c.restore();
  }
}

export function readSteps(ops, Path) {
  const out = []; let path = new Path(), stack = [], clip = false;
  for (const t of ops.split(/\s+/)) {
    if (!t) continue;
    if (/^[-+.\d]/.test(t)) { stack.push(+t); continue; }
    if (t[0] === '/') { stack.push(t); continue; }
    const s = stack; stack = [];
    if (t === 'm') path.moveTo(...s); else if (t === 'l') path.lineTo(...s); else if (t === 'c') path.bezierCurveTo(...s); else if (t === 'h') path.closePath();
    else if (t === 'rg') out.push(['color', css(s)]);
    else if (t === 'gs') out.push(['see', +s[0].slice(2) / 100]);
    else if (t === 'q' || t === 'Q') out.push([t]);
    else if (t === 'W') clip = true;
    else if (t === 'f' || t === 'f*' || t === 'n') {
      if (clip) out.push(['clip', path]); clip = false;
      if (t !== 'n') out.push(['fill', path, t === 'f*' ? 'evenodd' : 'nonzero']);
      path = new Path();
    } else throw new Error(`unknown drawing step ${t}`);
  }
  return out;
}

function corners(c, { x, y, w, h, r = 0 }) {
  if (!r) { c.rect(x, y, w, h); return; }
  const [tl, tr, br, bl] = Array.isArray(r) ? r : [r, r, r, r];
  c.moveTo(x + tl, y); c.lineTo(x + w - tr, y); c.arcTo(x + w, y, x + w, y + tr, tr); c.lineTo(x + w, y + h - br); c.arcTo(x + w, y + h, x + w - br, y + h, br);
  c.lineTo(x + bl, y + h); c.arcTo(x, y + h, x, y + h - bl, bl); c.lineTo(x, y + tl); c.arcTo(x, y, x + tl, y, tl); c.closePath();
}
