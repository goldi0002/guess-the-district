import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DISTRICTS } from '../js/data.js';
import { distanceKm } from '../js/logic.js';
import { FACTS } from '../js/facts.js';
import { NAMES_HI, STATES_HI } from '../js/names-hi.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../data/${p}`, import.meta.url), 'utf8'));
const { states, towns, districts: items } = read('source/wikidata-extra.json');
const byId = new Map(DISTRICTS.map((d) => [String(d.id), d]));
const stateItems = (name) => Object.keys(states).filter((q) => !states[q].ended && [states[q].en, ...(states[q].otherEn || [])].includes(name));
const inState = Map.groupBy(DISTRICTS, (d) => d.state);
const itemsIn = new Map([...inState.keys()].map((s) => [s, Object.values(items).filter((w) => !w.ended && stateItems(s).some((q) => w.in?.includes(q)))]));
const HINDI = /^[\u0900-\u0963\u0966-\u097f]+([ -][\u0900-\u0963\u0966-\u097f]+)*$/u;
const plain = (s) => s.normalize('NFC');

// Headquarters shown under the district's own name, with the older town spelling Wikidata has.
const renamed = new Map(read('extra-corrections.json').useDistrictName.map((f) => [String(f.id), f]));
const isTown = (t, id, hq) => (renamed.has(id) ? t.en === renamed.get(id).old : t.en?.startsWith(hq.en));

test('facts and Hindi names belong to districts in the game', () => {
  for (const id of [...Object.keys(FACTS), ...Object.keys(NAMES_HI)]) assert.ok(byId.has(id), id);
  assert.ok(Object.keys(FACTS).length > 600 && Object.keys(NAMES_HI).length > 600);
});

test('all Hindi is written in Devanagari only, without the word for district', () => {
  const all = [...Object.values(NAMES_HI), ...Object.values(STATES_HI), ...Object.values(FACTS).flatMap((f) => f.hq?.hi ?? [])];
  for (const hi of all) {
    assert.match(hi, HINDI);
    assert.doesNotMatch(hi, /(^|\s)(जिला|ज़िला|जनपद)(\s|$)/u);
  }
});

test('Hindi names are different within a state and are not the name of a state', () => {
  for (const [state, list] of inState) {
    const names = list.map((d) => NAMES_HI[d.id]).filter(Boolean);
    assert.equal(new Set(names).size, names.length, state);
    for (const hi of names) assert.ok(!Object.values(STATES_HI).includes(hi), hi);
  }
});

test('every state in the game has a Hindi name', () => {
  assert.deepEqual(Object.keys(STATES_HI).sort(), [...inState.keys()].sort());
  assert.equal(new Set(Object.values(STATES_HI)).size, 29);
});

test('every fact is in the saved Wikidata records for that state', () => {
  for (const [id, { hq, pop }] of Object.entries(FACTS)) {
    const d = byId.get(id), here = itemsIn.get(d.state);
    const match = here.filter((w) =>
      (!hq || w.hq?.some((h) => isTown(towns[h.q], id, hq) && (!hq.hi || hq.hi === NAMES_HI[id] || plain(towns[h.q].hi || '').includes(hq.hi.split('-')[0]))))
      && (!pop || w.pop?.some((p) => p.date === '2011' && p.value === pop)));
    assert.ok(match.length, d.name);
  }
});

test('every Hindi name starts a Wikidata label in the same state', () => {
  for (const [id, hi] of Object.entries(NAMES_HI)) {
    const labels = itemsIn.get(byId.get(id).state).flatMap((w) => [w.hi, ...(w.hq || []).map((h) => towns[h.q].hi)]).filter(Boolean).map((s) => plain(s).replace(/\s*[-–]\s*/g, '-'));
    assert.ok(labels.some((s) => s.includes(hi)), hi);
  }
});

test('a headquarters with an old spelling uses the name of its district', () => {
  assert.equal(renamed.size, 13);
  for (const [id, { old, oldHindi }] of renamed) {
    const d = byId.get(id), { hq } = FACTS[id];
    assert.ok(d.aliases.includes(old), d.name);
    assert.equal(hq.en, d.name);
    if (NAMES_HI[id]) assert.equal(hq.hi, NAMES_HI[id]);
    if (oldHindi) assert.notEqual(hq.hi, oldHindi);
  }
});

test('numbers are plausible, and districts newer than the census have no population', () => {
  const added = new Set(read('new-districts.json').add.map((a) => a.wikidata));
  for (const [id, f] of Object.entries(FACTS)) {
    assert.ok(f.hq || f.pop, id);
    assert.ok(!('area' in f), 'areas were too uncertain to show');
    if (f.pop) assert.ok(f.popYear === 2011 && f.pop > 5000 && f.pop < 12e6, id);
    if (added.has(id)) assert.ok(!f.pop, id);
  }
});

test('headquarters are near their district', () => {
  for (const [id, { hq }] of Object.entries(FACTS)) {
    if (!hq) continue;
    const d = byId.get(id);
    const spots = Object.values(towns).filter((t) => isTown(t, id, hq)).flatMap((t) => t.points || []);
    assert.ok(spots.some(([lat, lon]) => distanceKm(d, { lat, lon }) < 150), `${d.name}: ${hq.en}`);
  }
});

test('renamed and split districts do not show old names or numbers', () => {
  const id = (name, state) => DISTRICTS.find((d) => d.name === name && (!state || d.state === state)).id;
  assert.equal(NAMES_HI[id('Prayagraj')], 'प्रयागराज');
  assert.equal(NAMES_HI[id('Ayodhya')], 'अयोध्या');
  assert.equal(NAMES_HI[id('Dharashiv')], 'धाराशिव');
  assert.equal(NAMES_HI[id('Narmadapuram')], 'नर्मदापुरम');
  assert.equal(NAMES_HI[id('Ahilyanagar')], 'अहिल्यानगर');
  for (const name of ['Sribhumi', 'Bengaluru South', 'Gurugram']) assert.equal(NAMES_HI[id(name)], undefined, name);
  // Each of these lost land to a new district after the 2011 census.
  for (const name of ['Thane', 'Jaipur', 'Jalpaiguri', 'Ghaziabad', 'Sultanpur', 'Muzaffarnagar', 'Moradabad', 'Chhindwara', 'Rewa', 'Satna', 'Tikamgarh', 'Shajapur', 'Gurdaspur', 'Sangrur', 'Ballari', 'Tirunelveli', 'Banaskantha', 'Bhiwani', 'Hisar', 'Tuensang', 'Leh', 'Kargil'])
    assert.ok(!FACTS[id(name)]?.pop, name);
});

test('a headquarters named like its district has the same Hindi spelling', () => {
  for (const d of DISTRICTS) {
    const hq = FACTS[d.id]?.hq;
    if (hq && hq.en === d.name && NAMES_HI[d.id]) assert.equal(hq.hi, NAMES_HI[d.id], d.name);
  }
});
