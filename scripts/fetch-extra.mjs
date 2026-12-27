// Downloads the raw facts used by scripts/build-extra.mjs and saves them, trimmed, in
// data/source/wikidata-extra.json. This is the only step that needs the internet, and it is
// only for refreshing the data. After running it, read the changes before you publish them.
// Run with: node scripts/fetch-extra.mjs (it takes a few minutes, as Wikidata limits the speed)
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const headers = { 'User-Agent': 'district-data-check/0.1' };
const wait = (s) => new Promise((done) => setTimeout(done, s * 1000));

async function getJson(url) {
  for (let tries = 0; tries < 12; tries++) {
    const r = await fetch(url, { headers });
    if (r.ok) {
      const body = await r.json();
      if (!body.error) return body;
    }
    await wait(Number(r.headers.get('retry-after')) || 10);
  }
  throw new Error(`No answer from ${url.slice(0, 80)}`);
}

async function getItems(ids) {
  const items = {};
  const todo = [...new Set(ids)];
  for (let i = 0; i < todo.length; i += 50) {
    const url = 'https://www.wikidata.org/w/api.php?action=wbgetentities&format=json&props=labels|aliases|claims'
      + `&languages=en|hi&ids=${todo.slice(i, i + 50).join('|')}`;
    Object.assign(items, (await getJson(url)).entities);
    console.log(`${Math.min(i + 50, todo.length)} of ${todo.length} items`);
    await wait(1);
  }
  return items;
}

const sparql = async (query) => (await getJson(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`)).results.bindings;
const qid = (cell) => cell.value.split('/').pop();

// Statements marked "deprecated" are known to be wrong, so they are never saved.
const claims = (item, p) => (item.claims?.[p] || []).filter((c) => c.rank !== 'deprecated' && c.mainsnak.datavalue);
const linked = (item, p) => claims(item, p).map((c) => c.mainsnak.datavalue.value.id);
const points = (item) => claims(item, 'P625').map(({ mainsnak: { datavalue: { value: v } } }) => [v.latitude, v.longitude]);
// Dates are cut to what is really known: a year alone stays "2012", not "2012-01-01".
const date = ({ time, precision }) => time.slice(1, precision >= 11 ? 11 : precision === 10 ? 8 : 5);
const dates = (item, p) => claims(item, p).map((c) => date(c.mainsnak.datavalue.value));

// One statement, with its rank, date, other qualifiers and the web addresses it cites.
function statement(c) {
  const v = c.mainsnak.datavalue.value;
  const out = v.id ? { q: v.id } : { value: Number(v.amount), unit: v.unit.split('/').pop() };
  if (c.rank === 'preferred') out.preferred = true;
  const names = { P585: 'date', P580: 'from', P582: 'until' };
  for (const [p, list] of Object.entries(c.qualifiers || {})) {
    const known = names[p] && list[0].datavalue;
    if (known) out[names[p]] = date(list[0].datavalue.value);
    else (out.otherQualifiers ||= []).push(p);
  }
  const refs = (c.references || []).flatMap((r) => r.snaks.P854 || []).map((s) => s.datavalue?.value).filter(Boolean);
  if (refs.length) out.refs = refs;
  return out;
}
const statements = (item, p) => claims(item, p).map(statement);

function names(item) {
  const out = { en: item.labels.en?.value };
  if (item.labels.hi) out.hi = item.labels.hi.value;
  const other = (item.aliases?.en || []).map((a) => a.value);
  if (other.length) out.otherEn = other;
  return out;
}
// Leaves out empty fields, to keep the file small.
const small = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && !v.length)));

const ids = JSON.parse(readFileSync(new URL('data/source/wikidata-districts.json', root), 'utf8')).map((w) => w.q);
const rawDistricts = await getItems(ids);
// States and union territories of India (Q12443800, Q467745), with their own populations.
const stateIds = (await sparql('SELECT DISTINCT ?s WHERE { VALUES ?t { wd:Q12443800 wd:Q467745 } ?s wdt:P31 ?t; wdt:P17 wd:Q668 }')).map((b) => qid(b.s));
const rawStates = await getItems(stateIds);
const states = Object.fromEntries(stateIds.map((q) => {
  const s = rawStates[q];
  return [q, small({ ...names(s), ended: dates(s, 'P576'), pop: statements(s, 'P1082') })];
}));

const townIds = [...new Set(Object.values(rawDistricts).flatMap((d) => linked(d, 'P36')))];
const rawTowns = await getItems(townIds);
// Every state and district that contains a place, however many levels up.
const inside = {};
const places = [...ids, ...townIds];
for (let i = 0; i < places.length; i += 200) {
  const values = places.slice(i, i + 200).map((q) => `wd:${q}`).join(' ');
  for (const b of await sparql(`SELECT DISTINCT ?t ?up WHERE { VALUES ?t { ${values} } ?t wdt:P131+ ?up }`)) {
    const up = qid(b.up);
    if (states[up] || rawDistricts[up]) (inside[qid(b.t)] ||= []).push(up);
  }
}
// Towns that say they are the capital of a district (P1376): a second opinion on its headquarters.
const seats = {};
for (let i = 0; i < ids.length; i += 200) {
  const values = ids.slice(i, i + 200).map((q) => `wd:${q}`).join(' ');
  for (const b of await sparql(`SELECT DISTINCT ?d ?t WHERE { VALUES ?d { ${values} } ?t wdt:P1376 ?d }`)) (seats[qid(b.d)] ||= []).push(qid(b.t));
}
const districts = Object.fromEntries(ids.map((q) => {
  const d = rawDistricts[q];
  return [q, small({
    ...names(d), geonames: claims(d, 'P1566').map((c) => Number(c.mainsnak.datavalue.value)), points: points(d), in: (inside[q] || []).sort(),
    started: dates(d, 'P571'), ended: dates(d, 'P576'),
    from: [...linked(d, 'P807'), ...linked(d, 'P1365'), ...linked(d, 'P155')], into: [...linked(d, 'P1366'), ...linked(d, 'P156')],
    borders: linked(d, 'P47'), hq: statements(d, 'P36'), seats: (seats[q] || []).sort(), pop: statements(d, 'P1082'),
  })];
}));

const towns = Object.fromEntries(townIds.map((q) => {
  const t = rawTowns[q];
  return [q, small({ ...names(t), points: points(t), in: (inside[q] || []).sort() })];
}));

const lines = (o) => Object.entries(o).map(([q, v]) => `${JSON.stringify(q)}:${JSON.stringify(v)}`).join(',\n');
const about = 'Raw facts from Wikidata (https://www.wikidata.org/), CC0 1.0. Trimmed but not corrected. Made by scripts/fetch-extra.mjs.';
writeFileSync(new URL('data/source/wikidata-extra.json', root), `{
"about":${JSON.stringify(about)},
"licence":"https://creativecommons.org/publicdomain/zero/1.0/",
"retrieved":${JSON.stringify(new Date().toISOString().slice(0, 10))},
"states":{
${lines(states)}
},
"towns":{
${lines(towns)}
},
"districts":{
${lines(districts)}
}
}
`);
console.log(`${ids.length} districts, ${townIds.length} headquarters, ${stateIds.length} states`);
