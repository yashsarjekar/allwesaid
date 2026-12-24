import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
import offer from '../offer.json';

// Bing marks a longer title as an error, and longer descriptions are cut off in results.
const hidden = ['404.html', 'order.html', 'paid.html'];
const pages = readdirSync('.').filter((f) => f.endsWith('.html') && !hidden.includes(f));

it.each(pages)('%s has a title and description that fit in search results', (f) => {
  const html = readFileSync(f, 'utf8');
  const title = html.match(/<title>(.*?)<\/title>/)[1].replaceAll('%NAME%', offer.name);
  const about = html.match(/name="description" content="([^"]*)"/)[1].replaceAll('%NAME%', offer.name);
  expect(title.length).toBeLessThanOrEqual(65);
  expect(about.length).toBeGreaterThanOrEqual(100);
  expect(about.length).toBeLessThanOrEqual(160);
});
