import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import { chatFingerprint, sha256 } from '../src/core/sha256.js';

test('matches Node for many lengths, including the block edges', () => {
  for (const n of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 120, 1000, 100_000]) {
    const data = new Uint8Array(n).map((_, i) => (i * 31 + n) & 255);
    expect(sha256(data)).toBe(createHash('sha256').update(data).digest('hex'));
  }
});

test('the fingerprint changes with the chat and has the server\'s shape', () => {
  const a = chatFingerprint('21/06/2024, 8:59 am - Meera: Hello'), b = chatFingerprint('21/06/2024, 8:59 am - Meera: Hello!');
  expect(a).toMatch(/^[0-9a-f]{64}$/); expect(a).not.toBe(b); expect(chatFingerprint('हिंदी 😄')).toBe(createHash('sha256').update('allwesaid-v1\nहिंदी 😄').digest('hex'));
});
