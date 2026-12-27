import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TERRAINS, sceneLayers, paintLayer } from '../js/scenes.js';

const TIMES = ['dawn', 'day', 'dusk', 'night'];
const scene = { width: 375, height: 360, roadY: 316, stoneWidth: 240, terrain: 'plains', time: 'day' };

/** Paints a layer on a pretend canvas. Returns every call made, and the number of steps it took. */
function record(name, options) {
  const calls = [];
  const note = (method) => (...args) => { calls.push([method, ...args]); return { addColorStop: note('colour') }; };
  const ctx = new Proxy({}, { get: (_, method) => note(method), set: (_, setting, value) => { if (typeof value !== 'object') calls.push([setting, value]); return true; } });
  return { calls, steps: [...paintLayer(ctx, name, { ...scene, ...options })].length };
}

test('the layers cover the whole view, and each one reaches behind the one in front', () => {
  for (const [height, roadY] of [[360, 316], [250, 206], [520, 476]]) {
    const { sky, far, near, clouds } = Object.fromEntries(sceneLayers({ height, roadY }).map((l) => [l.name, l]));
    assert.equal(sky.top, 0);
    assert.equal(near.top + near.height, height);
    for (const layer of [sky, far]) assert.ok(layer.top + layer.height > near.top);
    assert.equal(clouds.copies, 2); // css/scenery.css moves them by half their width
    assert.ok([sky, far, near, clouds].every((l) => l.top >= 0 && l.height > 0));
  }
});

test('the second copy of the clouds is the same as the first, so the loop has no jump', () => {
  const puffs = record('clouds', { copies: 2 }).calls.filter(([m]) => m === 'createRadialGradient').map(([, x, y, , , , r]) => [x, y, r]);
  const first = puffs.filter(([x]) => x > 0 && x < scene.width);
  assert.ok(first.length > 50);
  for (const [x, y, r] of first) assert.ok(puffs.some((p) => Math.abs(p[0] - x - scene.width) < 0.01 && p[1] === y && p[2] === r));
});

test('a landscape is always painted the same way, so small differences can never hint at a state', () => {
  for (const { name } of sceneLayers(scene)) assert.deepEqual(record(name).calls, record(name).calls);
});

test('land is painted in many small steps, so typing is never held up', () => {
  for (const terrain of TERRAINS) for (const name of ['far', 'near']) assert.ok(record(name, { terrain }).steps > 100, `${terrain} ${name}`);
});

test('header text can be read on the sky and on any cloud, at every time of day', () => {
  const style = readFileSync(new URL('../css/scenery.css', import.meta.url), 'utf8');
  const [ink, nightInk] = [...style.matchAll(/--on-sky: #(\w{6})/g)].map((m) => [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)));
  const bright = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0.05);
  for (const time of TIMES) {
    const text = bright(time === 'night' ? nightInk : ink);
    const sky = record('sky', { time }).calls.filter(([m]) => m === 'colour').slice(0, 2); // the top half of the sky
    const clouds = record('clouds', { time }).calls.filter(([m]) => m === 'colour');
    for (const [, , colour] of [...sky, ...clouds]) {
      const back = bright(colour.match(/\d+/g).slice(0, 3).map(Number));
      assert.ok(Math.max(back, text) / Math.min(back, text) >= 4.5, `${time} ${colour}`);
    }
  }
});

test('nothing moves for people who ask for less movement', () => {
  const style = readFileSync(new URL('../css/scenery.css', import.meta.url), 'utf8').replace(/\/\*.*?\*\//gs, '');
  const [always, moving] = style.split('@media (prefers-reduced-motion: no-preference)');
  assert.doesNotMatch(always, /animation|transition/);
  assert.match(moving, /animation: drift/);
});
