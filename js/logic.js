// Game rules with no page code, so they can be tested on their own.
import { TEXT, makeT } from './text.js';

export const MAX_GUESSES = 6;
/** In hard mode the state stays hidden until this many wrong guesses. */
export const HARD_GUESSES = 3;
const DAY_MS = 86400000;
const IST_OFFSET_MS = 5.5 * 3600000; // India has no daylight saving time.
const FIRST_DAY = Date.UTC(2026, 11, 27) / DAY_MS; // 27 December 2026 is day 1.
const rad = (deg) => (deg * Math.PI) / 180;

export const DIRECTIONS = [
  { name: 'north', arrow: '⬆️' }, { name: 'north-east', arrow: '↗️' },
  { name: 'east', arrow: '➡️' }, { name: 'south-east', arrow: '↘️' },
  { name: 'south', arrow: '⬇️' }, { name: 'south-west', arrow: '↙️' },
  { name: 'west', arrow: '⬅️' }, { name: 'north-west', arrow: '↖️' },
];

/** Great-circle distance in km. */
export function distanceKm(a, b) {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2
    + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Compass bearing from a to b, 0 to 360, where 0 is north and 90 is east. */
export function bearing(from, to) {
  const dLon = rad(to.lon - from.lon);
  const y = Math.sin(dLon) * Math.cos(rad(to.lat));
  const x = Math.cos(rad(from.lat)) * Math.sin(rad(to.lat))
    - Math.sin(rad(from.lat)) * Math.cos(rad(to.lat)) * Math.cos(dLon);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

/** Index into DIRECTIONS for the nearest of eight compass points. */
export const directionIndex = (from, to) => Math.round(bearing(from, to) / 45) % 8;

/** 1 on the first day, going up at midnight India time. */
export const dayNumber = (now) => Math.floor((now + IST_OFFSET_MS) / DAY_MS) - FIRST_DAY + 1;

/** Milliseconds until the next midnight in India. */
export const msToNextDay = (now) => DAY_MS - ((((now + IST_OFFSET_MS) % DAY_MS) + DAY_MS) % DAY_MS);

/** The id for a day. Goes through the whole order before repeating. */
export function dailyId(order, day) {
  const n = order.length;
  return order[(((day - 1) % n) + n) % n];
}

// In Hindi the same sound can be typed in several ways, so these count as equal: letters with and
// without the dot below (\u093c), and a half nasal or chandrabindu instead of anusvara (चम्पा, चँपा, चंपा).
const HALF_NASAL = /ङ्(?=[क-घ])|ञ्(?=[च-झ])|ण्(?=[ट-ढ])|न्(?=[त-ध])|म्(?=[प-भ])|ँ/g;

/** Text with only what matters for comparing names: plain a to z and Hindi letters. */
export const normalise = (s) => s.normalize('NFD').replace(/[\u0300-\u036f\u093c]/g, '').toLowerCase()
  .replace(/[^a-z\u0900-\u0963\u0971-\u097f]/g, '').replace(HALF_NASAL, 'ं');

/** Used until js/names-hi.js is loaded. Search accepts that module, and then finds Hindi names too. */
export const NO_HINDI = { NAMES_HI: {}, STATES_HI: {} };
const namesOf = (d, hindi) => [d.name, hindi.NAMES_HI[d.id]].filter(Boolean).map(normalise);
const statesOf = (d, hindi) => [d.state, hindi.STATES_HI[d.state]].filter(Boolean).map(normalise);

/** How many single-letter changes turn one word into the other. */
export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

/**
 * Districts matching typed text: names that start with it, then names containing it, then other
 * spellings. If nothing matches, names that are a typo or two away.
 */
export function search(districts, text, hindi = NO_HINDI) {
  const q = normalise(text);
  if (!q) return districts;
  // Halfway through a Hindi name, the nasal letter just typed may turn out to be the dot: च, चन, चन्द = चंद
  const typed = [q, q.replace(/[ङञणनम]्?$/, 'ं')];
  const rank = (d) => {
    const names = namesOf(d, hindi);
    if (names.some((n) => typed.some((x) => n.startsWith(x)))) return 0;
    if (names.some((n) => typed.some((x) => n.includes(x)))) return 1;
    return d.aliases.some((a) => normalise(a).startsWith(q)) ? 2 : 3;
  };
  const found = districts.map((d) => [rank(d), d]).filter((x) => x[0] < 3);
  if (!found.length && q.length >= 4) {
    const allowed = q.length >= 7 ? 2 : 1;
    for (const d of districts) {
      const off = Math.min(...[...namesOf(d, hindi), ...d.aliases.map(normalise)].flatMap((n) => [n, n.slice(0, q.length)]).map((n) => editDistance(q, n)));
      if (off <= allowed) found.push([off, d]);
    }
  }
  return found.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

/** How many matches the pick list shows while the state is hidden. A known state's list is shown whole. */
export const MAX_OPTIONS = 60;
export const shortlist = (found, stateKnown) => (stateKnown ? found : found.slice(0, MAX_OPTIONS));

/** The one district meant by fully typed text, or null. In a list with several states, the state can follow the name. */
export function exactMatch(districts, text, hindi = NO_HINDI) {
  const q = normalise(text);
  if (!q) return null;
  const named = (d) => namesOf(d, hindi).includes(q);
  const aliased = (d) => d.aliases.some((a) => normalise(a) === q);
  // Within one state its own name wins. Across states an old name in one is as likely to be meant.
  const oneState = districts.every((d) => d.state === districts[0].state);
  const tests = [
    (d) => namesOf(d, hindi).some((name) => statesOf(d, hindi).some((state) => name + state === q)),
    (d) => d.aliases.map(normalise).some((alias) => statesOf(d, hindi).some((state) => alias + state === q)),
    ...(oneState ? [named, aliased] : [(d) => named(d) || aliased(d)]),
  ];
  for (const same of tests) {
    const found = districts.filter(same);
    if (found.length) return found.length === 1 ? found[0] : null;
  }
  return null;
}

/**
 * The district to count as a guess: the one fully typed, or the only one that part of a name can mean.
 * A misspelling is never turned into a guess, since a wrong one costs a try.
 */
export function guessFor(districts, text, hindi = NO_HINDI) {
  const exact = exactMatch(districts, text, hindi);
  const q = normalise(text);
  if (exact || q.length < 3) return exact;
  const found = districts.filter((d) => namesOf(d, hindi).some((n) => n.includes(q))
    || d.aliases.some((a) => normalise(a).startsWith(q)));
  return found.length === 1 ? found[0] : null;
}

/** wins[0] counts games won on the first try, wins[5] on the sixth. */
export const newStats = () => ({ wins: Array(MAX_GUESSES).fill(0), losses: 0, best: 0 });
export const newSave = (day) => ({ day, guesses: [], streak: 0, lastWin: null, stats: newStats(), hard: false });

const isCount = (n) => Number.isInteger(n) && n >= 0;
const validStats = (t) => Boolean(t) && Array.isArray(t.wins) && t.wins.length === MAX_GUESSES
  && t.wins.every(isCount) && isCount(t.losses) && isCount(t.best);

function countGame(stats, result, tries, streak) {
  const wins = [...stats.wins];
  if (result === 'won') wins[tries - 1] += 1;
  return { wins, losses: stats.losses + (result === 'lost' ? 1 : 0), best: Math.max(stats.best, streak) };
}

export function summary(stats) {
  const won = stats.wins.reduce((a, b) => a + b, 0);
  const played = won + stats.losses;
  return { played, won, percent: played ? Math.round((won / played) * 100) : 0 };
}

/** Someone who has not finished a daily game yet gets the how-to on the first screen. */
export const isNewcomer = (save) => summary(save.stats).played === 0;

/** Which tip a newcomer needs, going by how many guesses they have made. */
export const tipStep = (guesses) => ['start', 'clue'][guesses] ?? 'closer';

/** Makes stored data safe to use, and clears the guesses when the day has changed. */
export function restore(saved, day, validIds, answerId) {
  const s = newSave(day);
  if (!saved || typeof saved !== 'object') return s;
  s.hard = saved.hard === true; // the choice carries over to the next day
  if (Number.isInteger(saved.streak) && saved.streak > 0 && Number.isInteger(saved.lastWin)) {
    s.streak = saved.streak;
    s.lastWin = saved.lastWin;
  }
  if (saved.day === day && Array.isArray(saved.guesses)) {
    for (const id of saved.guesses) {
      if (s.guesses.length === MAX_GUESSES || s.guesses.at(-1) === answerId) break;
      if (validIds.has(id) && !s.guesses.includes(id)) s.guesses.push(id);
    }
  }
  if (validStats(saved.stats)) {
    s.stats = { wins: [...saved.stats.wins], losses: saved.stats.losses, best: saved.stats.best };
  } else {
    // Saved before stats existed: keep the streak, and count today's game if it is finished.
    s.stats.best = s.streak;
    const result = status(s, answerId);
    if (result !== 'playing') s.stats = countGame(s.stats, result, s.guesses.length, s.streak);
  }
  return s;
}

export function status(save, answerId) {
  if (save.guesses.includes(answerId)) return 'won';
  return save.guesses.length >= MAX_GUESSES ? 'lost' : 'playing';
}

/** Whether the player may see the state yet. */
export const stateShown = (save, answerId) => !save.hard || save.guesses.length >= HARD_GUESSES || status(save, answerId) !== 'playing';

/** Adds a guess and updates the streak. Returns a new save. */
export function addGuess(save, id, answerId) {
  if (status(save, answerId) !== 'playing' || save.guesses.includes(id)) return save;
  const next = { ...save, guesses: [...save.guesses, id] };
  const result = status(next, answerId);
  if (result === 'won') {
    next.streak = save.lastWin === save.day - 1 ? save.streak + 1 : 1;
    next.lastWin = save.day;
  } else if (result === 'lost') {
    next.streak = 0;
    next.lastWin = null;
  }
  if (result !== 'playing') next.stats = countGame(save.stats, result, next.guesses.length, next.streak);
  return next;
}

/** A streak is alive if the player won today or yesterday. */
export const currentStreak = (save, day) => (save.lastWin !== null && save.lastWin >= day - 1 ? save.streak : 0);

/** 0 to 4 filled squares: closer guesses fill more. Hard mode covers all India, so its steps are wider. */
export const closeness = (km, hard = false) => (hard ? [1200, 600, 300, 100] : [400, 200, 100, 50]).filter((limit) => km < limit).length;

/**
 * Result text with no district names, and no distances, which would give friends a big clue.
 * t picks the language, and state should already be in that language.
 */
export function shareText({ day, state, guesses, answer, streak, url, hard = false, t = makeT('en', TEXT) }) {
  const won = guesses.at(-1).id === answer.id;
  const lines = guesses.map((g) => {
    if (g.id === answer.id) return '🟩🟩🟩🟩🟩 🎯';
    const n = closeness(distanceKm(g, answer), hard);
    return '🟨'.repeat(n) + '⬜'.repeat(5 - n) + ' ' + DIRECTIONS[directionIndex(g, answer)].arrow;
  });
  const score = t('share.score', { day, tries: won ? guesses.length : 'X', max: MAX_GUESSES });
  const out = [score, hard ? t('share.hard') : t('share.hint', { state }), ...lines];
  if (streak > 1) out.push(t('share.streak', { n: streak }));
  if (url) out.push(url);
  return out.join('\n');
}

/** A random district for practice, in one state or any, skipping ids in avoid. */
export function practicePick(districts, { state = '', avoid = [], random = Math.random } = {}) {
  const pool = districts.filter((d) => (!state || d.state === state) && !avoid.includes(d.id));
  return pool[Math.floor(random() * pool.length)];
}

/** The closest other districts, nearest first. */
export function nearest(districts, to, count = 3) {
  return districts.filter((d) => d.id !== to.id).map((d) => ({ district: d, km: distanceKm(d, to) }))
    .sort((a, b) => a.km - b.km).slice(0, count);
}

/**
 * The daily order after districts are added or retired. The first `keep` days stay exactly as they
 * are, and new districts go to random places after them, so nobody's current game changes.
 */
export function updateOrder(order, ids, keep, random = Math.random) {
  const wanted = new Set(ids);
  if (order.slice(0, keep).some((id) => !wanted.has(id))) throw new Error('A retired district is among the days to keep');
  const next = order.filter((id) => wanted.has(id));
  for (const id of ids) if (!order.includes(id)) next.splice(keep + Math.floor(random() * (next.length - keep + 1)), 0, id);
  return next;
}
