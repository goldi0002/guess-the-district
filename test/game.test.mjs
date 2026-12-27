import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, restore, addGuess, status, currentStreak, search, shareText } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';

const ids = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
const play = (save, guesses, answer) => guesses.reduce((s, g) => addGuess(s, g, answer), save);

test('winning on the sixth try counts, and a seventh is ignored', () => {
  assert.equal(status(play(newSave(1), [1, 2, 3, 4, 5, 8], 8), 8), 'won');
  const lost = play(newSave(1), [1, 2, 3, 4, 5, 6, 8], 8);
  assert.equal(status(lost, 8), 'lost');
  assert.equal(lost.guesses.length, 6);
});

test('the same guess twice does not use a try', () => {
  assert.equal(play(newSave(1), [1, 1], 8).guesses.length, 1);
});

test('the streak grows daily, and a missed day or a loss ends it', () => {
  let s = play(newSave(1), [8], 8);
  assert.equal(s.streak, 1);
  s = play(restore(s, 2, ids, 7), [7], 7);
  assert.equal(s.streak, 2);
  assert.equal(currentStreak(s, 3), 2);
  assert.equal(currentStreak(s, 4), 0);
  assert.equal(play(restore(s, 4, ids, 8), [8], 8).streak, 1);
  assert.equal(play(restore(s, 3, ids, 8), [1, 2, 3, 4, 5, 6], 8).streak, 0);
});

test('a refresh keeps the game, and a new day clears the guesses', () => {
  const s = play(newSave(5), [1, 2], 8);
  assert.deepEqual(restore(JSON.parse(JSON.stringify(s)), 5, ids, 8), s);
  assert.deepEqual(restore(s, 6, ids, 8).guesses, []);
});

test('damaged saves are ignored', () => {
  for (const bad of [null, 'x', 3, [], { day: 5, guesses: 'no' }]) assert.deepEqual(restore(bad, 5, ids, 8), newSave(5));
  assert.deepEqual(restore({ day: 5, guesses: [99, 1, 1] }, 5, ids, 8).guesses, [1]);
});

test('search finds names, accents and older spellings', () => {
  const inState = (s) => DISTRICTS.filter((d) => d.state === s);
  assert.equal(search(inState('Karnataka'), 'belgau')[0].name, 'Belagavi');
  assert.equal(search(inState('Tamil Nadu'), '  MADU')[0].name, 'Madurai');
  assert.equal(search(inState('Kerala'), 'zzz').length, 0);
});

test('shared text never names a district', () => {
  for (const answer of DISTRICTS) {
    const others = DISTRICTS.filter((d) => d.state === answer.state && d !== answer);
    for (const guesses of [others.slice(0, 6), [...others.slice(0, 2), answer]]) {
      const lines = shareText({ day: 1, state: answer.state, guesses, answer, streak: 3, url: '' }).split('\n');
      assert.match(lines[0], /^Guess the District #1 [3X]\/6$/);
      assert.equal(lines[1], `Hint: ${answer.state}`);
      for (const l of lines.slice(2, -1)) assert.doesNotMatch(l, /[a-z0-9]/i);
      assert.equal(lines.length, guesses.length + 3);
    }
  }
});
