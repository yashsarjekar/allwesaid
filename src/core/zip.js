// Reads one file at a time out of a .zip, so a large chat never has to fit in memory.
import { inflateSync } from 'fflate';
import { ChatError } from './parse.js';

export async function openZip(blob) {
  const tailSize = Math.min(blob.size, 65557);
  const tail = new DataView(await blob.slice(blob.size - tailSize).arrayBuffer());
  let end = -1;
  for (let i = tailSize - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new ChatError('bad-zip', 'This .zip file is damaged or did not finish downloading.');
  const count = tail.getUint16(end + 10, true), size = tail.getUint32(end + 12, true), start = tail.getUint32(end + 16, true);
  if (start === 0xffffffff || count === 0xffff) throw new ChatError('too-big', 'This .zip file is too large to open here.');
  const dir = new DataView(await blob.slice(start, start + size).arrayBuffer());
  const files = new Map(), utf8 = new TextDecoder();
  for (let i = 0, p = 0; i < count && p + 46 <= dir.byteLength; i++) {
    const n = dir.getUint16(p + 28, true);
    const name = utf8.decode(new Uint8Array(dir.buffer, p + 46, n));
    files.set(name.split('/').pop(), {
      path: name, method: dir.getUint16(p + 10, true), packed: dir.getUint32(p + 20, true),
      size: dir.getUint32(p + 24, true), at: dir.getUint32(p + 42, true),
    });
    p += 46 + n + dir.getUint16(p + 30, true) + dir.getUint16(p + 32, true);
  }
  return {
    files,
    async read(name) {
      const f = files.get(name);
      if (!f) return null;
      const head = new DataView(await blob.slice(f.at, f.at + 30).arrayBuffer());
      const from = f.at + 30 + head.getUint16(26, true) + head.getUint16(28, true);
      const data = new Uint8Array(await blob.slice(from, from + f.packed).arrayBuffer());
      if (f.method === 0) return data;
      if (f.method !== 8) throw new ChatError('bad-zip', 'This .zip file uses a format we cannot open.');
      return inflateSync(data, { out: new Uint8Array(f.size) });
    },
  };
}

/** Accepts the .zip or the .txt and gives back the chat text and a way to read photos. */
export async function openExport(blob) {
  const sig = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
  if (sig[0] !== 0x50 || sig[1] !== 0x4b) return { text: await blob.text(), has: () => false, read: async () => null };
  const zip = await openZip(blob);
  const texts = [...zip.files.entries()].filter(([n]) => /\.txt$/i.test(n) && !n.startsWith('._'));
  const pick = texts.find(([n]) => n === '_chat.txt') ?? texts.find(([n]) => /^whatsapp chat/i.test(n)) ?? texts.sort((a, b) => b[1].size - a[1].size)[0];
  if (!pick) throw new ChatError('no-chat', 'We could not find a chat inside this .zip file.');
  return { text: new TextDecoder().decode(await zip.read(pick[0])), has: (n) => zip.files.has(n), read: (n) => zip.read(n) };
}
