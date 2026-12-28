import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS, ORDER } from '../js/data.js';
import { dailyId, dayNumber } from '../js/logic.js';
import { cleanReport, cleanStart, cleanTotals, newReport, newStart } from '../js/counter.js';
import { localDatabase } from '../server/local.mjs';
import worker, { readResult, readStart } from '../server/worker.js';

const SITE = 'https://example.test', today = dayNumber(Date.now());
const answer = DISTRICTS.find((d) => d.id === dailyId(ORDER, today));
const near = DISTRICTS.filter((d) => d.state === answer.state && d !== answer).map((d) => d.id);
const far = DISTRICTS.find((d) => d.state !== answer.state).id;
const game = (guesses, more = {}) => ({ day: today, guesses, hard: false, receipt: crypto.randomUUID(), ...more });
const setup = (more = {}) => {
  const env = { DB: localDatabase(), SITE, LEAST_PLAYERS: 1, ...more };
  const call = (path, options) => worker.fetch(new Request(`https://counter.test${path}`, options), env);
  const send = (body, origin = SITE) => call('/result', { method: 'POST', headers: { Origin: origin }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const start = (body, origin = SITE) => call('/start', { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) });
  const started = async () => (await env.DB.prepare("SELECT value, n FROM counts WHERE kind = 'start' ORDER BY value").all()).results.map((r) => ({ ...r }));
  return { env, call, send, start, started, totals: async () => (await call(`/day/${today}`)).json() };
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

test('games started are counted once each, apart from finished games', async () => {
  const { send, start, started, totals } = setup();
  const one = newStart(today, { hard: false });
  assert.deepEqual(await (await start(one)).json(), { counted: true });
  await Promise.all([start(one), start(one)]);
  await start(newStart(today, { hard: false }));
  await start(newStart(today, { hard: true }));
  assert.deepEqual(await started(), [{ value: 'hard', n: 1 }, { value: 'normal', n: 2 }]);
  await send(game([answer.id]));
  // Starts change nothing that players see
  assert.deepEqual(await totals(), { day: today, ready: true, played: 1, wins: [1, 0, 0, 0, 0, 0], missed: 0, first: null });
});

test('a start says nothing but the day and the mode, and cannot be linked to the result', () => {
  const save = { guesses: [near[0], answer.id], hard: false }, start = newStart(today, save);
  assert.deepEqual(Object.keys(start).sort(), ['day', 'hard', 'receipt', 'sent']);
  assert.notEqual(start.receipt, newReport(today, save).receipt);
});

test('starts that make no sense are refused', async () => {
  const good = newStart(today, { hard: false });
  assert.ok(readStart(good, today));
  assert.ok(readStart({ ...good, day: today - 1 }, today) || today === 1);
  for (const x of [null, {}, [], 'x', { ...good, day: today + 1 }, { ...good, day: today - 2 }, { ...good, day: '1' }, { ...good, receipt: 'x' }, { ...good, receipt: undefined }]) assert.equal(readStart(x, today), null, JSON.stringify(x));
  const { start, started } = setup();
  assert.equal((await start({})).status, 400);
  assert.equal((await start(good, 'https://other.test')).status, 403);
  assert.deepEqual(await started(), []);
});

test('many starts from one address never block its results', async () => {
  const env = { LIMIT: { limit: async ({ key }) => ({ success: !key.startsWith('start') }) } };
  const { start, send } = setup(env);
  assert.equal((await start(newStart(today, { hard: false }))).status, 429);
  assert.equal((await send(game([answer.id]))).status, 200);
});

test('the game ignores a damaged or old saved start', () => {
  const start = newStart(today, { hard: false });
  assert.equal(cleanStart(start, today), start);
  assert.equal(cleanStart(start, today + 1), start);
  for (const x of [null, 5, 'x', {}, { ...start, receipt: 1 }, { ...start, day: today - 5 }]) assert.equal(cleanStart(x, today), null);
});
