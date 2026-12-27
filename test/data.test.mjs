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

test('every coordinate comes straight from a source file', () => {
  const read = (p) => readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8');
  const rows = (p) => new Map(read(p).trim().split(/\r?\n/).map((l) => l.split('\t')).map((r) => [Number(r[0]), [Number(r[4]), Number(r[5])]]));
  const districts = rows('source/geonames-IN-ADM2.txt'), towns = rows('source/geonames-IN-new-towns.txt');
  const wikidata = new Map(JSON.parse(read('source/wikidata-districts.json')).map((w) => [w.q, w.points[0]]));
  const { add, useTown } = JSON.parse(read('new-districts.json'));
  const added = new Map(add.map((a) => [a.wikidata, a]));
  for (const d of DISTRICTS) {
    const a = added.get(d.id);
    const want = a ? (a.town ? towns.get(a.town) : wikidata.get(d.id)) : towns.get(useTown[d.id]) || districts.get(d.id);
    assert.deepEqual([d.lat, d.lon], want, d.name);
  }
});

test('new districts are in and retired ones are out', () => {
  const count = (state) => DISTRICTS.filter((d) => d.state === state).length;
  // Totals from igod.gov.in, 27 December 2026. Arunachal Pradesh is one short, without Bichom.
  assert.deepEqual(['Rajasthan', 'Madhya Pradesh', 'Nagaland', 'Gujarat', 'Haryana', 'Andhra Pradesh', 'Delhi', 'Ladakh', 'Arunachal Pradesh'].map(count),
    [41, 55, 17, 34, 23, 28, 13, 8, 26]);
  assert.ok(!DISTRICTS.some((d) => d.name === 'Shahdara'));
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
