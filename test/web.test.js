import { expect, it } from 'vitest';
import { bankPage, isDodo, openBank } from '../src/web/dodo.js';
import { cameFrom } from '../src/web/site.js';

it('stays on the page after paying, and opens only a page outside our site', () => {
  const ours = 'https://allwesaid.com';
  expect(bankPage({ message: { redirect_to: `${ours}/paid?ref=AAAA2222&status=succeeded` } }, ours)).toBe(null);
  expect(bankPage({ message: { redirect_to: 'https://bank.example/check' } }, ours)).toBe('https://bank.example/check');
  for (const bad of [undefined, {}, { message: 'text' }, { message: { redirect_to: 'javascript:alert(1)' } }, { message: { redirect_to: 'http://bank.example/' } }]) expect(bankPage(bad, ours)).toBe(null);
});
it('opens the bank in its own tab, with no hold on ours, and says when the browser refused', () => {
  const went = [], tab = { opener: 'us', location: { replace: (u) => went.push(u) } };
  expect(openBank('https://bank.example/check', () => tab)).toBe(true);
  expect(tab.opener).toBe(null); expect(went).toEqual(['https://bank.example/check']);
  expect(openBank('https://bank.example/check', () => null)).toBe(false);
});
it('knows Dodo’s own addresses', () => {
  expect(isDodo('https://checkout.dodopayments.com/session/cks_1') && isDodo('https://test.checkout.dodopayments.com/session/cks_1')).toBe(true);
  for (const x of ['https://checkout.dodopayments.com.evil.example/', '/pay/pdf/demo_1', '']) expect(isDodo(x)).toBe(false);
});
it('names where a visit came from with one of a few words', () => {
  const from = (search, referrer = '') => cameFrom(search, referrer, 'allwesaid.com');
  expect(from('?from=yt')).toBe('youtube');
  expect(from('?from=reddit', 'https://www.google.com/')).toBe('reddit');
  expect(from('?from=<script>')).toBe('other');
  expect(from('', 'https://www.google.co.in/search?q=x')).toBe('google');
  expect(from('', 'https://t.co/abc')).toBe('x');
  expect(from('', 'https://some-blog.example/')).toBe('other');
  expect(from('', 'https://allwesaid.com/terms')).toBe('');
  expect(from('')).toBe('');
});
