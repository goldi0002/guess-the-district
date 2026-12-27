// Runs the counter on this computer, with a real SQLite database in memory in place of Cloudflare's D1.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { DISTRICTS, ORDER } from '../js/data.js';
import { dailyId, dayNumber } from '../js/logic.js';
import worker from './worker.js';

/** The small part of D1 that the worker uses. */
export function localDatabase() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('schema.sql', import.meta.url), 'utf8'));
  const prepare = (sql, values = []) => ({
    bind: (...v) => prepare(sql, v),
    all: async () => ({ results: db.prepare(sql).all(...values) }),
    run: async () => db.prepare(sql).run(...values),
    runNow: () => db.prepare(sql).run(...values),
  });
  return {
    prepare,
    async batch(list) { // without a pause inside, so two batches never mix
      db.exec('BEGIN');
      try { for (const s of list) s.runNow(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

/** Made-up players for today, to see the screen with numbers in it. */
async function addSample(db) {
  const day = dayNumber(Date.now()), answer = DISTRICTS.find((d) => d.id === dailyId(ORDER, day));
  const others = DISTRICTS.filter((d) => d.state === answer.state && d !== answer);
  const add = (kind, value, n) => db.prepare('INSERT INTO counts VALUES (?, ?, ?, ?)').bind(day, kind, value, n).run();
  for (const [i, n] of [41, 187, 302, 214, 96, 38].entries()) await add('normal', String(i + 1), n);
  await add('normal', 'X', 57);
  for (const [i, d] of others.slice(0, 5).entries()) await add('first', String(d.id), 260 - i * 45);
}

/** A handler for scripts/serve.mjs, which passes on everything under /counter. */
export async function localCounter({ sample = false, site }) {
  const DB = localDatabase();
  if (sample) await addSample(DB);
  return (request) => worker.fetch(request, { DB, SITE: site, LEAST_PLAYERS: 50 });
}
