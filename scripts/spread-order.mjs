// Spreads out the states in the daily order, so the same state never comes up twice within a week.
// The coming days stay as they are, so nobody's current game changes.
import { randomInt } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { dayNumber } from '../js/logic.js';

export const GAP = 6; // days that must pass between two districts of one state
const random = () => randomInt(2 ** 40) / 2 ** 40;

/**
 * One attempt: each day draws a random unused district whose state hasn't come up lately. States with
 * many districts left are favoured, or too many of theirs would be left for the last weeks.
 */
function attempt(order, stateOf, keep, rand) {
  const next = order.slice(0, keep), rest = order.slice(keep);
  while (rest.length) {
    const recent = new Set(next.slice(-GAP).map(stateOf));
    // The order starts again after the last day, so the final days must also suit the first ones.
    for (const id of next.slice(0, Math.max(0, GAP - rest.length + 1))) recent.add(stateOf(id));
    const allowed = rest.filter((id) => !recent.has(stateOf(id)));
    if (!allowed.length) return null; // painted into a corner
    const left = new Map();
    for (const id of rest) left.set(stateOf(id), (left.get(stateOf(id)) || 0) + 1);
    const total = allowed.reduce((sum, id) => sum + left.get(stateOf(id)), 0);
    let draw = rand() * total;
    const id = allowed.find((x) => (draw -= left.get(stateOf(x))) < 0) ?? allowed.at(-1);
    rest.splice(rest.indexOf(id), 1);
    next.push(id);
  }
  return next;
}

export function spreadOrder(order, stateOf, keep, rand = random) {
  for (let i = 0; i < 200; i++) {
    const next = attempt(order, stateOf, keep, rand);
    if (next) return next;
  }
  throw new Error('Could not spread the states out');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { DISTRICTS } = await import('../js/data.js');
  const file = new URL('../data/daily-order.json', import.meta.url);
  const states = new Map(DISTRICTS.map((d) => [d.id, d.state]));
  const keep = Math.max(0, dayNumber(Date.now())) + 30;
  const order = spreadOrder(JSON.parse(readFileSync(file, 'utf8')), (id) => states.get(id), keep);
  writeFileSync(file, JSON.stringify(order) + '\n');
  console.log(`States spread out. The first ${keep} days did not change. Now run: npm run build-data`);
}
