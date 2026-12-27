// Shows where the answer was once a game is over: the state's districts as dots, north up.
import { bearing } from './logic.js';

export const TEXT = {
  en: {
    'reveal.picture': 'Dots showing where {name} is among the districts of its state',
    'reveal.north': 'N',
    'reveal.answer': '{name} is the big dot. Small dots are the other districts in the state.',
    'reveal.guesses': 'Numbers show your guesses in order.',
    'reveal.far': 'Arrows at the edge point to guesses too far away to fit.',
  },
  hi: {
    'reveal.picture': 'बिंदुओं से दिखाया गया है कि राज्य के ज़िलों में {name} कहाँ है',
    'reveal.north': 'उ',
    'reveal.answer': 'बड़ा बिंदु {name} है। छोटे बिंदु राज्य के बाकी ज़िले हैं।',
    'reveal.guesses': 'नंबर बताते हैं कि आपने किस क्रम में अंदाज़े लगाए।',
    'reveal.far': 'किनारे के तीर उन अंदाज़ों की ओर हैं जो बहुत दूर हैं।',
  },
};

const KM_PER_DEGREE = 111.2;
const MIN_SPAN_KM = 30; // stops a very small state from being zoomed in without end
const MAX_WIDEN = 1.7; // guesses in other states may shrink the state's dots by this much, no more
const PIN_GAP = 20;
const RING = 4; // the ring around the answer is this much wider than its dot
const SOLID = 1000; // what covering a guess or another label costs, next to 1 for a small dot
const RADIUS = { other: 3, guess: 6, pin: 8, answer: 9 };
const SIZE = { answer: 17, guess: 14 };
const LINE = 1.25;

const cosine = (deg) => Math.cos((deg * Math.PI) / 180);
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const same = (a) => (b) => a.id === b.id;

/** Km east and north on a flat sheet. One cosine for the whole picture keeps its shape true. */
function flatten(state) {
  const lats = state.map((d) => d.lat);
  const squeeze = cosine((Math.min(...lats) + Math.max(...lats)) / 2);
  return (d) => ({ x: d.lon * squeeze * KM_PER_DEGREE, y: d.lat * KM_PER_DEGREE });
}
function bounds(points) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const box = { left: Math.min(...xs), right: Math.max(...xs), low: Math.min(...ys), high: Math.max(...ys) };
  return { ...box, w: Math.max(MIN_SPAN_KM, box.right - box.left), h: Math.max(MIN_SPAN_KM, box.high - box.low) };
}

/** A generous guess at text width, so labels can be placed without a page. Vowel signs in Hindi are narrow. */
function textWidth(text, size) {
  const signs = (text.match(/\p{Mc}/gu) || []).length;
  const letters = (text.match(/\P{M}/gu) || []).length;
  return (letters * 0.6 + signs * 0.35) * size;
}

/** How much two boxes overlap, in square pixels. */
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const around = (dot, r) => ({ x: dot.x - r, y: dot.y - r, w: 2 * r, h: 2 * r });

/** The best place beside a dot for its label, and how much it would cover there. */
function placeLabel(dot, text, size, room, blocks, extra = 0) {
  const w = textWidth(text, size), h = size * LINE, middle = dot.x - w / 2;
  const spotsAt = (gap) => {
    const up = dot.y - gap - h, down = dot.y + gap;
    return [
      ['start', dot.x + gap, dot.y - h / 2], ['end', dot.x - gap - w, dot.y - h / 2],
      ['middle', middle, up], ['middle', middle, down],
      ['start', dot.x + gap / 2, up], ['start', dot.x + gap / 2, down],
      ['end', dot.x - gap / 2 - w, up], ['end', dot.x - gap / 2 - w, down],
    ];
  };
  // Right beside the dot if possible. A step or two further out only when guesses crowd together.
  const close = dot.r + 3 + extra;
  const spots = [0, 1, 2].flatMap((step) => spotsAt(close + step * 9).map((spot) => [...spot, step * SOLID]));
  let best = null;
  for (const [anchor, left, top, distant] of spots) {
    const box = { x: clamp(left, 2, Math.max(2, room.width - w - 2)), y: clamp(top, 2, room.height - h - 2), w, h };
    const cost = blocks.reduce((sum, b) => sum + overlap(box, b.box) * b.weight, distant);
    if (!best || cost < best.cost) best = { text, size, anchor, box, cost };
  }
  const { box, anchor } = best;
  return { ...best, x: box.x + { start: 0, middle: w / 2, end: w }[anchor], y: box.y + h * 0.76 };
}

/** A point on the frame where far guesses are pinned, `along` pixels clockwise from its top left. */
function onFrame(along, f) {
  const w = f.right - f.left, h = f.bottom - f.top;
  const s = ((along % (2 * (w + h))) + 2 * (w + h)) % (2 * (w + h));
  if (s < w) return { x: f.left + s, y: f.top };
  if (s < w + h) return { x: f.right, y: f.top + s - w };
  if (s < 2 * w + h) return { x: f.right - (s - w - h), y: f.bottom };
  return { x: f.left, y: f.bottom - (s - 2 * w - h) };
}

/** Where a line from `from` at a compass angle meets the frame. Slides along it if another pin is there. */
function pinAt(from, angle, f, pins) {
  const dx = Math.sin((angle * Math.PI) / 180), dy = -cosine(angle);
  const reachX = dx > 0 ? (f.right - from.x) / dx : dx < 0 ? (f.left - from.x) / dx : Infinity;
  const reachY = dy > 0 ? (f.bottom - from.y) / dy : dy < 0 ? (f.top - from.y) / dy : Infinity;
  const reach = Math.min(reachX, reachY);
  const x = from.x + dx * reach, y = from.y + dy * reach;
  const w = f.right - f.left, h = f.bottom - f.top;
  const start = reachX < reachY
    ? (dx > 0 ? w + y - f.top : 2 * w + h + f.bottom - y)
    : (dy > 0 ? w + h + f.right - x : x - f.left);
  for (let shift = 0; shift < w + h; shift += 2) {
    for (const along of [start + shift, start - shift]) {
      const spot = onFrame(along, f);
      if (pins.every((p) => Math.hypot(p.x - spot.x, p.y - spot.y) >= PIN_GAP)) return spot;
    }
  }
  return { x, y };
}

/**
 * Places the state's districts, the answer and the guesses in a box, with labels.
 *
 * The view always holds the whole state. In hard mode a guess can be in another state, even 3,000 km
 * away, and fitting it in would squash the state to a speck. So the view widens for outside guesses,
 * nearest first, only while the state keeps most of its size (MAX_WIDEN). Guesses still outside are
 * pinned to the edge of the box as arrows, in the direction they lie from the answer.
 *
 * Returns { others, guesses, answer, north, scale }. `scale` is pixels per km. Every dot has x, y and r.
 * Others may be `faint` (under a label). Guesses also have a number, and `pinned` with an `angle` if they are far away.
 */
export function dotLayout(districts, answer, guesses, { width, height, pad, nameOf = (d) => d.name }) {
  const state = districts.filter((d) => d.state === answer.state);
  const flat = flatten(state);
  const fit = (b) => Math.min((width - 2 * pad) / b.w, (height - 2 * pad) / b.h);
  const home = state.map(flat), centre = bounds(home);
  const midX = (centre.left + centre.right) / 2, midY = (centre.low + centre.high) / 2;
  const away = (p) => Math.hypot(p.x - midX, p.y - midY);

  let points = home;
  for (const p of guesses.filter((g) => g.state !== answer.state).map(flat).sort((a, b) => away(a) - away(b))) {
    if (fit(bounds([...points, p])) * MAX_WIDEN >= fit(centre)) points = [...points, p];
  }
  const view = bounds(points), scale = fit(view);
  const place = (d) => {
    const p = flat(d);
    return {
      x: width / 2 + (p.x - (view.left + view.right) / 2) * scale,
      y: height / 2 - (p.y - (view.low + view.high) / 2) * scale,
    };
  };

  const target = { district: answer, ...place(answer), r: RADIUS.answer };
  const frame = { left: pad / 2, top: pad / 2, right: width - pad / 2, bottom: height - pad / 2 };
  const pins = [], tried = [];
  guesses.forEach((district, i) => {
    if (same(answer)(district)) return;
    const spot = place(district), number = i + 1;
    const inside = spot.x >= pad - 0.5 && spot.x <= width - pad + 0.5 && spot.y >= pad - 0.5 && spot.y <= height - pad + 0.5;
    if (inside) {
      tried.push({ district, number, ...spot, r: RADIUS.guess, pinned: false });
      return;
    }
    // The exact opposite of the arrow the player saw for this guess.
    const angle = (bearing(district, answer) + 180) % 360;
    const pin = { district, number, ...pinAt(target, angle, frame, pins), r: RADIUS.pin, pinned: true, angle };
    pins.push(pin);
    tried.push(pin);
  });
  const others = state.filter((d) => !same(answer)(d) && !guesses.some(same(d)))
    .map((district) => ({ district, ...place(district), r: RADIUS.other }));

  // The north mark takes the emptiest corner.
  const marks = [target, ...tried, ...others];
  const corners = [[width - 22, 4], [4, 4], [width - 22, height - 40], [4, height - 40]].map(([x, y]) => ({ x, y, w: 18, h: 36 }));
  const crowd = (c) => marks.reduce((sum, m) => sum + overlap(c, around(m, m.r + 2)), 0);
  const north = corners.reduce((a, b) => (crowd(b) < crowd(a) ? b : a));

  // Labels, most important first. A label may cover a few small dots, but not a guess or another label.
  const blocks = [
    { box: north, weight: SOLID },
    { box: around(target, target.r + RING), weight: SOLID },
    ...tried.map((m) => ({ box: around(m, m.r + 1), weight: SOLID })),
    ...others.map((m) => ({ box: around(m, m.r), weight: 1 })),
  ];
  const room = { width, height };
  target.label = placeLabel(target, nameOf(answer), SIZE.answer, room, blocks, RING);
  blocks.push({ box: target.label.box, weight: SOLID });
  // Every number gets its place before any name does, because a number cannot be left out.
  const held = tried.map((g) => {
    g.label = { ...placeLabel(g, String(g.number), SIZE.guess, room, blocks), named: false };
    const block = { box: g.label.box, weight: SOLID };
    blocks.push(block);
    return block;
  });
  tried.forEach((g, i) => {
    const label = placeLabel(g, `${g.number} ${nameOf(g.district)}`, SIZE.guess, room, blocks.filter((b) => b !== held[i]));
    if (label.cost > 80) return;
    g.label = { ...label, named: true };
    held[i].box = label.box;
  });
  // Small dots partly under a label are drawn faint, so no stray specks show between the letters.
  const labels = [target, ...tried].map((m) => m.label.box);
  for (const o of others) o.faint = labels.some((l) => overlap(l, around(o, o.r)) > 0);
  return { others, guesses: tried, answer: target, north, scale };
}

function shape(tag, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text) node.textContent = text;
  return node;
}
const circle = (className, dot, r = dot.r) => shape('circle', { class: className, cx: dot.x, cy: dot.y, r });
const words = (className, l) => shape('text', { class: className, x: l.x, y: l.y, 'text-anchor': l.anchor, 'font-size': l.size }, l.text);

/** As tall as the state's shape needs, so a wide state leaves no big gaps and a tall one stays readable. */
function heightFor(state, width, pad) {
  const b = bounds(state.map(flatten(state)));
  return Math.round(clamp(((width - 2 * pad) * b.h) / b.w + 2 * pad, 200, 340));
}

/** The finished picture with its caption. `t` gives the page's words and `nameOf` a district's name. */
export function drawReveal(answer, districts, guesses, { t, nameOf }) {
  const width = 343, pad = 28;
  const state = districts.filter((d) => d.state === answer.state);
  const height = heightFor(state, width, pad);
  const spots = dotLayout(districts, answer, guesses, { width, height, pad, nameOf });
  const name = nameOf(answer);

  const svg = shape('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': t('reveal.picture', { name }) });
  svg.append(...spots.others.map((d) => circle(d.faint ? 'reveal-other reveal-faint' : 'reveal-other', d)));

  // A dashed trail through the guesses. It reaches the answer only if the player did.
  const trail = [...spots.guesses];
  if (guesses.some(same(answer))) trail.push(spots.answer);
  if (trail.length > 1) svg.append(shape('polyline', { class: 'reveal-trail', points: trail.map((d) => `${d.x},${d.y}`).join(' ') }));

  for (const g of spots.guesses) {
    svg.append(g.pinned
      ? shape('path', { class: 'reveal-guess', d: 'M0-8L7 6H-7Z', transform: `translate(${g.x} ${g.y}) rotate(${g.angle})` })
      : circle('reveal-guess', g));
  }
  svg.append(circle('reveal-ring', spots.answer, spots.answer.r + RING), circle('reveal-answer', spots.answer));

  const { x, y } = spots.north;
  svg.append(
    shape('path', { class: 'reveal-north', d: `M${x + 9} ${y + 18}V${y + 3}M${x + 4} ${y + 8}l5-5 5 5` }),
    shape('text', { class: 'reveal-label', x: x + 9, y: y + 32, 'text-anchor': 'middle', 'font-size': 13 }, t('reveal.north')),
    ...spots.guesses.map((g) => words('reveal-label', g.label)),
    words('reveal-label reveal-name', spots.answer.label),
  );

  const figure = document.createElement('figure');
  figure.className = 'reveal';
  const caption = document.createElement('figcaption');
  const say = (text) => {
    const p = document.createElement('p');
    p.textContent = text;
    caption.append(p);
  };
  // Names that had no room in the picture are listed here, so every number is explained.
  const unnamed = spots.guesses.filter((g) => !g.label.named);
  if (unnamed.length) say(unnamed.map((g) => `${g.number} ${nameOf(g.district)}`).join(', '));
  say([
    t('reveal.answer', { name }),
    spots.guesses.length ? t('reveal.guesses') : '',
    spots.guesses.some((g) => g.pinned) ? t('reveal.far') : '',
  ].filter(Boolean).join(' '));
  figure.append(svg, caption);
  return figure;
}
