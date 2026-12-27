// Paints the roadside scenery behind the stone. It shows a kind of landscape found in the state,
// not a real place, so it is never a clue. Everything is drawn in code: there are no image files.
// The picture is made of four layers, back to front, so css/scenery.css can slide them over each
// other for depth. Each layer is painted once and never again while it moves.
const GROUPS = {
  mountains: ['Arunachal Pradesh', 'Himachal Pradesh', 'Jammu and Kashmir', 'Ladakh', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Uttarakhand'],
  coast: ['Andhra Pradesh', 'Gujarat', 'Kerala', 'Maharashtra', 'Odisha', 'Tamil Nadu'],
  desert: ['Rajasthan'],
};
export const TERRAINS = ['mountains', 'coast', 'desert', 'plains'];
export const terrainFor = (state) => Object.keys(GROUPS).find((k) => GROUPS[k].includes(state)) || 'plains';

/** The light in India right now: dawn, day, dusk or night. */
export function timeOfDay(now) {
  const hour = ((now / 3600000 + 5.5) % 24 + 24) % 24;
  if (hour >= 5 && hour < 7) return 'dawn';
  if (hour >= 7 && hour < 17) return 'day';
  return hour >= 17 && hour < 19 ? 'dusk' : 'night';
}

// top, low: sky. air: the blue that distance fades into. mist: what lies in the valleys.
// paint: how much red, green and blue the light lets through. glow: sunlight or moonlight.
// cloud, shade: the bright and dark side of clouds. Header text sits on top, low, cloud and shade.
const LIGHT = {
  dawn: { top: '#a9c6e3', low: '#ffdcb4', air: '#c3bfd4', mist: '#fbe3cf', paint: [1, 0.88, 0.82], cool: '#6d6a94', glow: '#ffe9bd', sunX: -0.34, sunY: 0.5, cloud: '#fff3e4', shade: '#d8aeb0' },
  day: { top: '#6db3e0', low: '#e6f3f2', air: '#a5cbe3', mist: '#e4f0f2', paint: [1, 1, 0.96], cool: '#34597c', glow: '#fffbea', sunX: 0.36, sunY: 0.3, cloud: '#ffffff', shade: '#a9c2d6' },
  dusk: { top: '#a99bce', low: '#ffa35c', air: '#b787a8', mist: '#f0b08e', paint: [0.94, 0.68, 0.64], cool: '#4b3767', glow: '#ffcf86', sunX: 0.34, sunY: 0.56, cloud: '#ffd0a4', shade: '#bf8dab' },
  night: { top: '#0a1530', low: '#2f4f78', air: '#2c4a74', mist: '#46648f', paint: [0.3, 0.41, 0.58], cool: '#0a1836', glow: '#c9dcff', sunX: 0.35, sunY: 0.36, cloud: '#526b93', shade: '#223a5e' },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const css = (c, alpha = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha})`;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (from, to, v) => { const t = clamp((v - from) / (to - from)); return t * t * (3 - 2 * t); };

function random(seed) {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Layered noise, 0 to 1. With sharp set it makes creases, like rock. */
function rough(x, y, octaves, sharp = false) {
  let sum = 0, size = 0.5, total = 0;
  for (let i = 0; i < octaves; i++) {
    const n = noise(x + i * 17, y + i * 31);
    sum += size * (sharp ? 1 - Math.abs(2 * n - 1) : n);
    total += size;
    size /= 2;
    const turned = 1.6 * x - 1.2 * y; // twice as fine, and turned so no grid shows
    y = 1.2 * x + 1.6 * y;
    x = turned;
  }
  return sum / total;
}

/**
 * The layers of a scene, back to front. Each covers the part of the view from top to top + height.
 * Clouds are painted twice side by side, so they can drift for ever, and they are soft enough
 * to need only half the detail.
 */
export function sceneLayers({ height, roadY }) {
  const from = (above) => Math.max(0, roadY - above);
  return [
    { name: 'sky', top: 0, height: roadY, copies: 1, detail: 1 },
    { name: 'clouds', top: 0, height: Math.round(roadY * 0.75), copies: 2, detail: 0.5 },
    { name: 'far', top: from(236), height: roadY - from(236), copies: 1, detail: 1 },
    { name: 'near', top: from(160), height: height - from(160), copies: 1, detail: 1 },
  ];
}

/** Paints all layers on one canvas, in one go. */
export function paintScene(ctx, scene) {
  for (const { name } of sceneLayers(scene)) { const steps = paintLayer(ctx, name, scene); while (!steps.next().done); }
}

/**
 * Paints one layer in small steps: it yields often, so the caller can take a break between steps.
 * The road's top edge is at roadY, and the stone stands at the centre, stoneWidth wide,
 * so the best details go beside it on any screen.
 */
export function* paintLayer(ctx, layer, { width: w, height: h, roadY, stoneWidth, terrain, time, copies = 1 }) {
  const light = LIGHT[time], rand = random(terrain.length * 7919 + layer.length);
  const night = time === 'night', lowSun = time === 'dawn' || time === 'dusk';
  const air = rgb(light.air), haze = rgb(light.mist), cool = rgb(light.cool), glow = rgb(light.glow);
  const cx = w / 2, side = stoneWidth / 2;
  const sun = { x: cx + Math.min(w * Math.abs(light.sunX), 380) * Math.sign(light.sunX), y: roadY * light.sunY };
  const sunSide = Math.sign(light.sunX);

  // Colours. Distance makes things paler and bluer, light sides are warm and shadows are cool.
  const lit = (hex, depth = 0) => mix(rgb(hex).map((v, i) => v * light.paint[i]), air, depth);
  const inLight = (hex, depth) => mix(lit(hex), glow, night ? 0.1 : 0.14).map((v, i) => v + (air[i] - v) * depth);
  const inShade = (hex, depth) => mix(mix(lit(hex), cool, 0.28), air, depth);
  const dim = mix(cool, [6, 12, 20], night ? 0.8 : 0.5); // shadow on the ground
  const nearSun = (x) => Math.exp(-(((x - sun.x) / 170) ** 2)) * (lowSun ? 0.3 : 0.14);

  const line = (x1, y1, x2, y2, colour, size) => {
    ctx.strokeStyle = colour; ctx.lineWidth = size;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const dab = (x, y, rx, ry, colour) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };
  /** A round glow that fades with no visible edge. */
  const soft = (x, y, r, colour, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, css(colour, alpha * (1 - smooth(0, 1, t))));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  /** The same, flattened to lie on the ground. */
  const pool = (x, y, rx, ry, colour, alpha) => { ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); soft(0, 0, rx, colour, alpha); ctx.restore(); };
  const shadow = (x, y, size) => {
    const long = lowSun ? 1.5 : 0.9; // a low sun throws long shadows
    pool(x - sunSide * size * 0.45 * long, y, size * long, size * 0.13, dim, 0.5);
    pool(x, y, size * 0.4, size * 0.08, dim, 0.55);
  };

  /**
   * Land with light and shadow on its slopes. colour(shade, x, y, top) returns an rgb list.
   * Mist thickens towards the bottom, in uneven wisps, so the next hill stands in front of it.
   */
  function* land(top, bottom, { scale, sharp = false, colour, mist = 0, mistSize = 40, rim = 0, cell = 1.5 }) {
    for (let x = 0; x < w; x += cell) {
      const crest = top(x), next = top(x + cell), start = Math.max(crest, next), warm = nearSun(x);
      const facing = clamp((top(x + 7 * sunSide) - top(x - 7 * sunSide)) / 14, -1, 1); // does this side of the hill see the sun?
      for (let y = start; y < bottom; y += cell) {
        const px = (x - cx) / scale, py = y / (scale * 0.7), below = y - start;
        const slope = (rough(px, py, 3, sharp) - rough(px + 0.09 * sunSide, py - 0.05, 3, sharp)) * 4.5;
        const shade = clamp(0.5 + slope + facing * 0.42 * Math.exp(-below / 45));
        let c = mix(colour(shade, x, y, start), glow, warm * (0.4 + 0.6 * shade));
        if (below < 3) c = mix(c, glow, rim * clamp(0.45 + facing) * (1 - below / 3));
        if (mist) c = mix(c, haze, mist * smooth(bottom - mistSize, bottom, y + 16 * (noise(x / 42, y / 11) - 0.5)));
        if (y === start) line(x, crest + 0.8, x + cell + 0.2, next + 0.8, css(c), 1.8); // a smooth skyline, with no steps
        ctx.fillStyle = css(c);
        ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
      }
      yield;
    }
  }
  const ridge = (base, size, scale, seed, sharp = false) => (x) => base - size * rough((x - cx) / scale + seed, seed, 5, sharp);
  const slopes = (dark, bright, depth) => {
    const a = inShade(dark, depth), b = inLight(bright, depth);
    return (shade) => mix(a, b, shade);
  };

  /** Places beside the stone first, then further out across wide screens. */
  function* beside(gap, step, draw) {
    for (const s of [-1, 1]) {
      for (let i = 0, x = side + gap; x < cx + 60; i++, x += step * (0.8 + rand() * 0.5)) { draw(cx + s * x, i, s); yield; }
    }
  }

  function sky() {
    const top = rgb(light.top), low = rgb(light.low), g = ctx.createLinearGradient(0, 0, 0, roadY * 0.8);
    g.addColorStop(0, css(top)); g.addColorStop(0.45, css(mix(top, low, 0.36))); g.addColorStop(1, css(low));
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, roadY);
    if (night) {
      for (let i = 0; i < w / 4; i++) {
        const s = rand() ** 4 * 1.1 + 0.35, x = rand() * w, y = rand() * roadY * 0.65, most = y < roadY * 0.34 ? 0.3 : 0.85; // faint behind the header text
        dab(x, y, s, s, css(mix([255, 255, 255], rand() > 0.5 ? [255, 226, 190] : [180, 208, 255], 0.5), 0.15 + rand() * (most - 0.15)));
      }
      pool(cx, roadY * 0.78, w * 0.7, roadY * 0.3, rgb(light.air), 0.7);
      soft(sun.x, sun.y, 130, glow, 0.2); soft(sun.x, sun.y, 44, glow, 0.35);
      dab(sun.x, sun.y, 12, 12, '#eef2fb');
      for (const [dx, dy, r] of [[-4, -3, 3], [4, 2, 2.4], [-1, 5, 2], [3, -6, 1.5], [-6, 3, 1.4]]) dab(sun.x + dx, sun.y + dy, r, r, 'rgba(150,165,195,.35)');
    } else {
      if (lowSun) pool(sun.x, sun.y + 24, 300, 90, glow, 0.75); // light spreads along the horizon
      soft(sun.x, sun.y, lowSun ? 170 : 150, glow, lowSun ? 0.7 : 0.6);
      soft(sun.x, sun.y, 40, [255, 255, 255], 0.9);
      dab(sun.x, sun.y, 11, 11, css(mix(glow, [255, 255, 255], 0.75)));
    }
  }

  /** Heaped clouds: flat and shaded below, bright on top and towards the sun. */
  function* clouds() {
    const bright = rgb(light.cloud), dark = rgb(light.shade), strength = night ? 0.4 : 0.62;
    const everywhere = (x, r, draw) => { for (let c = -1; c <= copies; c++) if (x + c * w + r > 0 && x + c * w - r < w * copies) draw(x + c * w); };
    const count = Math.max(3, Math.round(w / 170));
    for (let i = 0; i < count; i++) {
      const x = ((i + 0.5 + (rand() - 0.5) * 0.5) / count) * w, y = roadY * (i % 2 ? 0.53 : 0.46) + rand() * 10, size = i % 2 ? 24 + rand() * 12 : 40 + rand() * 14, tallest = 1.5 + rand() * 3;
      const heaps = Array.from({ length: 7 }, (_, j) => ({ dx: ((j - 3) / 3) * size * 1.2 + (rand() - 0.5) * size * 0.2, r: size * (0.2 + 0.37 * Math.exp(-(((j - tallest) / 1.7) ** 2))) * (0.8 + rand() * 0.35) }));
      const puff = (dx, dy, r, colour, alpha) => everywhere(x + dx, r, (at) => soft(at, y + dy, r, colour, alpha));
      everywhere(x, size * 3, (at) => pool(at, y + 2, size * 2.6, size * 0.2, mix(dark, bright, 0.4), strength * 0.55));
      for (const { dx, r } of heaps) puff(dx, -r * 0.4, r * 1.15, dark, strength * 0.6);
      for (const { dx, r } of heaps) {
        for (let j = 0; j < 10; j++) {
          const angle = -Math.PI * rand(), d = r * (0.25 + rand() * 0.5);
          puff(dx + Math.cos(angle) * d + sunSide * r * 0.12, -r * 0.45 + Math.sin(angle) * d, r * (0.36 + rand() * 0.34), mix(dark, bright, 0.55 - Math.sin(angle) * 0.45), strength);
        }
      }
      yield;
    }
  }

  function* grass(top, dark, bright, tall) {
    const a = inShade(dark, 0), b = inLight(bright, 0);
    for (let i = 0; i < w * 4.5; i++) {
      const x = rand() * w, t = rand(), y = top(x) + t * (roadY - top(x) + 2), size = tall * (0.35 + t * 0.65) * (0.6 + rand() * 0.6);
      line(x, y, x + (rand() - 0.4) * size * 0.6, y - size, css(mix(a, b, clamp(rand() * 0.8 + noise(x / 23, y / 9) * 0.4 + nearSun(x) * 0.6))), 0.9);
      if (i % 100 === 0) yield;
    }
  }

  function pine(x, y, size, depth) {
    const dark = inShade('#14301f', depth), bright = inLight('#6a9a55', depth);
    if (size > 30) shadow(x, y, size * 0.5);
    line(x, y, x, y - size * 0.9, css(lit('#4a3726', depth)), size * 0.045);
    for (let i = 0; i < size * 7; i++) {
      const t = rand(), tier = (t * 9) % 1, reach = size * 0.24 * (1 - t) * (0.5 + 0.6 * (1 - tier)) + 1;
      const dx = (rand() * 2 - 1) * reach, yy = y - size * (0.12 + t * 0.88);
      const shade = clamp(0.3 + (dx / reach) * sunSide * 0.5 + rand() * 0.3 - (1 - tier) * 0.15 + t * 0.12);
      line(x + dx * 0.5, yy, x + dx, yy + size * 0.045 + Math.abs(dx) * 0.22, css(mix(dark, bright, shade)), Math.max(0.7, size * 0.022));
    }
  }

  function tree(x, y, size, depth) {
    const trunk = lit('#5b4632', depth), dark = inShade('#1c3d1d', depth), bright = inLight('#9cc052', depth);
    if (size > 20) shadow(x, y, size * 0.6);
    line(x, y, x, y - size * 0.55, css(trunk), size * 0.075);
    if (size > 20) line(x + sunSide * size * 0.022, y, x + sunSide * size * 0.022, y - size * 0.5, css(inLight('#a5835c', depth)), size * 0.02);
    for (const s of [-1, 1, 0.4]) line(x, y - size * 0.35, x + s * size * 0.22, y - size * 0.68, css(trunk), size * 0.04);
    const puffs = Array.from({ length: 9 }, (_, i) => [x + (rand() * 2 - 1) * size * 0.34, y - size * (0.6 + (i / 9) * 0.32), size * (0.17 + rand() * 0.08)]);
    for (const [px, py, r] of puffs) {
      for (let i = 0; i < Math.max(6, size * 1.6); i++) {
        const angle = rand() * 7, d = Math.sqrt(rand()) * r, dx = Math.cos(angle) * d, dy = Math.sin(angle) * d * 0.8;
        const crown = ((px + dx - x) * sunSide * 0.7 - (py + dy - (y - size * 0.76))) / size; // the whole crown is lit from the sun's side too
        const shade = clamp(0.34 + (dx * sunSide * 0.5 - dy) / r * 0.36 + crown * 0.75 + (rand() - 0.5) * 0.36);
        dab(px + dx, py + dy, size * 0.028 + 0.4, size * 0.02 + 0.35, css(mix(dark, bright, shade)));
      }
    }
  }

  function palm(x, y, size, lean) {
    const bark = lit('#8a6f50'), barkDark = inShade('#4b3a29', 0), barkLit = inLight('#b99a72', 0), dark = inShade('#1d4a25', 0), bright = inLight('#9cc852', 0);
    shadow(x, y, size * 0.4);
    const at = (t) => [x + lean * size * 0.22 * t * t, y - size * 0.78 * t];
    for (let i = 0; i < 40; i++) {
      const [x1, y1] = at(i / 40), [x2, y2] = at((i + 1) / 40), thick = size * (0.062 - 0.026 * (i / 40)), edge = sunSide * thick * 0.28;
      line(x1, y1, x2, y2, css(i % 3 ? bark : barkDark), thick);
      line(x1 - edge, y1, x2 - edge, y2, css(barkDark, 0.45), thick * 0.4);
      line(x1 + edge, y1, x2 + edge, y2, css(barkLit, 0.7), thick * 0.3);
    }
    const [tx, ty] = at(1);
    for (let f = 0; f < 10; f++) {
      const angle = -3.15 + (f / 9) * 3.15 + (rand() - 0.5) * 0.25, long = size * (0.36 + rand() * 0.12);
      const ex = tx + Math.cos(angle) * long, ey = ty + Math.sin(angle) * long * 0.55 + long * 0.42;
      const mx = tx + Math.cos(angle) * long * 0.6, my = ty + Math.sin(angle) * long * 0.75 - long * 0.12;
      for (let i = 1; i <= 26; i++) {
        const t = i / 26, u = 1 - t;
        const px = u * u * tx + 2 * u * t * mx + t * t * ex, py = u * u * ty + 2 * u * t * my + t * t * ey;
        const leaf = size * 0.075 * Math.sin(Math.PI * clamp(t * 0.85 + 0.12)), shade = 0.3 + Math.cos(angle) * sunSide * 0.3 + rand() * 0.4;
        line(px, py, px + Math.cos(angle) * leaf * 0.5 - leaf * 0.25, py + leaf, css(mix(dark, bright, clamp(shade - 0.12))), 1);
        line(px, py, px + Math.cos(angle) * leaf * 0.7 + leaf * 0.25, py + leaf * 0.7, css(mix(dark, bright, clamp(shade + 0.12))), 1);
      }
    }
    for (const dx of [-2, 1.5, 0]) dab(tx + dx, ty + 2.5, size * 0.022, size * 0.025, css(lit('#6b5a2a')));
  }

  function camel(x, y, size, face) {
    const body = lit('#a97a48'), dark = inShade('#6d4a2a', 0);
    shadow(x, y, size * 0.7);
    ctx.save(); ctx.translate(x, y); ctx.scale((face * size) / 50, size / 50);
    ctx.lineCap = 'round';
    for (const [lx, c] of [[-13, dark], [8, dark], [-17, body], [12, body]]) { line(lx, -22, lx + 1, -11, css(c), 3.6); line(lx + 1, -11, lx, 0, css(c), 2.2); }
    const g = ctx.createLinearGradient(0, -46, 0, -14);
    g.addColorStop(0, css(mix(body, glow, night ? 0.18 : 0.4))); g.addColorStop(0.45, css(body)); g.addColorStop(1, css(dark));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(-21, -20);
    ctx.bezierCurveTo(-24, -32, -14, -33, -9, -35); ctx.bezierCurveTo(-5, -48, 1, -48, 4, -35);
    ctx.bezierCurveTo(12, -34, 15, -31, 19, -29); ctx.bezierCurveTo(24, -29, 24, -39, 25, -46);
    ctx.bezierCurveTo(27, -51, 32, -50, 37, -46); ctx.bezierCurveTo(38, -43, 34, -43, 30, -43);
    ctx.bezierCurveTo(30, -32, 27, -20, 17, -18); ctx.bezierCurveTo(5, -13, -12, -14, -21, -20);
    ctx.fill();
    line(-20, -26, -23, -14, css(dark), 1.4);
    line(26, -49, 25, -52, css(dark), 1.8);
    ctx.restore(); ctx.lineCap = 'butt';
  }

  const scenes = {
    mountains: {
      * far() {
        yield* land(ridge(roadY - 78, 92, 88, 7.4, true), roadY - 84, { scale: 46, sharp: true, cell: 2, colour: slopes('#6d87a6', '#d5e0ea', 0.74), mist: 0.7, mistSize: 60 });
        const rock = inShade('#46566b', 0.3), rockLit = inLight('#a3a7ab', 0.2), snowDark = inShade('#9db8da', 0.14), snow = inLight('#ffffff', 0.02);
        yield* land(ridge(roadY - 42, 175, 120, 3.2, true), roadY - 50, { scale: 34, sharp: true, rim: 0.5, mist: 0.9, mistSize: 64, colour: (shade, x, y, top) => {
          const snowLine = 26 + 34 * noise(x / 15, 4) + 26 * shade;
          return mix(mix(rock, rockLit, shade), mix(snowDark, snow, smooth(0.1, 0.85, shade)), clamp((snowLine - (y - top)) / 12));
        } });
      },
      * near() {
        const middle = ridge(roadY - 42, 74, 95, 8.1);
        yield* land(middle, roadY - 24, { scale: 20, colour: slopes('#2c5148', '#7fa06c', 0.36), mist: 0.85, mistSize: 44, rim: 0.3 });
        const near = ridge(roadY - 12, 34, 120, 5.5);
        yield* land(near, roadY, { scale: 16, colour: slopes('#274a2c', '#86a850', 0.05), rim: 0.4 });
        for (let i = 0; i < w / 7; i++) { const x = rand() * w; pine(x, near(x) + 5 + rand() * 4, 13 + rand() * 9, 0.24); yield; }
        yield* grass((x) => near(x) + 8, '#26472a', '#9dbb5a', 6);
        yield* beside(26, 84, (x, i) => pine(x, roadY - 5 - (i % 3) * 3, 72 - (i % 3) * 13, 0));
      },
    },
    coast: {
      * far() {
        const horizon = roadY - 92, g = ctx.createLinearGradient(0, horizon, 0, roadY - 24);
        yield* land(ridge(horizon + 6, 50, 120, 9.1), horizon + 1, { scale: 30, cell: 2, colour: slopes('#5d8296', '#a9c4bd', 0.72), mist: 0.5, mistSize: 20 });
        yield* land(ridge(horizon + 10, 40, 160, 2.4), horizon + 1, { scale: 24, colour: slopes('#3f6d63', '#93b387', 0.46), mist: 0.6, mistSize: 14, rim: 0.3 });
        g.addColorStop(0, css(mix(lit('#6fb0c8', 0.5), haze, 0.3))); g.addColorStop(0.3, css(lit('#2f8fae', 0.12))); g.addColorStop(0.7, css(lit('#2fa0ae'))); g.addColorStop(1, css(lit('#8ad6cc')));
        ctx.fillStyle = g; ctx.fillRect(0, horizon, w, 92);
        for (let i = 0; i < w * 1.8; i++) {
          const t = rand() ** 1.5, x = rand() * w, y = horizon + 1 + t * 62, long = 3 + t * 20;
          line(x, y, x + long, y + (rand() - 0.5), rand() > 0.5 ? css(inLight('#d9f3f2', 0), 0.1 + t * 0.26) : css(inShade('#155a75', 0), 0.12 + t * 0.2), 0.6 + t);
        }
        yield;
        // Sparkles under the sun or moon: a narrow path that widens towards us.
        for (let i = 0; i < 230; i++) { const t = rand() ** 1.3, x = sun.x + (rand() + rand() - 1) * (9 + t * 40), long = 1.5 + t * 8; line(x - long, horizon + 1 + t * 60, x + long, horizon + 1 + t * 60, css(mix(glow, [255, 255, 255], 0.35), 0.75 * (1 - t * 0.55)), 0.7 + t * 0.8); }
        const boat = cx - side - 34; // a small fishing boat
        pool(boat, horizon + 19, 17, 3, cool, 0.5);
        ctx.fillStyle = css(lit('#4a2f22')); ctx.beginPath(); ctx.moveTo(boat - 11, horizon + 13); ctx.quadraticCurveTo(boat, horizon + 20, boat + 12, horizon + 12); ctx.lineTo(boat + 8, horizon + 17); ctx.lineTo(boat - 7, horizon + 18); ctx.fill();
        ctx.fillStyle = css(inLight('#f3ead6', 0.05)); ctx.beginPath(); ctx.moveTo(boat, horizon + 13); ctx.lineTo(boat + 1, horizon - 9); ctx.quadraticCurveTo(boat + 12, horizon + 2, boat + 10, horizon + 11); ctx.fill();
      },
      * near() {
        const shore = (x) => roadY - 33 + 5 * Math.sin((x - cx) / 95) + 3 * Math.sin((x - cx) / 31);
        const wet = inShade('#9a7a58', 0.12), sand = slopes('#c39c66', '#f6e0b2', 0);
        yield* land(shore, roadY, { scale: 9, colour: (shade, x, y, top) => mix(mix(wet, haze, 0.18), sand(shade), smooth(3, 10, y - top + 3 * noise(x / 12, 2))) });
        for (const [dy, alpha] of [[-1, 0.95], [-7, 0.6], [-14, 0.35]]) for (let x = 0; x < w; x += 2) line(x, shore(x) + dy + 2 * noise(x / 9, dy), x + 2.4, shore(x + 2) + dy + 2 * noise((x + 2) / 9, dy), css(lit('#ffffff'), alpha * (0.4 + 0.6 * noise(x / 14, dy + 9))), 1.7);
        yield* grass(() => roadY - 9, '#3c6330', '#b5cb60', 8);
        yield* beside(30, 128, (x, i, s) => palm(x, roadY - 5 - (i % 2) * 6, 128 - (i % 3) * 14, i % 2 ? -s : s));
      },
    },
    desert: {
      * far() {
        yield* land(dune(roadY - 74, 62, 150, 5.9), roadY - 60, { scale: 60, cell: 2, colour: sand('#c0946a', '#f0d6a8', 0.62, 11), mist: 0.6, mistSize: 40 });
        yield* land(dune(roadY - 56, 62, 210, 1.3), roadY - 20, { scale: 60, colour: sand('#b07a48', '#f3d090', 0.32, 1), mist: 0.8, mistSize: 56, rim: 0.5 });
      },
      * near() {
        yield* land(dune(roadY - 34, 46, 170, 4.2), roadY - 6, { scale: 50, colour: sand('#9c6236', '#f1c47c', 0.1, 5), mist: 0.35, mistSize: 26, rim: 0.6 });
        const camels = w > 760 ? [[side + 160, 34, 38], [side + 215, 35, 35], [-side - 230, 33, 36]] : [];
        for (const [dx, up, size] of [[-side - 33, 29, 40], [side + 30, 31, 34], ...camels]) camel(cx + dx, roadY - up, size, 1);
        yield* land(dune(roadY - 8, 22, 140, 7.7), roadY, { scale: 40, colour: sand('#8c5730', '#eebb70', 0, 9), rim: 0.6 });
        yield* beside(20, 95, (x) => { for (let i = 0; i < 46; i++) { const s = rand() * 2 - 1; line(x + s * 4, roadY - 3, x + s * 15, roadY - 5 - (1 - s * s) * 15 * (0.4 + rand() * 0.6), css(mix(inShade('#5d6132', 0), inLight('#c4b868', 0), clamp(rand() * 0.8 + s * sunSide * 0.3))), 0.9); } });
      },
    },
    plains: {
      * far() {
        yield* land(ridge(roadY - 62, 84, 130, 14.6), roadY - 62, { scale: 40, cell: 2, colour: slopes('#6f93a4', '#b5cdc9', 0.72), mist: 0.7, mistSize: 44 });
        yield* land(ridge(roadY - 56, 50, 190, 6.3), roadY - 40, { scale: 40, colour: slopes('#4f8074', '#a5c398', 0.5), mist: 0.9, mistSize: 40, rim: 0.25 });
      },
      * near() {
        const fields = ['#93b04a', '#d2be5c', '#6f9f45', '#b0c054', '#5e9142'].map((c) => lit(c)), soil = lit('#33521f'), straw = inLight('#f0e6a0', 0.1), flat = roadY - 56;
        for (let i = 0; i < w / 5; i++) { tree(rand() * w, flat + 2 + rand() * 2, 9 + rand() * 6, 0.6); yield; }
        yield* land(() => flat, roadY - 8, { scale: 14, colour: (shade, x, y) => {
          const t = (y - flat) / 48, across = (x - cx) / (0.35 + t * 1.5); // furrows run to the horizon
          const field = fields[Math.floor(hash(Math.floor(across / 92 + 50), Math.floor(Math.sqrt(t) * 4.5)) * fields.length)];
          const furrow = 0.5 + 0.5 * Math.sin(across * 1.05), far = 0.5 * (1 - t) ** 1.5;
          const c = mix(mix(mix(field, soil, 0.38 * furrow * clamp(t * 3)), air, far), straw, (shade - 0.35) * 0.3);
          return mix(c, haze, 0.55 * (1 - smooth(0, 0.3, t + 0.14 * noise(x / 50, 3))));
        } });
        for (let i = 0; i < w / 14; i++) { tree(rand() * w, flat + 10 + rand() * 6, 13 + rand() * 9, 0.32); yield; }
        yield* grass(() => roadY - 15, '#365a26', '#b3ca58', 8);
        yield* beside(32, 138, (x, i) => tree(x, roadY - 6 - (i % 2) * 8, 98 - (i % 3) * 16, 0));
      },
    },
  };
  function dune(base, size, scale, seed) {
    return (x) => base - size * rough((x - cx) / scale + seed, seed, 2) - size * 0.25 * Math.sin((x - cx) / scale * 1.7 + seed);
  }
  /** Sand with sharp-edged shadow sides and wind ripples. */
  function sand(dark, bright, depth, seed) {
    const a = inShade(dark, depth), b = inLight(bright, depth);
    return (shade, x, y, top) => {
      const face = smooth(0.4, 0.56, noise((x + (y - top) * 1.3 * sunSide) / 62 + seed, 3));
      const ripple = Math.sin((y - top) * 1.15 + 3 * noise(x / 26, y / 30) * 3);
      return mix(a, b, clamp(0.12 + face * 0.72 + (shade - 0.5) * 0.4 + 0.09 * ripple - (y - top) / 300));
    };
  }

  /** The road with a dusty edge, and the shadow that makes the stone stand on the ground. */
  function* road() {
    ctx.fillStyle = css(lit(night ? '#7c8488' : '#62676a')); ctx.fillRect(0, roadY, w, h - roadY);
    const g = ctx.createLinearGradient(0, roadY, 0, h);
    g.addColorStop(0, css(cool, 0.3)); g.addColorStop(0.5, css(cool, 0)); g.addColorStop(1, css(cool, 0.25));
    ctx.fillStyle = g; ctx.fillRect(0, roadY, w, h - roadY);
    for (let i = 0; i < w * (h - roadY) * 0.16; i++) { ctx.fillStyle = rand() > 0.55 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.16)'; ctx.fillRect(rand() * w, roadY + rand() * (h - roadY), 1.1, 1.1); if (i % 200 === 0) yield; }
    const dust = lit('#c2a77a');
    for (let x = 0; x < w; x += 1.5) { ctx.fillStyle = css(dust, 0.85); ctx.fillRect(x, roadY - 1, 1.6, 2 + 4 * noise(x / 7, 1)); }
    for (let x = 0; x < w; x += 2) { ctx.fillStyle = css(lit('#f4f3ea'), 0.45 + 0.5 * noise(x / 6, 5)); ctx.fillRect(x, roadY + 7, 2.1, 2.2); }
    pool(cx - sunSide * side * (lowSun ? 0.55 : 0.4), roadY, side * 1.6, 15, dim, 0.8);
    pool(cx, roadY + 1, side * 1.08, 5, [10, 16, 20], 0.8);
  }

  if (layer === 'sky') { sky(); yield; }
  else if (layer === 'clouds') yield* clouds();
  else yield* scenes[terrain][layer]();
  if (layer === 'near') yield* road();
}
