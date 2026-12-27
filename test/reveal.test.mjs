import test from 'node:test';
import assert from 'node:assert/strict';
import { dotLayout, TEXT } from '../js/reveal.js';
import { distanceKm } from '../js/logic.js';
import { DISTRICTS } from '../js/data.js';

const box = { width: 343, height: 300, pad: 28 };
const find = (state, name) => {
  const d = DISTRICTS.find((x) => x.state === state && x.name === name);
  assert.ok(d, `${name} is missing from the data`);
  return d;
};
const inState = (state) => DISTRICTS.filter((d) => d.state === state);
const layout = (answer, guesses = [], size = box) => dotLayout(DISTRICTS, answer, guesses, size);
const FAR = [['Kerala', 'Thiruvananthapuram'], ['Gujarat', 'Kutch'], ['Assam', 'Dibrugarh'], ['Punjab', 'Amritsar'], ['Tamil Nadu', 'Chennai']]
  .map(([s, n]) => find(s, n));

function assertFits(spots, { width, height }, name) {
  for (const d of [spots.answer, ...spots.guesses, ...spots.others]) {
    assert.ok(d.x >= d.r && d.x <= width - d.r && d.y >= d.r && d.y <= height - d.r, `${name}: ${d.district.name} is outside`);
  }
  for (const { label } of [spots.answer, ...spots.guesses]) {
    const b = label.box;
    assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= width && b.y + b.h <= height, `${name}: label ${label.text} is outside`);
  }
}
/** By more than a pixel. Label boxes have more spare room than that around the letters. */
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1
  && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1;

test('north is up and east is right', () => {
  for (const answer of DISTRICTS) {
    const { others, answer: at } = layout(answer);
    for (const o of others) {
      assert.ok((o.district.lat - answer.lat) * (at.y - o.y) >= 0, `${o.district.name} and ${answer.name}`);
      assert.ok((o.district.lon - answer.lon) * (o.x - at.x) >= 0, `${o.district.name} and ${answer.name}`);
    }
  }
});

test('one scale is used in every direction, so distances look right', () => {
  for (const state of ['Uttar Pradesh', 'Delhi', 'Kerala', 'Assam']) {
    const { others, answer, scale } = layout(inState(state)[0]);
    for (const o of others) {
      const km = distanceKm(o.district, answer.district);
      assert.ok(Math.abs(Math.hypot(o.x - answer.x, o.y - answer.y) / scale / km - 1) < 0.04, o.district.name);
    }
  }
});

test('every answer fits with its state, near guesses and far ones, in tall and flat boxes', () => {
  for (const answer of DISTRICTS) {
    const near = inState(answer.state).slice(0, 5);
    const far = FAR.filter((d) => d !== answer);
    for (const size of [box, { ...box, height: 200 }]) {
      for (const guesses of [[], [...near, answer], [...far, answer], [...far.slice(0, 3), ...near.slice(0, 3)]]) {
        const spots = layout(answer, guesses, size);
        assertFits(spots, size, answer.name);
        assert.deepEqual(spots.guesses.map((g) => g.district), guesses.filter((d) => d !== answer));
        const drawn = new Set([spots.answer, ...spots.guesses, ...spots.others].map((d) => d.district));
        assert.ok(inState(answer.state).every((d) => drawn.has(d)), `${answer.name}: a district is missing`);
      }
    }
  }
});

test('long Hindi names stay inside too', () => {
  const nameOf = () => 'श्री पोट्टि श्रीरामुलु नेल्लोर';
  for (const answer of DISTRICTS) assertFits(layout(answer, FAR, { ...box, nameOf }), box, answer.name);
});

test('labels do not sit on each other', () => {
  for (const answer of DISTRICTS) {
    for (const guesses of [inState(answer.state).slice(0, 6), FAR]) {
      const spots = layout(answer, guesses);
      const boxes = [spots.answer, ...spots.guesses].map((d) => d.label.box);
      boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!overlaps(a, b), `${answer.name}: labels overlap`)));
    }
  }
});

test('far guesses are pinned at the edge in the right direction and do not squash the state', () => {
  const answer = find('Madhya Pradesh', 'Bhopal');
  const alone = layout(answer), spots = layout(answer, FAR);
  assert.ok(spots.scale * 1.71 > alone.scale);
  const [south, west, east, north] = spots.guesses;
  assert.ok([south, east].every((g) => g.pinned));
  assert.ok(south.y > spots.answer.y && west.x < spots.answer.x && east.x > spots.answer.x && north.y < spots.answer.y);
});

test('a guess just over the border is shown in its true place', () => {
  const [g] = layout(find('Uttar Pradesh', 'Agra'), [find('Rajasthan', 'Bharatpur')]).guesses;
  assert.equal(g.pinned, false);
});

test('both languages have the same strings and placeholders', () => {
  const holes = (text) => (text.match(/\{\w+\}/g) || []).sort();
  assert.deepEqual(Object.keys(TEXT.hi), Object.keys(TEXT.en));
  for (const key of Object.keys(TEXT.en)) assert.deepEqual(holes(TEXT.hi[key]), holes(TEXT.en[key]), key);
});
