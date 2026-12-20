import { describe, it, expect } from 'vitest';
import { zipSync, strToU8 } from 'fflate';
import { parseChat, dateOrder } from '../src/core/parse.js';
import { openExport } from '../src/core/zip.js';

describe('reading chats', () => {
  it('reads Android, 12 hour, with the narrow space WhatsApp uses', () => {
    const c = parseChat('25/12/2024, 9:41\u202fpm - Meera: Hello\nsecond line\n26/12/2024, 12:05\u202fam - Aarav: नमस्ते');
    expect(c.messages).toHaveLength(2);
    expect(c.messages[0]).toMatchObject({ y: 2024, m: 12, d: 25, h: 21, min: 41, from: 'Meera', text: 'Hello\nsecond line' });
    expect(c.messages[1]).toMatchObject({ h: 0, text: 'नमस्ते' });
  });
  it('reads iPhone, with hidden marks and attachments', () => {
    const c = parseChat('[25/12/24, 9:41:05\u202fPM] Meera: \u200eMessages and calls are end-to-end encrypted.\n\u200e[25/12/24, 9:42:05\u202fPM] Meera: \u200e<attached: 00000012-PHOTO-2024-12-25-21-42-05.jpg>\n[25/12/24, 9:43:05\u202fPM] Aarav: \u200eimage omitted');
    expect(c.notices).toHaveLength(1);
    expect(c.messages[0]).toMatchObject({ kind: 'photo', file: '00000012-PHOTO-2024-12-25-21-42-05.jpg' });
    expect(c.messages[1]).toMatchObject({ kind: 'photo', file: null });
  });
  it('reads 24 hour, dotted and year-first dates', () => {
    expect(parseChat('25.12.24, 21:41 - A: x').messages[0]).toMatchObject({ m: 12, d: 25, h: 21 });
    expect(parseChat('2024-12-25, 21:41 - A: x').messages[0]).toMatchObject({ y: 2024, m: 12, d: 25 });
  });
  it('reads Android attachments with captions, and missing media', () => {
    const c = parseChat('25/12/2024, 21:41 - A: \u200eIMG-20241225-WA0001.jpg (file attached)\nOur view!\n25/12/2024, 21:42 - A: <Media omitted>\n25/12/2024, 21:43 - A: PTT-1.opus (file attached)');
    expect(c.messages[0]).toMatchObject({ kind: 'photo', file: 'IMG-20241225-WA0001.jpg', text: 'Our view!' });
    expect(c.messages.map((m) => m.kind)).toEqual(['photo', 'media', 'audio']);
  });
  it('does not mistake a message about a file for an attachment', () => {
    expect(parseChat('25/12/2024, 21:41 - A: please open notes.pdf today').messages[0].kind).toBe('text');
  });
  it('handles edited, deleted and empty messages and links with colons', () => {
    const c = parseChat('25/12/2024, 21:41 - A: hi <This message was edited>\n25/12/2024, 21:41 - A: This message was deleted\n25/12/2024, 21:42 - B: see https://a.com:80/x');
    expect(c.messages[0]).toMatchObject({ text: 'hi', edited: true });
    expect(c.messages[1].kind).toBe('deleted');
    expect(c.messages[2].text).toBe('see https://a.com:80/x');
  });
  it('works out the date order, and admits when it cannot', () => {
    expect(dateOrder([[3, 4, 24], [13, 4, 24]])).toEqual({ order: 'dmy', sure: true });
    expect(dateOrder([[3, 4, 24], [3, 14, 24]])).toEqual({ order: 'mdy', sure: true });
    expect(dateOrder([[1, 2, 24], [2, 2, 24], [1, 3, 24]])).toEqual({ order: 'dmy', sure: true });
    expect(dateOrder([[1, 12, 24], [2, 1, 25]]).sure).toBe(false);
    expect(dateOrder([[3, 4, 24]]).sure).toBe(false);
  });
  it('keeps every line: messages plus notices equals the total', () => {
    const c = parseChat('25/12/2024, 21:41 - A created group "Trip"\n25/12/2024, 21:41 - A: x\n25/12/2024, 21:42 - B: y');
    expect(c.messages.length + c.notices.length).toBe(c.total);
  });
  it('refuses a file that is not a chat', () => { expect(() => parseChat('hello\nworld')).toThrow(/does not look like/); });
});

describe('opening files', () => {
  it('opens a zip and reads photos one at a time', async () => {
    const z = zipSync({ '_chat.txt': strToU8('25/12/2024, 21:41 - A: नमस्ते'), 'a.jpg': [new Uint8Array([1, 2, 3]), { level: 0 }] });
    const e = await openExport(new Blob([z]));
    expect(e.text).toContain('नमस्ते');
    expect([...(await e.read('a.jpg'))]).toEqual([1, 2, 3]);
    expect(await e.read('nope.jpg')).toBeNull();
  });
  it('explains a damaged zip', async () => { await expect(openExport(new Blob(['PK broken file']))).rejects.toMatchObject({ code: 'bad-zip' }); });
});
