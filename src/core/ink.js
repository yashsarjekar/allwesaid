// Screens mix red, green and blue light. Printers mix cyan, magenta, yellow and black ink.
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Our own colours, mixed by hand. Text uses black ink alone, so small letters stay sharp.
const MIX = new Map(Object.entries({
  '#2b2622': [0, 0, 0, 0.92], '#8c8177': [0, 0, 0, 0.55], '#a8452e': [0.2, 0.82, 0.9, 0.12], '#b9573d': [0.14, 0.74, 0.8, 0.08],
  '#d9cfc4': [0, 0.05, 0.1, 0.16], '#fdf4e6': [0, 0.03, 0.1, 0], '#eec3a9': [0.03, 0.26, 0.32, 0], '#f7e1d3': [0.01, 0.12, 0.15, 0], '#eceee6': [0.07, 0.03, 0.1, 0],
}).map(([h, v]) => [hex(h).join(), v]));

/** [red, green, blue] from 0 to 1 becomes [cyan, magenta, yellow, black] from 0 to 1. */
export function toInk([r, g, b]) {
  const mixed = MIX.get([r, g, b].map((x) => Math.round(x * 255)).join());
  if (mixed) return mixed;
  const top = Math.max(r, g, b), low = Math.min(r, g, b);
  if (top - low < 0.05) return [0, 0, 0, 1 - (r * 0.3 + g * 0.59 + b * 0.11)];
  // Only part of the grey goes to black ink, which keeps bright colours from looking dirty.
  const k = (1 - top) * 0.85, left = 1 - k;
  return [...[r, g, b].map((x) => Math.max(0, (left - x) / left)), k];
}

/** Emoji drawings for print: ink colours, with see-through parts made solid because printers ask for flat artwork. */
export function inkDrawing(ops) {
  const held = []; let see = 1;
  return ops.split('\n').flatMap((line) => {
    // A part may open and turn see-through on the same line: "q /O60 gs".
    if (/^q\b/.test(line)) held.push(see); else if (/^Q\b/.test(line)) see = held.pop() ?? 1;
    const o = /^(q )?\/O(\d+) gs$/.exec(line); if (o) { see = o[2] / 100; return o[1] ? ['q'] : []; }
    const c = /^([\d.]+) ([\d.]+) ([\d.]+) rg$/.exec(line);
    return c ? [toInk(c.slice(1).map((x) => 1 - (1 - x) * see)).map((x) => Math.round(x * 1000) / 1000).join(' ') + ' k'] : [line];
  }).join('\n');
}
