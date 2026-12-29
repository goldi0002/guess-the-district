// Builds js/data.js and DATA_REPORT.md from the files in data/source.
// Run with: npm run build-data
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { dayNumber, distanceKm, editDistance, updateOrder } from '../js/logic.js';
import { spreadOrder } from './spread-order.mjs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const tsv = (p) => read(p).trim().split(/\r?\n/).map((l) => l.split('\t'));
const MIN_DISTRICTS = 7;

const ascii = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const tidy = (s) => ascii(s).replace(/^District\s+/i, '').replace(/\s+(District|Division)$/i, '').trim();
const key = (s) => tidy(s).toLowerCase().replace(/[^a-z]/g, '');

const states = Object.fromEntries(tsv('data/source/geonames-IN-admin1.txt').map((r) => [r[0].slice(3), r[1]]));
const corrections = JSON.parse(read('data/name-corrections.json'));
const wikidata = JSON.parse(read('data/source/wikidata-districts.json'));
const placeCheck = Object.fromEntries(JSON.parse(read('data/source/place-check.json')).map((c) => [c.k, c]));

const rows = tsv('data/source/geonames-IN-ADM2.txt').map((r) => ({
  id: Number(r[0]), raw: r[1], alt: r[3].split(','), lat: r[4] === '' ? NaN : Number(r[4]),
  lon: r[5] === '' ? NaN : Number(r[5]), code: `${r[10]}.${r[11]}`, state: states[r[10]],
}));

// Changes since the GeoNames list was made. Points come only from the source files.
const recent = JSON.parse(read('data/new-districts.json'));
const towns = new Map(tsv('data/source/geonames-IN-new-towns.txt').map((r) => [Number(r[0]), { lat: Number(r[4]), lon: Number(r[5]), name: ascii(r[1]) }]));
const retired = rows.filter((d) => recent.retire[d.id]);
if (retired.length !== Object.keys(recent.retire).length) throw new Error('Unknown retired district');
for (const d of retired) rows.splice(rows.indexOf(d), 1);
const moved = [];
for (const [id, town] of Object.entries(recent.useTown)) {
  const d = rows.find((r) => r.id === Number(id)), t = towns.get(town);
  moved.push(`${tidy(d.raw)} (${t.name})`);
  Object.assign(d, { lat: t.lat, lon: t.lon });
}
const added = recent.add.map(({ wikidata: q, state, name, town }) => {
  const label = wikidata.find((w) => w.q === q);
  if (!label || key(label.name) !== key(name)) throw new Error(`No Wikidata record for ${name}`);
  const point = town ? towns.get(town) : { lat: label.points[0][0], lon: label.points[0][1], name: `Wikidata ${q}` };
  return { id: q, raw: name, alt: [], lat: point.lat, lon: point.lon, code: q, state, from: town ? `GeoNames ${town}, ${point.name}` : point.name };
});
rows.push(...added);

const problems = { missing: [], badPoint: [], duplicates: [], outside: [] };
for (const d of rows) {
  if (!d.id || !d.raw || !d.state) problems.missing.push(`${d.raw || '(no name)'} (${d.id})`);
  if (!Number.isFinite(d.lat) || !Number.isFinite(d.lon)) problems.badPoint.push(d.raw);
}

const count = {};
for (const d of rows) count[d.state] = (count[d.state] || 0) + 1;
const used = rows.filter((d) => count[d.state] >= MIN_DISTRICTS);

// Every changed spelling needs evidence: GeoNames' own alternate names, or a
// Wikidata label that links to this GeoNames id, has a point within 60 km, or (when
// Wikidata has no point) differs from the GeoNames spelling by at most two letters.
const changes = [];
// Names that neither GeoNames nor Wikidata has yet, taken from the government's own list of districts.
const GOVERNMENT = new Map([['Maharashtra|Aurangabad', 'https://igod.gov.in/sg/MH/E042/organizations']]);
const pending = new Map(Object.entries(corrections));
for (const d of used) {
  d.name = tidy(d.raw);
  const k = `${d.state}|${d.name}`;
  if (!pending.has(k)) continue;
  const to = pending.get(k);
  pending.delete(k);
  let evidence = d.alt.some((a) => key(a) === key(to)) ? 'GeoNames alternate name' : null;
  if (!evidence) {
    const w = wikidata.find((x) => key(x.name) === key(to) && (x.geonamesId === d.id || x.points.some((p) => distanceKm(d, { lat: p[0], lon: p[1] }) < 60)
      || (!x.points.length && editDistance(key(d.name), key(to)) <= 2)));
    if (w) evidence = `Wikidata ${w.q}`;
  }
  if (!evidence && GOVERNMENT.has(k)) evidence = `Government list, ${GOVERNMENT.get(k)}`;
  if (!evidence) { console.error(`NO EVIDENCE: ${k} -> ${to}`); process.exitCode = 1; continue; }
  changes.push({ state: d.state, from: d.name, to, evidence });
  d.oldName = d.name;
  d.name = to;
}
for (const k of pending.keys()) { console.error(`UNUSED CORRECTION: ${k}`); process.exitCode = 1; }

const seenId = new Set(), seenName = new Set(), seenPoint = new Set();
for (const d of used) {
  for (const [set, v, what] of [[seenId, d.id, 'id'], [seenName, `${d.state}|${key(d.name)}`, 'name'], [seenPoint, `${d.lat},${d.lon}`, 'point']]) {
    if (set.has(v)) problems.duplicates.push(`${d.name}, ${d.state} (${what})`);
    set.add(v);
  }
  const c = placeCheck[d.code];
  if (!(d.lat > 6 && d.lat < 37.6 && d.lon > 68 && d.lon < 97.5) || !c || c.own < 1) problems.outside.push(`${d.name}, ${d.state}`);
}

// Other names people type: old names and main cities. For search only, never shown.
const searchNames = new Map(Object.entries(JSON.parse(read('data/search-names.json'))));

// A name listed there belongs to that district alone, whatever GeoNames says about its neighbours.
const claimed = new Map([...searchNames].flatMap(([k, names]) => names.map((a) => [`${k.split('|')[0]}|${key(a)}`, k])));

// Latin-script alternate spellings, for search only.
for (const d of used) {
  const taken = new Set(used.filter((o) => o !== d && o.state === d.state).map((o) => key(o.name)));
  const found = new Map();
  for (const a of [d.oldName || '', ...d.alt]) {
    if (!/^[\p{Script=Latin}\s.'-]+$/u.test(a) || !/^\p{Lu}/u.test(a) || /^[A-Z]{1,4}$/.test(a)) continue;
    if (/\b(de|di|du|of|Distretto|Distrikt|Distrito|dystrykt)\b/i.test(a)) continue;
    const k = key(a);
    const owner = claimed.get(`${d.state}|${k}`);
    if (k.length < 3 || k === key(d.name) || taken.has(k) || found.has(k) || (owner && owner !== `${d.state}|${d.name}`)) continue;
    found.set(k, tidy(a));
  }
  const extra = searchNames.get(`${d.state}|${d.name}`) || [];
  searchNames.delete(`${d.state}|${d.name}`);
  for (const a of extra) if (!found.has(key(a))) found.set(key(a), a);
  d.aliases = [...found.values()];
}

for (const k of searchNames.keys()) { console.error(`UNUSED SEARCH NAME: ${k}`); process.exitCode = 1; }

used.sort((a, b) => a.state.localeCompare(b.state) || a.name.localeCompare(b.name));

// The shuffled order is made once and then kept, so past and future days never move.
const orderFile = new URL('data/daily-order.json', root);
let order;
if (existsSync(orderFile)) {
  order = JSON.parse(readFileSync(orderFile, 'utf8'));
  const ids = used.map((d) => d.id);
  if (order.length !== ids.length || !ids.every((id) => order.includes(id))) {
    const keep = Math.max(0, dayNumber(Date.now())) + 30;
    order = updateOrder(order, ids, keep, () => randomInt(2 ** 40) / 2 ** 40);
    const states = new Map(used.map((d) => [d.id, d.state]));
    order = spreadOrder(order, (id) => states.get(id), keep);
    writeFileSync(orderFile, JSON.stringify(order) + '\n');
    console.log(`Daily order updated. The first ${keep} days did not change.`);
  }
} else {
  let s = 78376717;
  const rand = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  order = used.map((d) => d.id);
  for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
  writeFileSync(orderFile, JSON.stringify(order) + '\n');
}

const lines = used.map((d) => JSON.stringify({ id: d.id, name: d.name, state: d.state, lat: d.lat, lon: d.lon, aliases: d.aliases }));
writeFileSync(new URL('js/data.js', root), `// Generated by scripts/build-data.mjs. Do not edit by hand.
// District data from GeoNames (geonames.org), CC BY 4.0, names tidied.
export const DISTRICTS = [
${lines.join(',\n')}
];
export const ORDER = ${JSON.stringify(order)};
`);

const list = (a) => (a.length ? a.join('; ') : 'none');
const kept = Object.entries(count).filter((c) => c[1] >= MIN_DISTRICTS).sort();
const dropped = Object.entries(count).filter((c) => c[1] < MIN_DISTRICTS).sort();
const weak = used.filter((d) => placeCheck[d.code].own < 3).map((d) => `${d.name}, ${d.state} (${placeCheck[d.code].own} of 15)`);
writeFileSync(new URL('DATA_REPORT.md', root), `# District data report

Generated by \`npm run build-data\`.

- Source: GeoNames India file, https://download.geonames.org/export/dump/IN.zip (second-level divisions, ADM2)
- Licence: Creative Commons Attribution 4.0, https://creativecommons.org/licenses/by/4.0/
- Date: server copy last modified 27 December 2026
- Spelling evidence only: Wikidata (CC0), queried 27 December 2026

## Checks

| Check | Result |
|---|---|
| Districts after the changes below | ${rows.length} |
| Used (states with at least ${MIN_DISTRICTS}) | ${used.length} in ${kept.length} states and union territories |
| Missing id, name or state | ${list(problems.missing)} |
| Missing coordinates | ${list(problems.badPoint)} |
| Duplicate id, name within a state, or point | ${list(problems.duplicates)} |
| Outside India | ${list(problems.outside)} |

The outside-India check has two parts: a bounding box, and a look at the 15 populated places nearest
to each point in the full GeoNames file. At least one must belong to the same district, or the same state for districts added below. This is not a
border-polygon test. Weakest matches (fewer than 3 of 15): ${list(weak)}.

## Limits

- Bichom (Arunachal Pradesh) is missing: no openly licensed location was found for its headquarters, Napangphung.
- Delhi's districts were redrawn in December 2025. Points for its older districts are from before that.
- Each district is one point, so distances are point to point, not border to border. For added districts the point is the headquarters town, not the middle of the district, except the three in Delhi, which use the Wikidata point.

## Newer districts

The game's list was compared, state by state, with the government directory https://igod.gov.in/sg/district/states
on 27 December 2026. Apart from Bichom and different spellings, they match.

| State | Added | Point |
|---|---|---|
${added.map((d) => `| ${d.state} | ${d.raw} | ${d.from} |`).join('\n')}

- Retired: ${Object.values(recent.retire).join('; ')}.
- Moved to the headquarters town, because the old centre point no longer suits the smaller district: ${moved.join(', ')}.

## States used

${kept.map(([s, n]) => `- ${s}: ${n}`).join('\n')}

Left out: ${dropped.map(([s, n]) => `${s} (${n})`).join(', ')}.

## Changed names

Accents and the words "District" and "Division" were removed throughout. These spellings also changed:

| State | GeoNames | Game | Evidence |
|---|---|---|---|
${changes.map((c) => `| ${c.state} | ${c.from} | ${c.to} | ${c.evidence} |`).join('\n')}
`);
console.log(JSON.stringify({ total: rows.length, added: added.length, used: used.length, states: kept.length, corrected: changes.length, weak, ...problems }, null, 1));
