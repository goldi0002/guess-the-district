// Builds js/facts.js, js/names-hi.js and EXTRA_DATA_REPORT.md from data/source/wikidata-extra.json.
// It works offline. Run it after npm run build-data: node scripts/build-extra.mjs
// The rule everywhere: a fact that is missing, unclear or possibly out of date is left out and listed in the report.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { distanceKm, editDistance } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const source = JSON.parse(read('data/source/wikidata-extra.json'));
const { states, towns, districts: items } = source;
const fixes = existsSync(new URL('data/extra-corrections.json', root)) ? JSON.parse(read('data/extra-corrections.json')) : {};
const used = new Set();

const ascii = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const key = (s = '') => ascii(s).toLowerCase().replace(/\bdistrict\b/g, '').replace(/[^a-z]/g, '');
const sum = (list) => list.reduce((a, b) => a + b, 0);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const at = ([lat, lon]) => ({ lat, lon });

// ---- Match each game district and state to one Wikidata item ----

const stateNames = [...new Set(DISTRICTS.map((d) => d.state))];
const stateItem = {};
for (const name of stateNames) {
  // Old states such as "East Punjab" share names with today's, so anything that has ended is skipped.
  const found = Object.keys(states).filter((q) => !states[q].ended && [states[q].en, ...(states[q].otherEn || [])].some((n) => key(n) === key(name)));
  if (found.length !== 1) throw new Error(`No single Wikidata item for the state ${name}: ${found}`);
  [stateItem[name]] = found;
}

const live = Object.keys(items).filter((q) => !items[q].ended);
const itemOf = new Map();
for (const d of DISTRICTS) {
  const here = live.filter((q) => items[q].in?.includes(stateItem[d.state]));
  const tries = [
    here.filter((q) => q === d.id),
    here.filter((q) => key(items[q].en) === key(d.name)),
    here.filter((q) => items[q].geonames?.includes(d.id)),
    here.filter((q) => (items[q].otherEn || []).some((n) => key(n) === key(d.name))),
  ];
  const found = tries.find((t) => t.length);
  if (found?.length !== 1) throw new Error(`No single Wikidata item for ${d.name}, ${d.state}: ${found}`);
  itemOf.set(d, found[0]);
}
if (new Set(itemOf.values()).size !== DISTRICTS.length) throw new Error('Two districts share a Wikidata item');
const gameOf = new Map([...itemOf].map(([d, q]) => [q, d]));
const farMatches = DISTRICTS.filter((d) => items[itemOf.get(d)].points && Math.min(...items[itemOf.get(d)].points.map((p) => distanceKm(d, at(p)))) > 100);

// ---- Which districts may have changed shape? ----

// The 2011 census list on Wikidata shows which districts existed then. A few census figures cite another
// page; they count when the item also has a 2001 figure or says how the count was made (P459).
const census = (q) => (items[q].pop || []).filter((p) => p.date === '2011' && p.refs?.some((r) => r.includes('DDW_PCA0000_2011')));
const figures2011 = (q) => census(q).length ? census(q) : (items[q].pop || []).filter((p) => p.date === '2011');
const startedAfter = (q, year) => (items[q].started || []).some((s) => s >= year);
const inCensus = (q) => !startedAfter(q, '2011') && (census(q).length > 0
  || figures2011(q).some((p) => p.otherQualifiers?.includes('P459')) || (figures2011(q).length > 0 && items[q].pop.some((p) => p.date === '2001')));

const place = (q) => gameOf.get(q) || (items[q].points && at(items[q].points[0]));
const stateOf = (q) => Object.values(stateItem).find((s) => items[q].in?.includes(s));
const all = Object.keys(items).filter(stateOf);
const linked = (a, b) => ['borders', 'from', 'into'].some((k) => items[a][k]?.includes(b) || items[b][k]?.includes(a));

// How far apart neighbours can be, compared with the usual gap between districts around them. Bordering pairs on
// Wikidata set the limit: 99 in 100 are closer than this. A fixed distance would not suit both Rajasthan and Uttar Pradesh.
const nearest = new Map(DISTRICTS.map((d) => [d, DISTRICTS.filter((o) => o !== d).map((o) => distanceKm(d, o)).sort((a, b) => a - b).slice(0, 4)]));
const usualGap = (p) => (nearest.has(p) ? sum(nearest.get(p)) : sum(DISTRICTS.map((o) => distanceKm(p, o)).sort((a, b) => a - b).slice(0, 4))) / 4;
const gaps = new Map(all.filter(place).map((q) => [q, usualGap(place(q))]));
const apart = (a, b) => distanceKm(place(a), place(b)) / Math.max(gaps.get(a), gaps.get(b));
const pairs = all.filter((q) => gameOf.has(q)).flatMap((q) => (items[q].borders || []).filter((b) => gameOf.has(b) && stateOf(b) === stateOf(q)).map((b) => apart(q, b)));
const NEAR = [...pairs].sort((a, b) => a - b)[Math.floor(pairs.length * 0.99)];

// Wikidata rarely says which district a new one was cut from. So any district that borders a changed one
// in the same state, or is close enough to it, counts as changed too.
function touchedBy(changed) {
  const out = new Map();
  for (const q of all) {
    const near = changed.find((c) => stateOf(c) === stateOf(q) && (c === q || linked(c, q) || (place(c) && place(q) && apart(c, q) <= NEAR)));
    if (near) out.set(q, near);
  }
  return out;
}
const endedAfter = (q, year) => (items[q].ended || []).some((e) => e >= year);
const old = (q) => items[q].ended && !endedAfter(q, '2011');
// Not in the game, never ended and no start date: a planned district. The game's list matches the government's, so these
// have changed nothing yet.
const planned = (q) => !gameOf.has(q) && !items[q].ended && !items[q].started;
const changedSince2011 = all.filter((q) => !old(q) && !planned(q) && (!inCensus(q) || endedAfter(q, '2011')));
const touched2011 = touchedBy(changedSince2011);

// ---- Facts ----

const left = { hq: [], pop: [], hi: [], hqHi: [] };
const skip = (what, d, why) => { left[what].push({ d, why }); };
const banned = (what, d) => {
  const f = fixes.leaveOut?.find((x) => (x.id === d.id || x.state === d.state) && x.what === what);
  if (f) { used.add(f); skip(what, d, f.why); }
  return Boolean(f);
};
// One clear value: the preferred statement if there is one, else the only one.
const single = (list) => { const best = list.filter((x) => x.preferred); return best.length === 1 ? best[0] : list.length === 1 ? list[0] : null; };

function findPop(d, q) {
  if (banned('pop', d)) return;
  const list = figures2011(q);
  if (!list.length) return skip('pop', d, 'no 2011 census figure');
  if (!inCensus(q)) return skip('pop', d, 'the district is newer than the 2011 census');
  if (touched2011.has(q)) return skip('pop', d, 'districts in this part of the state changed since the 2011 census');
  const p = single(list);
  if (!p) return skip('pop', d, 'several 2011 figures');
  return p.value;
}

// ---- Hindi ----

const DISTRICT_WORDS = ['जिला', 'ज़िला', 'जिले', 'ज़िले', 'जिल्ला', 'जिल्हा', 'जनपद'].map((w) => w.normalize('NFC'));
function tidyHi(s = '') {
  const plain = s.normalize('NFC').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/\(.*?\)/g, ' ').replace(/,.*$/, '').replace(/[–—]/g, '-');
  return plain.split(/\s+/).filter((w) => w && !DISTRICT_WORDS.includes(w)).join(' ').replace(/\s*-\s*/g, '-');
}
const isHindi = (s) => /^[\u0900-\u0963\u0966-\u097f]+([ -][\u0900-\u0963\u0966-\u097f]+)*$/u.test(s);

// A rough check that two names sound alike. Words with a meaning (north, hills) are swapped for the English word,
// then both names are cut down to groups of similar consonants.
const WORDS = { पूर्वी: 'east', पूर्व: 'east', पूरब: 'east', पश्चिमी: 'west', पश्चिम: 'west', उत्तरी: 'north', उत्तर: 'north', दक्षिणी: 'south', दक्षिण: 'south', मध्य: 'central', केन्द्रीय: 'central', नई: 'new', नयी: 'new', पुरानी: 'old', ऊपरी: 'upper', उपरी: 'upper', उपनगरीय: 'suburban', उपनगर: 'suburban', अपर: 'upper', निचला: 'lower', निचली: 'lower', लोअर: 'lower', पर्वतीय: 'hills', हिल्स: 'hills', पहाड़ियाँ: 'hills', पहाड़ी: 'hills', घाटी: 'valley', ग्रामीण: 'rural', शहरी: 'urban', और: 'and', व: 'and', एवं: 'and', बाहरी: 'outer', शहर: 'city', महानगर: 'metropolitan' };
const ENGLISH = { purba: 'east', purbi: 'east', paschim: 'west', pashchim: 'west', uttar: 'north', uttara: 'north', dakshin: 'south', dakshina: 'south' };
const LETTERS = { क: 'k', ख: 'k', ग: 'k', घ: 'k', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 't', ढ: 't', ण: 'n', त: 't', थ: 't', द: 't', ध: 't', न: 'n', प: 'p', फ: 'p', ब: 'p', भ: 'p', म: 'n', य: '', र: 'r', ल: 'l', ळ: 'l', व: '', श: 's', ष: 's', स: 's', ह: '', 'ं': 'n', 'ँ': 'n', 'ॉ': '', 'ृ': 'r', ऋ: 'r' };
const squash = (s) => s.replace(/(.)\1+/g, '$1');
// "v" and "w" are left out because they often stand for a vowel (Deoria, देवरिया). C stands for "ch".
const soundEn = (s) => squash(ascii(s).toLowerCase().replace(/t?ch+/g, 'C').replace(/sh/g, 's').replace(/ph/g, 'p').replace(/[qgkxc]/g, 'k').replace(/C/g, 'c').replace(/z/g, 'j').replace(/[bf]/g, 'p').replace(/d/g, 't').replace(/m/g, 'n').replace(/[^kcjtnprls]/g, ''));
// ड and ढ are written with or without a dot, and in English as "d" or "r", so both readings are tried.
const soundHi = (s, flap) => squash([...s.normalize('NFD').replace(/[डढ]\u093c?/g, flap)].map((c) => LETTERS[c] ?? '').join(''));
const difference = (en, hi) => Math.min(...['ड', 'र'].map((flap) => gap(en, hi, flap)));
function gap(en, hi, flap) {
  const a = { words: [], sound: '' }, b = { words: [], sound: '' };
  for (const w of ascii(en).toLowerCase().split(/[^a-z0-9]+/)) { const e = ENGLISH[w] || w; if (Object.values(WORDS).includes(e)) a.words.push(e); else a.sound += soundEn(w); }
  for (const w of hi.split(/[ -]/)) { if (WORDS[w]) b.words.push(WORDS[w]); else b.sound += soundHi(w, flap); }
  const other = (x) => x.filter((w) => w !== 'and').sort().join();
  return (editDistance(squash(a.sound), squash(b.sound)) + (other(a.words) === other(b.words) ? 0 : 2)) / Math.max(2, a.sound.length + a.words.length, b.sound.length + b.words.length);
}
const TOO_DIFFERENT = 0.4, DOUBTFUL = 0.3;

// The headquarters is the same place as the district, under an older spelling, so the game's own spelling is used.
// The old spelling must be one of the district's other names in the game. That shows it is the same name.
function sameTown(d, t, fix) {
  if (t.en !== fix.old || !d.aliases.includes(fix.old)) throw new Error(`${fix.old} is not another name of ${d.name}`);
  if (fix.oldHindi && tidyHi(t.hi) !== fix.oldHindi) throw new Error(`Check the old Hindi name of ${d.name}`);
  used.add(fix);
  if (!fix.oldHindi) return { en: d.name, hi: tidyHi(t.hi) };
  skip('hqHi', d, `${d.name}: ${fix.oldHindi} is the old name, ${fix.old}`);
  return { en: d.name };
}

function findHq(d, q) {
  if (banned('hq', d)) return;
  const list = (items[q].hq || []).filter((h) => !h.until);
  if (!list.length) return skip('hq', d, 'none on Wikidata');
  const h = single(list);
  if (!h) return skip('hq', d, `several on Wikidata: ${list.map((x) => towns[x.q].en || x.q).join(', ')}`);
  const t = towns[h.q];
  const seats = items[q].seats || [];
  if (seats.length && !seats.includes(h.q)) return skip('hq', d, `Wikidata names another town as the capital of the district, not ${t.en}`);
  const others = [...gameOf.keys()].filter((o) => o !== q && stateOf(o) === stateOf(q) && items[o].hq?.some((x) => x.q === h.q && !x.until)).map((o) => gameOf.get(o).name);
  if (!t.en || items[h.q]) return skip('hq', d, 'no usable town name');
  if (/\b(district|taluk|taluka|tehsil|block|mandal|division|subdivision)\b/i.test(t.en)) return skip('hq', d, `"${t.en}" is not a town`);
  if (others.length && key(t.en) !== key(d.name)) return skip('hq', d, `${t.en} is also given for ${others.join(', ')}`);
  if (!t.in?.includes(stateItem[d.state])) return skip('hq', d, `Wikidata does not place ${t.en} in ${d.state}`);
  if (!t.points) return skip('hq', d, `no location for ${t.en}`);
  const inside = t.in.includes(q);
  const elsewhere = t.in.filter((x) => gameOf.has(x) && x !== q);
  const km = Math.min(...t.points.map((p) => distanceKm(d, at(p))));
  const closer = DISTRICTS.filter((o) => o !== d && o.state === d.state && distanceKm(o, at(t.points[0])) < km - 5).map((o) => o.name);
  if (km > (inside ? 150 : 80)) return skip('hq', d, `${t.en} is ${Math.round(km)} km from the district's point`);
  // For a newer district, Wikidata often still places the town in the district it was cut from.
  if (!inside && elsewhere.length && inCensus(q) && !startedAfter(q, '2001')) return skip('hq', d, `Wikidata places ${t.en} in ${elsewhere.map((x) => gameOf.get(x).name).join(', ')}`);
  if (!inside && closer.length) return skip('hq', d, `${t.en} is closer to ${closer.slice(0, 2).join(', ')}`);
  const same = fixes.useDistrictName?.find((x) => x.id === d.id);
  if (same) return sameTown(d, t, same);
  const hq = { en: t.en.replace(/\s*\(.*\)$/, '').replace(`, ${d.state}`, '') };
  const hi = tidyHi(t.hi);
  if (banned('hqHi', d)) return hq;
  if (!t.hi) skip('hqHi', d, `${hq.en}: none on Wikidata`);
  else if (!isHindi(hi)) skip('hqHi', d, `${hq.en}: "${t.hi}" is not only Devanagari`);
  else if (difference(hq.en, hi) > DOUBTFUL) skip('hqHi', d, `${hq.en}: ${hi} does not sound alike`);
  else hq.hi = hi;
  return hq;
}

const STATES_HI = {};
for (const name of [...stateNames].sort()) {
  // Wikidata's Delhi label is "National Capital Territory of Delhi"; the game says just "Delhi".
  STATES_HI[name] = tidyHi(states[stateItem[name]].hi).replace(/^राष्ट्रीय राजधानी क्षेत्र /, '');
}
const geonamesHi = new Map(read('data/source/geonames-IN-ADM2.txt').trim().split(/\r?\n/).map((l) => l.split('\t')).map((r) => [Number(r[0]), new Set(r[3].split(',').map(tidyHi))]));

const oldNames = JSON.parse(read('data/name-corrections.json'));
function hindiProblem(d, hi) {
  if (!hi) return 'no Hindi name on Wikidata';
  if (!isHindi(hi)) return `"${hi}" is not only Devanagari`;
  if (Object.values(STATES_HI).includes(hi) && !stateNames.includes(d.name)) return `"${hi}" is the name of a state`;
  const diff = difference(d.name, hi);
  // A name that fits an old or other name much better was probably not updated when the district was renamed.
  const others = [...d.aliases, ...(items[itemOf.get(d)].otherEn || []), ...(items[itemOf.get(d)].hq || []).map((h) => towns[h.q].en || ''), ...Object.keys(oldNames).filter((k) => oldNames[k] === d.name && k.startsWith(`${d.state}|`)).map((k) => k.split('|')[1])];
  const better = others.find((n) => key(n) && difference(n, hi) < diff - 0.14);
  if (diff > 0.19 && better) return `"${hi}" fits the other name ${better} better`;
  if (diff > TOO_DIFFERENT) return `"${hi}" does not sound like the English name`;
  return null;
}

const facts = new Map(), hindi = new Map(), doubtful = [];
for (const d of DISTRICTS) {
  const q = itemOf.get(d);
  const fact = { hq: findHq(d, q), pop: findPop(d, q) };
  if (fact.pop) fact.popYear = 2011;
  if (fact.hq || fact.pop) facts.set(d.id, JSON.parse(JSON.stringify(fact)));

  if (banned('hi', d)) continue;
  // The headquarters' Hindi name may stand in when both places have the very same English name.
  const t = towns[single((items[q].hq || []).filter((h) => !h.until))?.q];
  const choices = [{ hi: tidyHi(items[q].hi), from: 'district' }];
  if (t?.hi && t.en && key(t.en.replace(`, ${d.state}`, '')) === key(d.name)) choices.push({ hi: tidyHi(t.hi), from: 'headquarters' });
  const checked = choices.map((c) => ({ ...c, diff: c.hi ? difference(d.name, c.hi) : 1, why: hindiProblem(d, c.hi) }));
  const swap = fixes.useTownHindi?.find((x) => x.id === d.id);
  if (swap) { used.add(swap); if (checked[1]?.why !== null) throw new Error(`No usable town name for ${d.name}`); checked.shift(); }
  const good = checked.filter((c) => !c.why);
  if (!good.length) { skip('hi', d, checked[0].why); continue; }
  const { hi, from, diff } = good.find((c) => c.diff <= DOUBTFUL) || good[0];
  hindi.set(d.id, hi);
  if (diff > DOUBTFUL || from !== 'district') doubtful.push({ d, hi, from: swap ? 'headquarters, chosen by hand' : from, also: geonamesHi.get(d.id)?.has(hi) });
}
for (const [id, hi] of [...hindi]) {
  const d = DISTRICTS.find((x) => x.id === id);
  const same = DISTRICTS.filter((o) => o !== d && o.state === d.state && hindi.get(o.id) === hi);
  if (same.length) { for (const x of [d, ...same]) { hindi.delete(x.id); skip('hi', x, `"${hi}" is given to two districts in the state`); } }
}
// A headquarters with the same name as its district is spelled the same way in Hindi too.
for (const d of DISTRICTS) {
  const hq = facts.get(d.id)?.hq;
  if (hq && hindi.has(d.id) && key(hq.en) === key(d.name)) hq.hi = hindi.get(d.id);
}
for (const f of [...(fixes.leaveOut || []), ...(fixes.useTownHindi || []), ...(fixes.useDistrictName || [])]) if (!used.has(f)) throw new Error(`Unused correction: ${f.name || f.state}`);

// ---- Write the modules ----

const line = ([id, v]) => `${JSON.stringify(String(id))}:${JSON.stringify(v)}`;
const head = `// Generated by scripts/build-extra.mjs. Do not edit by hand.\n// From Wikidata (wikidata.org), CC0, retrieved ${source.retrieved}. See EXTRA_DATA_REPORT.md.\n`;
writeFileSync(new URL('js/facts.js', root), `${head}// hq: headquarters. pop: people in the 2011 census. A missing field means it was not certain enough.
export const FACTS = {
${[...facts].map(line).join(',\n')}
};
`);
writeFileSync(new URL('js/names-hi.js', root), `${head}// A district that is not here has no certain Hindi name, so the game shows the English one.
export const NAMES_HI = {
${[...hindi].map(line).join(',\n')}
};
export const STATES_HI = {
${Object.entries(STATES_HI).map(line).join(',\n')}
};
`);

// ---- Write the report ----

const label = (d) => `${d.name} (${d.state})`;
const total = DISTRICTS.length;
const have = (k) => [...facts.values()].filter((f) => f[k]).length;
const reasons = (what) => {
  const groups = Map.groupBy(left[what], (x) => x.why);
  // Reasons shared by many districts are listed first, then the one-off ones.
  return [...groups].sort((a, b) => b[1].length - a[1].length).map(([why, list]) => `- ${why} (${list.length}): ${list.map((x) => label(x.d)).join(', ')}`).join('\n');
};
const censusRows = Object.entries(stateItem).map(([name, s]) => {
  const people = sum(all.filter((q) => stateOf(q) === s && inCensus(q)).map((q) => single(figures2011(q)).value));
  return { name, people, same: (states[s].pop || []).some((p) => p.date === '2011' && p.value === people) };
});
const twoLabels = DISTRICTS.flatMap((d) => {
  const hi = hindi.get(d.id), h = facts.get(d.id)?.hq;
  return h?.hi && hi && key(h.en) === key(d.name) && h.hi !== hi ? [`| ${d.name} | ${d.state} | ${hi} | ${h.hi} |`] : [];
});
writeFileSync(new URL('EXTRA_DATA_REPORT.md', root), `# Extra data report

Generated by \`node scripts/build-extra.mjs\`. It covers \`js/facts.js\` and \`js/names-hi.js\`.

- Source: Wikidata, https://www.wikidata.org/
- Licence: CC0 1.0, https://creativecommons.org/publicdomain/zero/1.0/
- Retrieved: ${source.retrieved}, saved in \`data/source/wikidata-extra.json\`
- Hand decisions, with reasons: \`data/extra-corrections.json\`

To rebuild offline: \`node scripts/build-extra.mjs\`. To download fresh data first: \`node scripts/fetch-extra.mjs\`.

## Counts

| | Included | Left out |
|---|---|---|
| Headquarters | ${have('hq')} | ${total - have('hq')} |
| Headquarters with a Hindi name | ${[...facts.values()].filter((f) => f.hq?.hi).length} | ${[...facts.values()].filter((f) => f.hq && !f.hq.hi).length} |
| Population, 2011 census | ${have('pop')} | ${total - have('pop')} |
| Hindi district name | ${hindi.size} | ${total - hindi.size} |
| Hindi state name | ${Object.keys(STATES_HI).length} | 0 |

## How the facts were checked

- Each district matches exactly one Wikidata item, in the same state, and no item is used twice.
- Population is the 2011 census figure only. The district figures add up exactly to the state's own 2011 figure in Wikidata for ${censusRows.filter((r) => r.same).length} of ${censusRows.length} states. The others have no 2011 state figure there, or a slightly different one: ${censusRows.filter((r) => !r.same).map((r) => r.name).join(', ')}.
- Many districts were split after 2011, and Wikidata rarely says which one a new district came from. So a district loses its population if it borders a district created or ended since 2011 in the same state, or lies within ${NEAR.toFixed(1)} times the usual gap between districts there. 99 in 100 bordering pairs are closer than that.
- A headquarters must be in the right state, near the district's point, not shared with another district, and must not contradict the town's own "capital of" statement.
- Hindi names are the Wikidata labels without the word for district. They must be all Devanagari, unique in their state, and sound like the current English name and not like an old one.

## Limits

- A boundary change that made no new district would not show up in these checks.
- For ${(fixes.useDistrictName || []).length} headquarters, Wikidata has an older spelling of the district's own name, such as Belgaum for Belagavi. They use the game's spelling: ${(fixes.useDistrictName || []).map((f) => f.name).join('; ')}.
- The sound check is rough. It finds wrong names, not small spelling mistakes. A Hindi reader should look at the lists below.

## Hindi names for a person to check

Taken from the headquarters town because it has the same English name, or a weak match in the sound check:

| District | State | Hindi name used | Where from |
|---|---|---|---|
${doubtful.map((x) => `| ${x.d.name} | ${x.d.state} | ${x.hi} | ${x.from}${x.also ? ', also in GeoNames' : ''} |`).join('\n')}

Wikidata spells the district and its town differently, though the English name is the same:

| District | State | District name used | Town name used |
|---|---|---|---|
${twoLabels.join('\n')}

## Left out: Hindi district names

${reasons('hi')}

## Left out: headquarters

${reasons('hq')}

## Left out: Hindi names of headquarters (the English name is still given)

${reasons('hqHi')}

## Left out: population

${reasons('pop')}
`);
console.log(JSON.stringify({ hq: have('hq'), pop: have('pop'), hindi: hindi.size, states: Object.keys(STATES_HI).length }));
