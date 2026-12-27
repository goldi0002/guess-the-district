import test from 'node:test';
import assert from 'node:assert/strict';
import { distanceKm, bearing, directionIndex, DIRECTIONS, closeness } from '../js/logic.js';

const p = (lat, lon) => ({ lat, lon });
const near = (got, want, tol) => assert.ok(Math.abs(got - want) <= tol, `${got} is not within ${tol} of ${want}`);
const dir = (a, b) => DIRECTIONS[directionIndex(a, b)].name;

test('distance: zero for the same point, and the same both ways', () => {
  assert.equal(distanceKm(p(20, 78), p(20, 78)), 0);
  near(distanceKm(p(10, 77), p(28, 90)), distanceKm(p(28, 90), p(10, 77)), 1e-9);
});

test('distance: known lengths', () => {
  near(distanceKm(p(0, 0), p(1, 0)), 111.19, 0.01); // one degree of latitude
  near(distanceKm(p(60, 0), p(60, 1)), 55.6, 0.05); // a degree of longitude shrinks with latitude
  near(distanceKm(p(0, 0), p(0, 180)), Math.PI * 6371, 0.01);
  near(distanceKm(p(28.6139, 77.209), p(19.076, 72.8777)), 1148, 5); // Delhi to Mumbai
});

test('bearing: the four compass points', () => {
  near(bearing(p(20, 78), p(21, 78)), 0, 1e-9);
  near(bearing(p(0, 78), p(0, 79)), 90, 1e-9);
  near(bearing(p(20, 78), p(19, 78)), 180, 1e-9);
  near(bearing(p(0, 78), p(0, 77)), 270, 1e-9);
});

test('direction: points from the guess to the answer, in all eight ways', () => {
  const c = p(0, 78);
  const want = { north: [1, 0], 'north-east': [1, 1], east: [0, 1], 'south-east': [-1, 1], south: [-1, 0], 'south-west': [-1, -1], west: [0, -1], 'north-west': [1, -1] };
  for (const [name, [dy, dx]] of Object.entries(want)) assert.equal(dir(c, p(dy, 78 + dx)), name);
});

test('direction: bearings just west of north still count as north', () => {
  const to = p(1, 77.9);
  assert.ok(bearing(p(0, 78), to) > 337.5);
  assert.equal(dir(p(0, 78), to), 'north');
});

test('direction: each name has the matching arrow', () => {
  assert.deepEqual(DIRECTIONS.map((d) => d.arrow), ['⬆️', '↗️', '➡️', '↘️', '⬇️', '↙️', '⬅️', '↖️']);
});

test('closeness: fills more squares as guesses get nearer', () => {
  assert.deepEqual([500, 400, 399, 199, 99, 49].map((km) => closeness(km)), [0, 0, 1, 2, 3, 4]);
});
