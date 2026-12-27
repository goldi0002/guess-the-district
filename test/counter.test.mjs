import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS, ORDER } from '../js/data.js';
import { dailyId, dayNumber } from '../js/logic.js';
import { cleanReport, cleanTotals, newReport } from '../js/counter.js';
import { localDatabase } from '../server/local.mjs';
import worker, { readResult } from '../server/worker.js';

const SITE = 'https://example.test', today = dayNumber(Date.now());
const answer = DISTRICTS.find((d) => d.id === dailyId(ORDER, today));
const near = DISTRICTS.filter((d) => d.state === answer.state && d !== answer).map((d) => d.id);
const far = DISTRICTS.find((d) => d.state !== answer.state).id;
const game = (guesses, more = {}) => ({ day: today, guesses, hard: false, receipt: crypto.randomUUID(), ...more });
const setup = (more = {}) => {
  const env = { DB: localDatabase(), SITE, LEAST_PLAYERS: 1, ...more };
  const call = (path, options) => worker.fetch(new Request(`https://counter.test${path}`, options), env);
  const send = (body, origin = SITE) => call('/result', { method: 'POST', headers: { Origin: origin }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  return { env, call, send, totals: async () => (await call(`/day/${today}`)).json() };
};

test('finished games add up to the day\'s totals', async () => {
  const { send, totals } = setup();
  await send(game([answer.id]));
  await send(game([near[0], answer.id]));
  await send(game([near[0], near[1], answer.id]));
  await send(game(near.slice(1, 7)));
  await send(game([far, answer.id], { hard: true }));
  await send(game([near[0], near[2], answer.id], { hard: true }));
  assert.deepEqual(await totals(), { day: today, ready: true, played: 6, wins: [1, 2, 2, 0, 0, 0], missed: 1, first: { id: String(near[0]), n: 3 } });
});

test('the same result sent twice, even at once, counts once', async () => {
  const { send, totals } = setup(), result = game([near[0], answer.id]);
  const replies = await Promise.all([send(result), send(result)]);
  await send(result);
  assert.deepEqual(replies.map((r) => r.status), [200, 200]);
  assert.equal((await totals()).played, 1);
  assert.equal((await totals()).first.n, 1);
});

test('results no real game could have are refused', async () => {
  const bad = [
    null, {}, [], 'text', game([]), game([near[0]]), game([answer.id, near[0]]), game([...near.slice(0, 6), answer.id]),
    game([near[0], near[0], answer.id]), game([far, answer.id]), game(['nowhere', answer.id]),
    game([answer.id], { day: today + 1 }), game([answer.id], { day: today - 2 }), game([answer.id], { day: '1' }),
    game([answer.id], { receipt: 'x' }), game([answer.id], { receipt: undefined }),
  ];
  for (const result of bad) assert.equal(readResult(result, today), null, JSON.stringify(result));
  const { send, call } = setup();
  assert.equal((await send('not json')).status, 400);
  assert.equal((await send(`"${'x'.repeat(5000)}"`)).status, 400);
  assert.equal((await send(game([answer.id]), 'https://other.test')).status, 403);
  assert.equal((await call(`/day/${today + 1}`)).status, 404);
  assert.equal((await call(`/day/${today}`)).status, 200);
});

test('totals stay hidden until enough people have played', async () => {
  const { send, totals } = setup({ LEAST_PLAYERS: 2 });
  await send(game([answer.id]));
  assert.deepEqual(await totals(), { day: today, ready: false });
  await send(game([answer.id]));
  assert.equal((await totals()).played, 2);
});

test('too many results and a broken database give clear refusals', async () => {
  const busy = setup({ LIMIT: { limit: async () => ({ success: false }) } });
  assert.equal((await busy.send(game([answer.id]))).status, 429);
  const quiet = console.error;
  console.error = () => {};
  const broken = setup({ DB: { prepare() { throw new Error('daily limit reached'); } } });
  assert.equal((await broken.send(game([answer.id]))).status, 503);
  console.error = quiet;
});

test('nothing about a player is stored, and receipts are cleared', async () => {
  const { env, send } = setup(), result = game([near[0], near[1], answer.id]);
  await send(result);
  const { results } = await env.DB.prepare('SELECT * FROM counts').all();
  assert.deepEqual(results.map((r) => ({ ...r })), [
    { day: today, kind: 'first', value: String(near[0]), n: 1 }, { day: today, kind: 'normal', value: '3', n: 1 }]);
  await env.DB.prepare('INSERT INTO receipts VALUES (?, ?)').bind(today - 10, 'old').run();
  await worker.scheduled({}, env);
  assert.deepEqual((await env.DB.prepare('SELECT receipt FROM receipts').all()).results.map((r) => r.receipt), [result.receipt]);
});

test('the game makes reports the counter accepts, and ignores damaged ones', () => {
  const report = newReport(today, { guesses: [near[0], answer.id], hard: false });
  assert.ok(readResult(JSON.parse(JSON.stringify(report)), today));
  assert.equal(cleanReport(report, today), report);
  assert.equal(cleanReport(report, today + 1), report);
  for (const x of [null, 5, 'x', {}, { ...report, guesses: 1 }, { ...report, receipt: 1 }, { ...report, day: today - 5 }]) assert.equal(cleanReport(x, today), null);
});

test('the game shows only totals that make sense', () => {
  const good = { day: 3, ready: true, played: 60, wins: [10, 20, 10, 5, 5, 0], missed: 10, first: null };
  assert.equal(cleanTotals(good, 3), good);
  for (const x of [null, {}, { day: 3, ready: false }, { ...good, day: 4 }, { ...good, played: 61 }, { ...good, wins: [60] }, { ...good, missed: -1 }, { ...good, wins: ['<b>', 0, 0, 0, 0, 0] }]) assert.equal(cleanTotals(x, 3), null);
});
