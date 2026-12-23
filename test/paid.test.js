import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { alreadyPaid } from '../src/web/buy.jsx';

let notes;
beforeEach(() => { notes = new Map(); vi.stubGlobal('localStorage', { getItem: (k) => notes.get(k) ?? null, setItem: (k, v) => notes.set(k, v), removeItem: (k) => notes.delete(k) }); });
afterEach(() => vi.unstubAllGlobals());
const server = (status, body) => vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));

it('believes the server, not an old note in the browser', async () => {
  notes.set('paid-abc', 'OLDTEST1'); server(200, { paid: false });
  expect(await alreadyPaid('abc')).toBe(false);
  expect(notes.has('paid-abc')).toBe(false);
});
it('opens a paid chat and notes it', async () => {
  server(200, { paid: true, ref: 'AAAA2222' });
  expect(await alreadyPaid('abc')).toBe(true);
  expect(notes.get('paid-abc')).toBe('AAAA2222');
});
it('uses the note only when the server cannot answer', async () => {
  for (const down of [() => server(503, { problem: 'x' }), () => server(429, { problem: 'x' }), () => vi.stubGlobal('fetch', async () => { throw new Error('offline'); })]) {
    down(); notes.clear();
    expect(await alreadyPaid('abc')).toBe(false);
    notes.set('paid-abc', 'AAAA2222');
    expect(await alreadyPaid('abc')).toBe(true);
  }
});
