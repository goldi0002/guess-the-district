import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { stamp, stampWorker } from '../scripts/stamp.mjs';

test('index.html links to the current files (if this fails, run: npm run stamp)', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(stamp(html), html);
  for (const folder of ['css', 'js']) {
    for (const f of readdirSync(new URL(`../${folder}/`, import.meta.url))) assert.match(html, new RegExp(`"(\\./)?${folder}/${f}\\?v=[0-9a-f]{8}"`), f);
  }
  const worker = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.equal(stampWorker(worker, html), worker);
});
