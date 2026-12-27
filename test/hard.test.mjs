import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, restore, addGuess, stateShown, closeness, shareText, search, exactMatch, editDistance } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';

const ids = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
const play = (save, guesses, answer) => guesses.reduce((s, g) => addGuess(s, g, answer), save);
const inState = (s) => DISTRICTS.filter((d) => d.state === s);

test('hard mode hides the state for three guesses, or until the game ends', () => {
  const hard = { ...newSave(1), hard: true };
  assert.deepEqual([[], [1], [1, 2], [1, 2, 3]].map((g) => stateShown(play(hard, g, 8), 8)), [false, false, false, true]);
  assert.equal(stateShown(play(hard, [8], 8), 8), true);
  assert.equal(stateShown(newSave(1), 8), true);
});

test('the hard mode choice survives a refresh and the next day', () => {
  const s = play({ ...newSave(1), hard: true }, [1], 8);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(s)), 1, ids, 8), s);
  assert.equal(restore(s, 2, ids, 7).hard, true);
  assert.equal(restore({ day: 1, guesses: [1] }, 1, ids, 8).hard, false);
});

test('a hard mode result does not give the state away', () => {
  const [answer, other] = inState('Kerala');
  const text = shareText({ day: 1, state: 'Kerala', answer, guesses: [other, answer], streak: 1, url: '', hard: true });
  assert.ok(!text.includes('Kerala') && text.includes('Hard mode'));
});

test('typos still find the district, but only when nothing matches directly', () => {
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(search(inState('Bihar'), 'Bhagalpr')[0].name, 'Bhagalpur');
  assert.equal(search(inState('Kerala'), 'Ernakulum')[0].name, 'Ernakulam');
  assert.equal(search(inState('Kerala'), 'xyz').length, 0);
});

test('old names and main cities find their district', () => {
  for (const [state, typed, want] of [['Kerala', 'Calicut', 'Kozhikode'], ['Kerala', 'Kochi', 'Ernakulam'], ['Tamil Nadu', 'Madras', 'Chennai'],
    ['Uttar Pradesh', 'Noida', 'Gautam Buddh Nagar'], ['Karnataka', 'Bengaluru Rural', 'Bengaluru North'], ['Karnataka', 'Ramanagara', 'Bengaluru South'],
    ['Maharashtra', 'Sambhajinagar', 'Chhatrapati Sambhajinagar'], ['Maharashtra', 'Aurangabad', 'Chhatrapati Sambhajinagar'], ['Andhra Pradesh', 'Kadapa', 'YSR Kadapa']]) {
    assert.equal(search(inState(state), typed)[0]?.name, want, typed);
  }
});

test('every district can be picked by name in its state, and by name and state in all India', () => {
  for (const d of DISTRICTS) {
    assert.equal(exactMatch(inState(d.state), d.name), d);
    assert.equal(exactMatch(DISTRICTS, `${d.name}, ${d.state}`), d);
  }
});

test('a name shared by two states is not guessed for the player', () => {
  assert.equal(exactMatch(DISTRICTS, 'Bilaspur'), null);
  assert.equal(exactMatch(inState('Himachal Pradesh'), 'Bilaspur').state, 'Himachal Pradesh');
});

test('hard mode uses wider steps for the closeness squares', () => {
  assert.deepEqual([1300, 1199, 599, 299, 99].map((km) => closeness(km, true)), [0, 1, 2, 3, 4]);
});
