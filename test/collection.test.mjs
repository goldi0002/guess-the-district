import test from 'node:test';
import assert from 'node:assert/strict';
import { DISTRICTS } from '../js/data.js';
import { TEXT, addFound, cleanFound, progress, drawCollection } from '../js/collection.js';

const make = (state, count, from) => Array.from({ length: count }, (_, i) => ({ id: from + i, name: `${state} ${i}`, state }));
const list = [...make('A', 4, 10), ...make('B', 2, 20), ...make('C', 4, 30), ...make('D', 3, 40)];

test('a district is added once and the old collection is left alone', () => {
  const before = Object.freeze([1]);
  assert.deepEqual(addFound(before, 2), [1, 2]);
  assert.deepEqual(addFound(before, 1), [1]);
  assert.deepEqual(before, [1]);
});

test('damaged saves become a valid collection', () => {
  const valid = new Set([1, 2, 3]);
  for (const bad of [null, undefined, 7, 'text', true, {}, { 0: 1, length: 1 }]) assert.deepEqual(cleanFound(bad, valid), []);
  assert.deepEqual(cleanFound([2, 2, '1', null, NaN, {}, [3], 99, 3], valid), [2, 3]);
});

test('progress counts every district once', () => {
  const all = progress(DISTRICTS, DISTRICTS.map((d) => d.id));
  assert.equal(all.total, DISTRICTS.length);
  assert.equal(all.found, DISTRICTS.length);
  assert.equal(all.statesDone, all.states.length);
  const none = progress(DISTRICTS, []);
  assert.equal(none.found, 0);
  assert.equal(none.states.some((s) => s.done), false);
});

test('states nearest to complete come first, then complete, then untouched', () => {
  const { states } = progress(list, [10, 20, 21, 30, 31]);
  assert.deepEqual(states.map((s) => s.state), ['C', 'A', 'B', 'D']);
  assert.deepEqual(states.map((s) => s.done), [false, false, true, false]);
});

test('the result does not depend on the order districts were solved in', () => {
  assert.deepEqual(progress(list, [31, 10, 30]), progress(list, [10, 30, 31]));
});

test('both languages have the same strings and placeholders', () => {
  const shape = (text) => Object.entries(text).map(([key, s]) => [key, (s.match(/\{\w+\}/g) || []).sort()]);
  assert.deepEqual(shape(TEXT.hi), shape(TEXT.en));
});

/** Just enough of a page to draw into. */
class FakeNode {
  constructor(tag) { Object.assign(this, { tag, children: [], style: {}, attributes: {}, clicks: [] }); }
  append(...nodes) { this.children.push(...nodes); }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(_, fn) { this.clicks.push(fn); }
  all() { return [this, ...this.children.flatMap((c) => (c instanceof FakeNode ? c.all() : []))]; }
}

test('the screen names found districts only, and says how many are missing', (context) => {
  globalThis.document = { createElement: (tag) => new FakeNode(tag) };
  context.after(() => delete globalThis.document);
  const practised = [];
  const t = (key, vars = {}) => TEXT.en[key].replace(/\{(\w+)\}/g, (_, name) => vars[name]);
  const root = drawCollection(list, [10, 20, 21, 40, 41], {
    t, nameOf: (d) => d.name, stateOf: (s) => `State ${s}`, onPractise: (s) => practised.push(s),
  });
  const page = JSON.stringify(root); // text, classes, styles and attributes
  for (const d of list) assert.equal(page.includes(d.name), [10, 20, 21, 40, 41].includes(d.id), d.name);
  assert.match(page, /"1 district still to find"/);
  assert.match(page, /"3 districts still to find"/);
  assert.match(page, /"1 state complete"/);

  const buttons = root.all().filter((n) => n.tag === 'button');
  assert.deepEqual(buttons.map((b) => b.textContent), ['Practise State D', 'Practise State A', 'Practise State C']);
  buttons[0].clicks[0]();
  assert.deepEqual(practised, ['D']); // the English name, whatever is on show
});
