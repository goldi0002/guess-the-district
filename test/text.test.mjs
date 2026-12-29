import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { TEXT as MAIN_TEXT, makeT, pickLanguage } from '../js/text.js';
import { TEXT as REVEAL_TEXT } from '../js/reveal.js';
import { TEXT as COLLECTION_TEXT } from '../js/collection.js';
import { TEXT as COUNTER_TEXT } from '../js/counter.js';
import { search, exactMatch, normalise, shareText, isNewcomer, tipStep } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';

// Every screen's words together, as the game uses them
const TEXT = Object.fromEntries(['en', 'hi'].map((l) => [l, { ...MAIN_TEXT[l], ...REVEAL_TEXT[l], ...COLLECTION_TEXT[l], ...COUNTER_TEXT[l] }]));
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const forms = (entry) => (typeof entry === 'string' ? [entry] : [entry.one, entry.other]);
const gaps = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test('both languages have the same keys, filled in with the same values', () => {
  assert.deepEqual(Object.keys(TEXT.hi).sort(), Object.keys(TEXT.en).sort());
  for (const [key, english] of Object.entries(TEXT.en)) {
    for (const text of [...forms(english), ...forms(TEXT.hi[key])]) {
      assert.ok(text?.trim(), key);
      assert.deepEqual(gaps(text), gaps(forms(english)[0]), key);
      assert.ok(!text.includes('\u2014'), `${key} has an em dash`);
    }
  }
});

test('the page starts with the same English as text.js', () => {
  const tidy = (s) => s.replace(/\s+/g, ' ').trim();
  const texts = [...html.matchAll(/data-t="([^"]+)"[^>]*>([^<]*)</g)].map((m) => [m[1], m[2]]);
  const labels = [...html.matchAll(/aria-label="([^"]*)"\s+data-t-label="([^"]+)"/g)].map((m) => [m[2], m[1]]);
  assert.equal(texts.length + labels.length, html.match(/data-t(-label)?="/g).length);
  for (const [key, shown] of [...texts, ...labels]) {
    assert.ok(key in TEXT.en, key);
    if (!gaps(TEXT.en[key]).length) assert.equal(tidy(shown), tidy(TEXT.en[key]));
  }
});

test('every text the page script asks for exists', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');
  const keys = [...app.matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]);
  assert.ok(keys.length > 15);
  for (const key of keys) assert.ok(key in TEXT.en, key);
});

test('makeT fills in values, picks one or many, and falls back to English', () => {
  const table = { en: { hi: 'Hello {who}', only: 'English', n: { one: '{n} try', other: '{n} tries' } }, hi: { hi: 'नमस्ते {who}' } };
  const t = makeT('hi', table, { en: { more: 'More' }, hi: { more: 'और' } });
  assert.equal(t('hi', { who: 'Asha' }), 'नमस्ते Asha');
  assert.equal(t('only'), 'English');
  assert.equal(t('more'), 'और');
  assert.deepEqual([0, 1, 2].map((n) => t('n', { n })), ['0 tries', '1 try', '2 tries']);
  assert.equal(makeT('en', table)('hi', {}), 'Hello {who}');
});

test('a saved language wins, and otherwise only a Hindi browser starts in Hindi', () => {
  assert.equal(pickLanguage('en', ['hi-IN']), 'en');
  assert.equal(pickLanguage('hi', ['en-IN']), 'hi');
  for (const saved of [null, undefined, 'fr', 3, {}, 'toString']) assert.equal(pickLanguage(saved, ['en-IN', 'hi-IN']), 'en');
  assert.equal(pickLanguage(null, ['hi-IN', 'en']), 'hi');
  assert.equal(pickLanguage(null, ['hi']), 'hi');
  assert.equal(pickLanguage(null, ['hil']), 'en');
  assert.equal(pickLanguage(null, undefined), 'en');
});

// Made-up places, so these tests do not depend on js/names-hi.js.
const places = [
  { id: 1, name: 'Badapur', state: 'East', aliases: ['Oldtown'] },
  { id: 2, name: 'Champagarh', state: 'East', aliases: [] },
  { id: 3, name: 'Badapur', state: 'West', aliases: [] },
];
const hindi = { NAMES_HI: { 1: 'बड़ापुर', 2: 'चंपागढ़', 3: 'बड़ापुर' }, STATES_HI: { East: 'पूरब', West: 'पश्चिम' } };

test('Hindi spellings that sound the same count as equal', () => {
  assert.equal(normalise('ड\u093c'), normalise('\u095c'));
  assert.equal(normalise('ड़ज़'), normalise('डज'));
  for (const same of ['चम्पा', 'चँपा']) assert.equal(normalise(same), normalise('चंपा'));
  assert.notEqual(normalise('कन्नड़'), normalise('कनड़'));
  assert.equal(normalise('Šri-Gañga 9'), 'sriganga');
});

test('districts can be typed in Hindi or English', () => {
  const ids = (typed) => search(places, typed, hindi).map((d) => d.id);
  assert.deepEqual(ids('बडा'), [1, 3]);
  assert.deepEqual(ids('चम्पा'), [2]);
  assert.deepEqual(ids('गढ'), [2]);
  assert.deepEqual(ids('चंपागड'), [2]); // one letter off
  assert.deepEqual(ids('champa'), [2]);
  assert.equal(exactMatch(places, 'चम्पागढ', hindi).id, 2);
  assert.equal(exactMatch(places, 'Champagarh', hindi).id, 2);
  assert.equal(exactMatch(places, 'oldtown', hindi).id, 1);
  assert.equal(exactMatch(places, 'बड़ापुर', hindi), null); // in two states
  assert.equal(exactMatch(places, 'बड़ापुर, पश्चिम', hindi).id, 3);
  assert.equal(exactMatch(places, 'Badapur, West', hindi).id, 3);
  assert.equal(exactMatch(places, 'Badapur, पश्चिम', hindi).id, 3); // a name missing in Hindi
  assert.deepEqual(search(places, 'चंपा'), []);
});

const namesFile = new URL('../js/names-hi.js', import.meta.url);
test('every district can be picked by its Hindi name', { skip: !existsSync(namesFile) && 'no js/names-hi.js yet' }, async () => {
  const names = await import(namesFile);
  for (const [state, list] of Map.groupBy(DISTRICTS, (d) => d.state)) {
    for (const d of list) {
      const name = names.NAMES_HI[d.id] ?? d.name;
      assert.equal(exactMatch(list, name, names), d, name);
      assert.equal(exactMatch(DISTRICTS, `${name}, ${names.STATES_HI[state] ?? state}`, names), d, name);
    }
  }
});

const answer = { id: 1, name: 'Badapur', lat: 20, lon: 78 }, other = { id: 2, name: 'Champagarh', lat: 21, lon: 78 };

test('the English share text is exactly as before', () => {
  const game = { day: 12, state: 'East', guesses: [other, answer], answer, streak: 3, url: 'https://example.test/' };
  assert.equal(shareText(game), 'Kaunsa Zila #12 2/6\nHint: East\n🟨🟨⬜⬜⬜ ⬇️\n🟩🟩🟩🟩🟩 🎯\n🔥 3 days in a row\nhttps://example.test/');
  assert.equal(shareText({ ...game, guesses: Array(6).fill(other), streak: 1, url: '', hard: true }),
    `Kaunsa Zila #12 X/6\nHard mode: state hidden\n${Array(6).fill('🟨🟨🟨⬜⬜ ⬇️').join('\n')}`);
});

test('the Hindi share text has the same grid and never names the district', () => {
  const t = makeT('hi', TEXT);
  const game = { day: 12, state: 'पूरब', guesses: [other, answer], answer, streak: 3, url: '' };
  const lines = shareText({ ...game, t }).split('\n'), english = shareText(game).split('\n');
  assert.deepEqual(lines.slice(2, 4), english.slice(2, 4));
  assert.match(lines[0], /#12 2\/6$/);
  assert.equal(lines[1], t('share.hint', { state: 'पूरब' }));
  for (const name of ['Badapur', 'Champagarh', 'बड़ापुर', 'चंपागढ़']) assert.ok(!lines.join().includes(name));
  assert.ok(!shareText({ ...game, t, hard: true }).includes('पूरब'));
});

test('no Hindi word is stuck to a Latin one', () => {
  for (const [key, text] of Object.entries(TEXT.hi)) {
    for (const form of forms(text)) assert.doesNotMatch(form, /[A-Za-z][\u0900-\u0963]|[\u0900-\u0963][A-Za-z]/, key);
  }
});

test('Hindi suggestions stay while a name with a nasal is being typed', () => {
  const d = { id: 1, name: 'Chandrapur', state: 'Maharashtra', aliases: [] };
  const names = { NAMES_HI: { 1: 'चंद्रपुर' }, STATES_HI: {} };
  for (const typed of ['च', 'चन', 'चन्', 'चन्द', 'चन्द्रपुर', 'चं', 'चंद']) assert.deepEqual(search([d], typed, names), [d], typed);
});

test('a newcomer is asked which district of the state it is', () => {
  const t = makeT('en', TEXT);
  assert.equal(t('guide.question', { state: 'Karnataka' }), 'Which district of Karnataka is it?');
  assert.equal(t('tip.start', { state: 'Karnataka' }), 'Tap the box and pick any district of Karnataka.');
  assert.ok(!t('guide.question-anywhere').includes('{'));
});

test('someone is a newcomer until they finish a daily game', () => {
  assert.equal(isNewcomer({ stats: { wins: [0, 0, 0, 0, 0, 0], losses: 0 } }), true);
  assert.equal(isNewcomer({ stats: { wins: [0, 0, 1, 0, 0, 0], losses: 0 } }), false);
  assert.equal(isNewcomer({ stats: { wins: [0, 0, 0, 0, 0, 0], losses: 1 } }), false);
});

test('the tips follow the guesses: how to start, how to read the clue, then what closer looks like', () => {
  assert.deepEqual([0, 1, 2, 3, 5].map(tipStep), ['start', 'clue', 'closer', 'closer', 'closer']);
  const t = makeT('en', TEXT);
  assert.equal(t('tip.clue', { name: 'Mysuru', km: '140 km', dir: 'north' }), 'The answer is 140 km north of Mysuru. Pick a district in that direction.');
});
