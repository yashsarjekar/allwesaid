/** Reads a JPEG's size, and whether it is stored sideways, without decoding it. Returns null for anything else. */
export function jpegInfo(u) {
  if (u[0] !== 0xff || u[1] !== 0xd8) return null;
  let turned = false;
  for (let p = 2; p + 9 < u.length;) {
    if (u[p] !== 0xff) { p++; continue; }
    const m = u[p + 1];
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: (u[p + 5] << 8) | u[p + 6], w: (u[p + 7] << 8) | u[p + 8], gray: u[p + 9] === 1, plain: !turned && (u[p + 9] === 3 || u[p + 9] === 1) };
    if (m === 0xe1 && u[p + 4] === 0x45 && u[p + 5] === 0x78) turned ||= sideways(u, p + 10);
    if (m === 0xff || (m >= 0xd0 && m <= 0xd9) || m === 1) { p += m === 0xff ? 1 : 2; continue; }
    p += 2 + ((u[p + 2] << 8) | u[p + 3]);
  }
  return null;
}

function sideways(u, at) {
  const v = new DataView(u.buffer, u.byteOffset), le = v.getUint16(at) === 0x4949, dir = at + v.getUint32(at + 4, le);
  if (dir + 2 > u.length) return false;
  for (let i = 0, n = v.getUint16(dir, le); i < n && dir + 14 + i * 12 <= u.length; i++) if (v.getUint16(dir + 2 + i * 12, le) === 0x0112) return v.getUint16(dir + 10 + i * 12, le) > 1;
  return false;
}
