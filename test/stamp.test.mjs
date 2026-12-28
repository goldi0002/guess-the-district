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

test('the page fetches every script it needs at the start, and no others', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const early = [...html.matchAll(/<link rel="modulepreload" href="(js\/[\w-]+\.js)\?v=\w{8}">/g)].map((m) => m[1]).sort();
  const needed = new Set(), visit = (f) => {
    for (const [, name] of readFileSync(new URL(`../${f}`, import.meta.url), 'utf8').matchAll(/^(?:import|export)\b[^;]*?from '\.\/([\w-]+\.js)'/gm)) {
      if (!needed.has(`js/${name}`)) { needed.add(`js/${name}`); visit(`js/${name}`); }
    }
  };
  visit('js/app.js');
  assert.ok(needed.size >= 5);
  assert.deepEqual(early, [...needed].sort());
  // Some browsers ignore the import map if a script is asked for before it.
  assert.ok(html.indexOf('type="importmap"') < html.indexOf('rel="modulepreload"'));
});

test('the offline copy lists each file once, or saving it would fail', () => {
  const [, list] = readFileSync(new URL('../sw.js', import.meta.url), 'utf8').match(/const FILES = (\[.*?\]);/s);
  const files = JSON.parse(list);
  assert.equal(new Set(files).size, files.length);
});
