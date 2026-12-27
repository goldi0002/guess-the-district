import test from 'node:test';
import assert from 'node:assert/strict';
import { newSave, newStats, restore, addGuess, summary, practicePick, nearest } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';
import { TERRAINS, terrainFor, timeOfDay, paintScene } from '../js/scenes.js';

const ids = new Set([1, 2, 3, 4, 5, 6, 7, 8]);
const play = (save, guesses, answer) => guesses.reduce((s, g) => addGuess(s, g, answer), save);

test('stats count wins by number of tries, losses and best streak', () => {
  let s = play(newSave(1), [1, 8], 8);
  s = play(restore(s, 2, ids, 7), [7], 7);
  s = play(restore(s, 3, ids, 8), [1, 2, 3, 4, 5, 6], 8);
  assert.deepEqual(s.stats, { wins: [1, 1, 0, 0, 0, 0], losses: 1, best: 2 });
  assert.deepEqual(summary(s.stats), { played: 3, won: 2, percent: 67 });
  assert.equal(summary(newStats()).percent, 0);
});

test('an unfinished game is not counted, and a refresh does not count twice', () => {
  assert.equal(summary(play(newSave(1), [1, 2], 8).stats).played, 0);
  const s = play(newSave(1), [8], 8);
  const again = restore(JSON.parse(JSON.stringify(s)), 1, ids, 8);
  assert.equal(summary(addGuess(again, 1, 8).stats).played, 1);
});

test('saves from the first version keep the game and streak', () => {
  const old = { day: 4, guesses: [1, 8], streak: 3, lastWin: 4 };
  const s = restore(old, 4, ids, 8);
  assert.deepEqual([s.guesses, s.streak, s.stats.best, s.stats.wins[1]], [[1, 8], 3, 3, 1]);
  assert.equal(summary(restore(s, 4, ids, 8).stats).played, 1);
});

test('damaged stats start again', () => {
  const bad = { day: 1, guesses: [], stats: { wins: [1, -2], losses: 'x', best: 0 } };
  assert.deepEqual(restore(bad, 1, ids, 8).stats, newStats());
});

test('practice stays in the chosen state and skips avoided districts', () => {
  const avoid = DISTRICTS.filter((d) => d.state === 'Tripura').slice(1).map((d) => d.id);
  for (const random of [() => 0, () => 0.5, () => 0.999999]) {
    const d = practicePick(DISTRICTS, { state: 'Tripura', avoid, random });
    assert.equal(d.state, 'Tripura');
    assert.ok(!avoid.includes(d.id));
    assert.ok(practicePick(DISTRICTS, { random }));
  }
});

test('nearest lists other districts in order of distance', () => {
  const list = nearest(DISTRICTS, DISTRICTS[0]);
  assert.equal(list.length, 3);
  assert.ok(list.every((n) => n.district.id !== DISTRICTS[0].id));
  assert.ok(list[0].km <= list[1].km && list[1].km <= list[2].km);
});

test('the light follows the clock in India', () => {
  const at = (t) => timeOfDay(Date.parse(`2027-01-10T${t}:00+05:30`));
  assert.deepEqual(['04:59', '05:00', '06:59', '07:00', '16:59', '17:00', '18:59', '19:00', '00:00'].map(at),
    ['night', 'dawn', 'dawn', 'day', 'day', 'dusk', 'dusk', 'night', 'night']);
});

test('every state has a scene, and every scene paints with real numbers', () => {
  for (const d of DISTRICTS) assert.ok(TERRAINS.includes(terrainFor(d.state)));
  let calls = 0;
  const check = (name) => (...args) => {
    calls += 1;
    for (const a of args) assert.ok(typeof a === 'string' ? !a.includes('NaN') : Number.isFinite(a), `${name}(${args})`);
    return { addColorStop: check('addColorStop') };
  };
  const ctx = new Proxy({}, { get: (_, name) => check(name), set: (_, name, v) => { assert.ok(!String(v).includes('NaN'), name); return true; } });
  for (const terrain of TERRAINS) for (const time of ['dawn', 'day', 'dusk', 'night']) paintScene(ctx, { width: 320, height: 300, roadY: 256, stoneWidth: 218, terrain, time });
  assert.ok(calls > 10000);
});
