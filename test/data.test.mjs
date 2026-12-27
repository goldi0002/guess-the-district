import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISTRICTS, ORDER } from '../js/data.js';
import { normalise } from '../js/logic.js';

test('the saved daily order is the one in use and covers every district once', () => {
  assert.deepEqual(ORDER, JSON.parse(readFileSync(new URL('../data/daily-order.json', import.meta.url), 'utf8')));
  assert.deepEqual([...ORDER].sort(), DISTRICTS.map((d) => d.id).sort());
  assert.notDeepEqual(ORDER, DISTRICTS.map((d) => d.id));
});

test('every coordinate matches the GeoNames source exactly', () => {
  const src = new Map(readFileSync(new URL('../data/source/geonames-IN-ADM2.txt', import.meta.url), 'utf8').trim().split(/\r?\n/).map((l) => l.split('\t')).map((r) => [Number(r[0]), r]));
  for (const d of DISTRICTS) assert.deepEqual([d.lat, d.lon], [Number(src.get(d.id)[4]), Number(src.get(d.id)[5])], d.name);
});

test('each state has at least 7 districts with different names', () => {
  const by = Map.groupBy(DISTRICTS, (d) => d.state);
  for (const [state, list] of by) {
    assert.ok(list.length >= 7, state);
    assert.equal(new Set(list.map((d) => normalise(d.name))).size, list.length, state);
  }
});

test('nothing is blank or outside the India bounding box', () => {
  for (const d of DISTRICTS) assert.ok(d.id && d.name && d.state && d.lat > 6 && d.lat < 37.6 && d.lon > 68 && d.lon < 97.5, d.name);
});
