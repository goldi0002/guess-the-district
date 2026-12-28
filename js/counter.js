// "How everyone did": sends each finished daily game to the counter in server/, and shows the day's totals.
// It also counts games started, so the maker can see how many are given up. Players don't see that number.
// The game never waits for it. If it is off, down or out of reach, this part of the page just stays empty.
import { MAX_GUESSES } from './logic.js';

const ADDRESS = 'https://guess-the-district-counter.district-game.workers.dev'; // the counter's web address. Empty means it is off.
const LOCAL = ['localhost', '127.0.0.1'];
export const counterAddress = (hostname) => (LOCAL.includes(hostname) ? '/counter' : ADDRESS);

export const COUNTER_KEY = 'guess-the-district-counter', START_KEY = 'guess-the-district-start';
const WAIT = 8000; // ms before giving up

export const TEXT = {
  en: {
    'counter.title': 'How everyone did',
    'counter.summary': '{n} people have played so far. {percent}% found it.',
    'counter.missed': 'Missed',
    'counter.you': 'You',
    'counter.first': 'Most common wrong first guess: {name}',
    'counter.help': 'Your first guess in the daily game adds one to the number of games started. When you finish, your guesses are added to everyone\'s totals. Nothing that identifies you is stored.',
  },
  hi: {
    'counter.title': 'बाकी लोगों ने कैसा खेला',
    'counter.summary': 'अब तक {n} लोग खेल चुके हैं। {percent}% ने सही पहचाना।',
    'counter.missed': 'नहीं मिला',
    'counter.you': 'आप',
    'counter.first': 'सबसे आम पहला गलत अंदाज़ा: {name}',
    'counter.help': 'रोज़ के खेल में आपके पहले अंदाज़े पर शुरू हुए खेलों की गिनती में एक जुड़ता है। खेल पूरा होने पर आपके अंदाज़े सबके कुल नतीजों में जुड़ जाते हैं। आपकी पहचान बताने वाली कोई जानकारी नहीं रखी जाती।',
  },
};

/** A finished game waiting to be sent. The receipt is new and random each day, so days can't be linked. */
export const newReport = (day, save) => ({ day, guesses: save.guesses, hard: save.hard === true, receipt: crypto.randomUUID(), sent: false });

/** A game that has begun. Its receipt is not the result's, so the two can't be linked. */
export const newStart = (day, save) => ({ day, hard: save.hard === true, receipt: crypto.randomUUID(), sent: false });

/** Whatever was in storage, or null if it is not a report worth sending on this day. */
export function cleanReport(saved, today) {
  const good = saved && [today, today - 1].includes(saved.day) && Array.isArray(saved.guesses) && typeof saved.receipt === 'string';
  return good ? saved : null;
}

/** The same for a saved start. */
export const cleanStart = (saved, today) => (
  saved && [today, today - 1].includes(saved.day) && typeof saved.receipt === 'string' ? saved : null);

/** Totals from the counter, or null if they are not ready or make no sense. */
export function cleanTotals(got, day) {
  const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
  if (got?.ready !== true || got.day !== day || !Array.isArray(got.wins) || got.wins.length !== MAX_GUESSES) return null;
  if (![...got.wins, got.missed, got.played].every(isCount) || !got.played) return null;
  if (got.wins.reduce((a, b) => a + b, got.missed) !== got.played) return null;
  return got;
}

async function ask(url, options) {
  const response = await fetch(url, { ...options, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(WAIT) });
  if (!response.ok) throw Object.assign(new Error('The counter said no'), { status: response.status });
  return response.json();
}
/** Counts the game. Sending the same report again is safe: its receipt makes it count once. */
export const sendReport = (address, { day, guesses, hard, receipt }) => (
  ask(`${address}/result`, { method: 'POST', body: JSON.stringify({ day, guesses, hard, receipt }) }));
export const sendStart = (address, { day, hard, receipt }) => (
  ask(`${address}/start`, { method: 'POST', body: JSON.stringify({ day, hard, receipt }) }));
export const loadTotals = (address, day) => ask(`${address}/day/${day}`);

/** The totals as bar rows, [label, count, is it the player's own result]. */
export function totalRows({ wins, missed }, mine, t) {
  return [...wins.map((n, i) => [t('stats.tries', { n: i + 1 }), n, mine === i + 1]), [t('counter.missed'), missed, mine === 'X']];
}
