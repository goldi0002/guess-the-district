import test from 'node:test';
import assert from 'node:assert/strict';
import { dayNumber, dailyId, msToNextDay, updateOrder } from '../js/logic.js';
import { ORDER } from '../js/data.js';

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
