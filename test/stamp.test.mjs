import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stamp, stampWorker } from '../scripts/stamp.mjs';

test('index.html links to the current files (if this fails, run: npm run stamp)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(stamp(html), html);
  assert.equal(html.match(/\?v=[0-9a-f]{8}"/g).length, 5);
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(stampWorker(worker, html), worker);
});
