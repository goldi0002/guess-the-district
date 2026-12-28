// The daily results counter: a small Cloudflare Worker with a D1 database.
//   POST /result  { day, guesses: [ids], hard, receipt }  counts one finished game and returns the day's totals
//   POST /start   { day, hard, receipt }                  counts one game begun. Only the maker sees this number
//   GET  /day/12                                          returns the totals for day 12
// It stores totals only. There is nothing about a player: no name, address, device or list of guesses.
import { DISTRICTS, ORDER } from '../js/data.js';
import { MAX_GUESSES, dailyId, dayNumber } from '../js/logic.js';

const byId = new Map(DISTRICTS.map((d) => [String(d.id), d]));
const MAX_BODY = 1000; // a real result is far shorter
const KEEP_RECEIPTS = 3; // days

// A game played offline may arrive the next day.
const goodDay = (day, today) => Number.isInteger(day) && day >= 1 && day <= today && day >= today - 1;
const goodReceipt = (receipt) => typeof receipt === 'string' && /^[\w-]{16,40}$/.test(receipt);

/** What a game that has begun adds to the totals, or null if it makes no sense. */
export function readStart(start, today) {
  const { day, hard, receipt } = start || {};
  return goodDay(day, today) && goodReceipt(receipt) ? { day, receipt, adds: [['start', hard === true ? 'hard' : 'normal']] } : null;
}

/** What a result adds to the totals, or null if no real game could end this way. */
export function readResult(result, today) {
  const { day, guesses, hard, receipt } = result || {};
  if (!goodDay(day, today) || !goodReceipt(receipt)) return null;
  if (!Array.isArray(guesses) || !guesses.length || guesses.length > MAX_GUESSES) return null;
  const ids = guesses.map(String), answer = String(dailyId(ORDER, day));
  if (new Set(ids).size !== ids.length || !ids.every((id) => byId.has(id))) return null;
  if (hard !== true && !ids.every((id) => byId.get(id).state === byId.get(answer).state)) return null;
  const at = ids.indexOf(answer);
  if (at === -1 ? ids.length < MAX_GUESSES : at !== ids.length - 1) return null; // not finished, or went on after the answer
  const adds = [[hard === true ? 'hard' : 'normal', at === -1 ? 'X' : String(ids.length)]];
  if (at !== 0) adds.push(['first', ids[0]]);
  return { day, receipt, adds };
}

async function count(db, { day, receipt, adds }) {
  try {
    // All or nothing: if the receipt is already there, the rest is not counted either.
    await db.batch([
      db.prepare('INSERT INTO receipts (day, receipt) VALUES (?, ?)').bind(day, receipt),
      ...adds.map(([kind, value]) => db.prepare(
        'INSERT INTO counts (day, kind, value, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1',
      ).bind(day, kind, value)),
    ]);
  } catch (e) {
    if (!/UNIQUE|constraint/i.test(String(e))) throw e;
  }
}

/** The day's totals. Until enough people have played, it says only that they are not ready. */
async function totals(db, day, least) {
  const { results } = await db.prepare("SELECT kind, value, n FROM counts WHERE day = ? AND kind <> 'start'").bind(day).all();
  const wins = Array(MAX_GUESSES).fill(0);
  let missed = 0, first = null;
  for (const { kind, value, n } of results) {
    if (kind === 'first') { if (!first || n > first.n) first = { id: value, n }; }
    else if (value === 'X') missed += n;
    else wins[Number(value) - 1] += n;
  }
  const played = wins.reduce((a, b) => a + b, missed);
  return played < least ? { day, ready: false } : { day, ready: true, played, wins, missed, first };
}

export default {
  async fetch(request, env) {
    const headers = { 'Access-Control-Allow-Origin': env.SITE, 'Cache-Control': 'no-store', Vary: 'Origin' };
    const reply = (status, body) => Response.json(body, { status, headers });
    const { pathname } = new URL(request.url), today = dayNumber(Date.now()), least = Number(env.LEAST_PLAYERS);
    try {
      if (request.method === 'POST' && ['/result', '/start'].includes(pathname)) {
        const starting = pathname === '/start';
        // Browsers always say which site a request comes from. This stops other sites, not a determined person.
        if (request.headers.get('Origin') !== env.SITE) return reply(403, { error: 'wrong site' });
        // The address is used only for this limit, and is not stored. Many phones share one, so the limit is generous.
        const from = request.headers.get('CF-Connecting-IP') || '';
        if (env.LIMIT && !(await env.LIMIT.limit({ key: starting ? `start ${from}` : from })).success) return reply(429, { error: 'too many' });
        const text = await request.text();
        let result = null;
        try { result = text.length <= MAX_BODY && (starting ? readStart : readResult)(JSON.parse(text), today); } catch { /* not JSON */ }
        if (!result) return reply(400, { error: starting ? 'not a game' : 'not a finished game' });
        await count(env.DB, result);
        if (starting) return reply(200, { counted: true });
        return reply(200, await totals(env.DB, result.day, least));
      }
      const day = Number(pathname.match(/^\/day\/(\d{1,6})$/)?.[1]);
      if (request.method === 'GET' && day >= 1 && day <= today) return reply(200, await totals(env.DB, day, least));
      return reply(404, { error: 'not found' });
    } catch (e) {
      console.error(e);
      return reply(503, { error: 'try later' }); // for example when the free daily limit is used up
    }
  },
  /** Runs once a day. */
  async scheduled(_event, env) {
    await env.DB.prepare('DELETE FROM receipts WHERE day < ?').bind(dayNumber(Date.now()) - KEEP_RECEIPTS).run();
  },
};
