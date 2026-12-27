// Game rules with no page code, so they can be tested on their own.
export const MAX_GUESSES = 6;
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

export const normalise = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** Districts matching typed text: names that start with it, then names containing it, then other spellings. */
export function search(districts, text) {
  const q = normalise(text);
  if (!q) return districts;
  const rank = (d) => {
    const n = normalise(d.name);
    if (n.startsWith(q)) return 0;
    if (n.includes(q)) return 1;
    return d.aliases.some((a) => normalise(a).startsWith(q)) ? 2 : 3;
  };
  return districts.map((d) => [rank(d), d]).filter((x) => x[0] < 3).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
}

/** wins[0] counts games won on the first try, wins[5] on the sixth. */
export const newStats = () => ({ wins: Array(MAX_GUESSES).fill(0), losses: 0, best: 0 });
export const newSave = (day) => ({ day, guesses: [], streak: 0, lastWin: null, stats: newStats() });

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

/** Makes stored data safe to use, and clears the guesses when the day has changed. */
export function restore(saved, day, validIds, answerId) {
  const s = newSave(day);
  if (!saved || typeof saved !== 'object') return s;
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

/** 0 to 4 filled squares: closer guesses fill more. */
export const closeness = (km) => [400, 200, 100, 50].filter((limit) => km < limit).length;

/** Result text with no district names, and no distances, which would give friends a big clue. */
export function shareText({ day, state, guesses, answer, streak, url }) {
  const won = guesses.at(-1).id === answer.id;
  const lines = guesses.map((g) => {
    if (g.id === answer.id) return '🟩🟩🟩🟩🟩 🎯';
    const n = closeness(distanceKm(g, answer));
    return '🟨'.repeat(n) + '⬜'.repeat(5 - n) + ' ' + DIRECTIONS[directionIndex(g, answer)].arrow;
  });
  const out = [`Guess the District #${day} ${won ? guesses.length : 'X'}/${MAX_GUESSES}`, `Hint: ${state}`, ...lines];
  if (streak > 1) out.push(`🔥 ${streak} days in a row`);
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
