import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, dailyId, msToNextDay, updateOrder } from '../js/logic.js';
import { DISTRICTS, ORDER } from '../js/data.js';
import { GAP, spreadOrder } from '../scripts/spread-order.mjs';

const at = (s) => Date.parse(s);

test('the first day is 27 December 2026 in India', () => {
  assert.equal(dayNumber(at('2026-12-27T00:00:00+05:30')), 1);
  assert.equal(dayNumber(at('2026-12-27T23:59:59.999+05:30')), 1);
});

test('the day changes at midnight India time, not UTC', () => {
  assert.equal(dayNumber(at('2026-12-27T18:29:59.999Z')), 1);
  assert.equal(dayNumber(at('2026-12-27T18:30:00.000Z')), 2);
  assert.equal(dayNumber(at('2026-12-28T00:00:00Z')), 2);
});

test('the day keeps counting across months and leap years', () => {
  assert.equal(dayNumber(at('2027-01-01T00:00:00+05:30')), 6);
  assert.equal(dayNumber(at('2028-03-01T12:00:00+05:30')) - dayNumber(at('2028-02-28T12:00:00+05:30')), 2);
});

test('the countdown runs to India midnight', () => {
  assert.equal(msToNextDay(at('2026-12-27T23:59:59+05:30')), 1000);
  assert.equal(msToNextDay(at('2026-12-28T00:00:00+05:30')), 86400000);
});

test('no district repeats until every one is used, then the order starts again', () => {
  const picks = ORDER.map((_, i) => dailyId(ORDER, i + 1));
  assert.equal(new Set(picks).size, ORDER.length);
  assert.equal(dailyId(ORDER, ORDER.length + 1), dailyId(ORDER, 1));
  assert.equal(dailyId(ORDER, 1), ORDER[0]);
});

test('a clock set before the first day still gives a district', () => {
  for (const day of [0, -1, -5000]) assert.ok(ORDER.includes(dailyId(ORDER, day)));
});

test('adding districts leaves the coming days alone and still uses each one once', () => {
  const old = [1, 2, 3, 4, 5, 6];
  for (const random of [() => 0, () => 0.5, () => 0.999]) {
    const next = updateOrder(old, [1, 2, 3, 4, 6, 7, 8], 3, random);
    assert.deepEqual(next.slice(0, 3), [1, 2, 3]);
    assert.deepEqual([...next].sort(), [1, 2, 3, 4, 6, 7, 8]);
  }
  assert.throws(() => updateOrder(old, [1, 3, 4], 3));
});

test('the first weeks are mostly in states with few districts, for new players', () => {
  const states = DISTRICTS.map((d) => d.state), stateOn = (day) => DISTRICTS.find((d) => d.id === dailyId(ORDER, day)).state;
  const sizes = Array.from({ length: 14 }, (_, i) => states.filter((s) => s === stateOn(i + 4)).length);
  assert.ok(sizes.filter((n) => n < 25).length >= 12, String(sizes));
});

test('from day 4 on, a state never comes up twice within a week', () => {
  const states = new Map(DISTRICTS.map((d) => [d.id, d.state]));
  for (let day = 4; day <= ORDER.length; day++) {
    const near = Array.from({ length: GAP }, (_, i) => states.get(dailyId(ORDER, day - 1 - i)));
    assert.ok(!near.includes(states.get(dailyId(ORDER, day))), `day ${day}`);
  }
  // The order then starts again: the last days must not clash with the first ones either.
  for (let day = 1; day <= GAP; day++) {
    const last = ORDER.slice(ORDER.length - GAP + day - 1).map((id) => states.get(id));
    assert.ok(!last.includes(states.get(ORDER[day - 1])), `day ${day} after the restart`);
  }
});

test('spreading states out keeps the coming days and every district', () => {
  const order = Array.from({ length: 70 }, (_, i) => i);
  const next = spreadOrder(order, (id) => id % 10, 8);
  assert.deepEqual(next.slice(0, 8), order.slice(0, 8));
  assert.deepEqual([...next].sort((a, b) => a - b), order);
});
