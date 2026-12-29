import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS } from '../js/data.js';
import { exactMatch, guessFor, search, shortlist } from '../js/logic.js';
import { NAMES_HI, STATES_HI } from '../js/names-hi.js';

const hindi = { NAMES_HI, STATES_HI };
const states = [...new Set(DISTRICTS.map((d) => d.state))];
const where = (text, pool = DISTRICTS) => {
  const d = exactMatch(pool, text);
  return d && `${d.name}, ${d.state}`;
};

test('when the state is known, every one of its districts is on the pick list', () => {
  for (const state of states) {
    const inState = DISTRICTS.filter((d) => d.state === state);
    for (const names of [undefined, hindi]) {
      assert.equal(shortlist(search(inState, '', names), true).length, inState.length, state);
    }
  }
});

test('while the state is hidden the pick list stays short', () => {
  assert.equal(shortlist(search(DISTRICTS, 'a'), false).length, 60);
});

test('typing Bengaluru guesses the city', () => {
  const karnataka = DISTRICTS.filter((d) => d.state === 'Karnataka');
  for (const pool of [karnataka, DISTRICTS]) {
    assert.equal(where('Bengaluru', pool), 'Bengaluru Urban, Karnataka');
    assert.equal(where('Bengaluru Rural', pool), 'Bengaluru North, Karnataka');
  }
});

test('across states, a name that could mean two districts picks neither', () => {
  for (const name of ['Aurangabad', 'Bijapur', 'Raigarh']) assert.equal(where(name), null, name);
});

test('the state after the name, or a known state, settles it', () => {
  assert.equal(where('Aurangabad Bihar'), 'Aurangabad, Bihar');
  assert.equal(where('Aurangabad, Maharashtra'), 'Chhatrapati Sambhajinagar, Maharashtra');
  assert.equal(where('Aurangabad', DISTRICTS.filter((d) => d.state === 'Maharashtra')), 'Chhatrapati Sambhajinagar, Maharashtra');
  assert.equal(where('Aurangabad', DISTRICTS.filter((d) => d.state === 'Bihar')), 'Aurangabad, Bihar');
});

test('part of a name that fits one district only is accepted', () => {
  const himachal = DISTRICTS.filter((d) => d.state === 'Himachal Pradesh');
  assert.equal(guessFor(himachal, 'kull')?.name, 'Kullu');
  assert.equal(guessFor(DISTRICTS, 'varana')?.name, 'Varanasi');
});

test('part of a name that could be several districts, or too little of one, picks nothing', () => {
  const himachal = DISTRICTS.filter((d) => d.state === 'Himachal Pradesh');
  for (const text of ['pur', 'ku', 'zzzz', '']) assert.equal(guessFor(himachal, text), null, text);
  for (const text of ['Aurangabad', 'Bijapur', 'Raigarh', 'Auranga']) assert.equal(guessFor(DISTRICTS, text), null, text);
});

test('a misspelling is not turned into a guess', () => {
  assert.equal(guessFor(DISTRICTS, 'Varanashi'), null);
});
