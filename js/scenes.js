// Paints the roadside scenery behind the stone. It shows a kind of landscape found in the state,
// not a real place, so it is never a clue. Everything is drawn in code: there are no image files.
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

// top, low: sky. haze: what distance fades into. tint, amount: the colour of the light on everything.
const LIGHT = {
  dawn: { top: '#b4cde4', low: '#ffdcb4', haze: '#f3d6bf', tint: '#e59a72', amount: 0.2, glow: '#fff0cf', sunX: -0.34, sunY: 0.5, cloud: '#fff1e2', shade: '#d9a9a0' },
  day: { top: '#86c0e2', low: '#e9f3ef', haze: '#cfe3e8', tint: '#fff4d6', amount: 0.05, glow: '#fffbe8', sunX: 0.36, sunY: 0.3, cloud: '#ffffff', shade: '#b9ccd8' },
  dusk: { top: '#bda9cc', low: '#ffa765', haze: '#e9a583', tint: '#7b3c55', amount: 0.34, glow: '#ffe0a0', sunX: 0.34, sunY: 0.56, cloud: '#ffc9a0', shade: '#a5718f' },
  night: { top: '#0a1530', low: '#2b476b', haze: '#263e60', tint: '#0b1a35', amount: 0.68, glow: '#e8eefc', sunX: 0.35, sunY: 0.32, cloud: '#4a6186', shade: '#1d3050' },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, alpha = 1) => `rgba(${c.map(Math.round).join(',')},${alpha})`;
const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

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
    const n = noise(x * 2 ** i + i * 17, y * 2 ** i + i * 31);
    sum += size * (sharp ? 1 - Math.abs(2 * n - 1) : n);
    total += size;
    size /= 2;
  }
  return sum / total;
}

/**
 * Paints a whole scene. The road's top edge is at roadY, and the stone stands at the centre,
 * stoneWidth wide, so the best details go beside it on any screen.
 */
export function paintScene(ctx, { width: w, height: h, roadY, stoneWidth, terrain, time }) {
  const light = LIGHT[time], rand = random(terrain.length * 7919);
  const haze = rgb(light.haze), tint = rgb(light.tint), night = time === 'night';
  const lit = (hex, depth = 0) => mix(mix(rgb(hex), tint, light.amount), haze, depth);
  const cx = w / 2, side = stoneWidth / 2;
  const sun = { x: cx + Math.min(w * Math.abs(light.sunX), 380) * Math.sign(light.sunX), y: roadY * light.sunY };
  const sunSide = Math.sign(light.sunX);
  const cell = 1.5;

  const line = (x1, y1, x2, y2, colour, size) => {
    ctx.strokeStyle = colour; ctx.lineWidth = size;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const dab = (x, y, rx, ry, colour) => { ctx.fillStyle = colour; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 7); ctx.fill(); };
  const soft = (x, y, r, colour, alpha) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(colour, alpha)); g.addColorStop(1, css(colour, 0));
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };

  /** Land with light and shadow on its slopes. colour(shade, x, y, top) returns an rgb list. */
  function land(top, bottom, scale, sharp, colour) {
    for (let x = 0; x < w; x += cell) {
      const start = top(x);
      for (let y = start; y < bottom; y += cell) {
        const px = (x - cx) / scale, py = y / (scale * 0.7);
        const slope = (rough(px, py, 4, sharp) - rough(px + 0.09 * sunSide, py - 0.05, 4, sharp)) * 4.5;
        ctx.fillStyle = css(colour(clamp(0.5 + slope), x, y, start));
        ctx.fillRect(x, y, cell + 0.4, cell + 0.4);
      }
    }
  }
  const ridge = (base, size, scale, seed, sharp = false) => (x) => base - size * rough((x - cx) / scale + seed, seed, 5, sharp);
  const slopes = (dark, bright, depth) => {
    const a = lit(dark, depth), b = lit(bright, depth);
    return (shade) => mix(a, b, shade);
  };
  const mist = (y, size, alpha) => {
    const g = ctx.createLinearGradient(0, y - size, 0, y + size * 0.4);
    g.addColorStop(0, css(haze, 0)); g.addColorStop(0.7, css(haze, alpha)); g.addColorStop(1, css(haze, 0));
    ctx.fillStyle = g; ctx.fillRect(0, y - size, w, size * 1.4);
  };

  /** Places beside the stone first, then further out across wide screens. */
  function beside(gap, step, draw) {
    for (const s of [-1, 1]) {
      for (let i = 0, x = side + gap; x < cx + 60; i++, x += step * (0.8 + rand() * 0.5)) draw(cx + s * x, i, s);
    }
  }

  function sky() {
    const g = ctx.createLinearGradient(0, 0, 0, roadY * 0.8);
    g.addColorStop(0, light.top); g.addColorStop(0.45, css(mix(rgb(light.top), rgb(light.low), 0.4))); g.addColorStop(1, light.low);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (night) {
      for (let i = 0; i < w / 5; i++) { const s = rand() ** 3 * 1.1 + 0.4; dab(rand() * w, rand() * roadY * 0.6, s, s, `rgba(255,255,255,${0.25 + rand() * 0.6})`); }
      soft(sun.x, sun.y, 70, rgb(light.glow), 0.28);
      dab(sun.x, sun.y, 12, 12, '#eef2fb');
      for (const [dx, dy, r] of [[-4, -3, 3], [4, 2, 2.4], [-1, 5, 2]]) dab(sun.x + dx, sun.y + dy, r, r, 'rgba(150,165,195,.4)');
    } else {
      soft(sun.x, sun.y, time === 'day' ? 120 : 190, rgb(light.glow), 0.85);
      soft(sun.x, sun.y, 26, [255, 255, 255], 1);
      dab(sun.x, sun.y, 10, 10, css(mix(rgb(light.glow), [255, 255, 255], 0.6)));
    }
    const bright = rgb(light.cloud), dark = rgb(light.shade);
    for (let i = 0; i < Math.max(4, w / 190); i++) {
      const x = ((i * 0.382 + 0.06) % 1) * w, y = roadY * (0.28 + rand() * 0.26), size = 26 + rand() * 34;
      for (let j = 0; j < 46; j++) {
        const t = rand() * 2 - 1, up = rand() * (1 - t * t);
        soft(x + t * size * 1.6, y - up * size * 0.55, size * (0.16 + 0.24 * (1 - t * t)), mix(dark, bright, clamp(up + 0.35)), night ? 0.12 : 0.24);
      }
    }
  }

  function grass(top, dark, bright, tall) {
    const a = lit(dark), b = lit(bright);
    for (let i = 0; i < w * 4.5; i++) {
      const x = rand() * w, t = rand(), y = top(x) + t * (roadY - top(x) + 2), size = tall * (0.35 + t * 0.65) * (0.6 + rand() * 0.6);
      line(x, y, x + (rand() - 0.4) * size * 0.6, y - size, css(mix(a, b, clamp(rand() * 0.8 + noise(x / 23, y / 9) * 0.4))), 0.9);
    }
  }
  const shadow = (x, y, size) => { for (let i = 3; i > 0; i--) dab(x - sunSide * size * 0.3, y, size * i * 0.33, size * i * 0.05, night ? 'rgba(0,5,15,.16)' : 'rgba(20,35,25,.13)'); };

  function pine(x, y, size, depth) {
    const dark = lit('#14301f', depth), bright = lit('#5a8a4e', depth);
    shadow(x, y, size * 0.5);
    line(x, y, x, y - size * 0.9, css(lit('#4a3726', depth)), size * 0.045);
    for (let i = 0; i < size * 7; i++) {
      const t = rand(), tier = (t * 9) % 1, reach = size * 0.24 * (1 - t) * (0.5 + 0.6 * (1 - tier)) + 1;
      const dx = (rand() * 2 - 1) * reach, yy = y - size * (0.12 + t * 0.88);
      const shade = clamp(0.35 + (dx / reach) * sunSide * 0.4 + rand() * 0.35 - (1 - tier) * 0.15);
      line(x + dx * 0.5, yy, x + dx, yy + size * 0.045 + Math.abs(dx) * 0.22, css(mix(dark, bright, shade)), Math.max(0.7, size * 0.022));
    }
  }

  function tree(x, y, size, depth) {
    const trunk = lit('#5b4632', depth), dark = lit('#1c3d1d', depth), bright = lit('#8bb04c', depth);
    if (size > 20) shadow(x, y, size * 0.7);
    line(x, y, x, y - size * 0.55, css(trunk), size * 0.075);
    for (const s of [-1, 1, 0.4]) line(x, y - size * 0.35, x + s * size * 0.22, y - size * 0.68, css(trunk), size * 0.04);
    const puffs = Array.from({ length: 9 }, (_, i) => [x + (rand() * 2 - 1) * size * 0.34, y - size * (0.6 + (i / 9) * 0.32), size * (0.17 + rand() * 0.08)]);
    for (const [px, py, r] of puffs) {
      for (let i = 0; i < Math.max(10, size * 1.6); i++) {
        const angle = rand() * 7, d = Math.sqrt(rand()) * r, dx = Math.cos(angle) * d, dy = Math.sin(angle) * d * 0.8;
        const shade = clamp(0.38 + (dx * sunSide * 0.5 - dy) / r * 0.42 + (rand() - 0.5) * 0.4);
        dab(px + dx, py + dy, size * 0.028 + 0.4, size * 0.02 + 0.35, css(mix(dark, bright, shade)));
      }
    }
  }

  function palm(x, y, size, lean) {
    const bark = lit('#7d6549'), barkDark = lit('#4b3a29'), dark = lit('#1d4a25'), bright = lit('#8fba4a');
    shadow(x, y, size * 0.4);
    const at = (t) => [x + lean * size * 0.22 * t * t, y - size * 0.78 * t];
    for (let i = 0; i < 40; i++) {
      const [x1, y1] = at(i / 40), [x2, y2] = at((i + 1) / 40);
      line(x1, y1, x2, y2, css(i % 3 ? bark : barkDark), size * (0.062 - 0.026 * (i / 40)));
    }
    const [tx, ty] = at(1);
    for (let f = 0; f < 10; f++) {
      const angle = -3.15 + (f / 9) * 3.15 + (rand() - 0.5) * 0.25, long = size * (0.36 + rand() * 0.12);
      const ex = tx + Math.cos(angle) * long, ey = ty + Math.sin(angle) * long * 0.55 + long * 0.42;
      const mx = tx + Math.cos(angle) * long * 0.6, my = ty + Math.sin(angle) * long * 0.75 - long * 0.12;
      for (let i = 1; i <= 26; i++) {
        const t = i / 26, u = 1 - t;
        const px = u * u * tx + 2 * u * t * mx + t * t * ex, py = u * u * ty + 2 * u * t * my + t * t * ey;
        const leaf = size * 0.075 * Math.sin(Math.PI * clamp(t * 0.85 + 0.12)), colour = css(mix(dark, bright, clamp(0.3 + Math.cos(angle) * sunSide * 0.25 + rand() * 0.45)));
        line(px, py, px + Math.cos(angle) * leaf * 0.5 - leaf * 0.25, py + leaf, colour, 1);
        line(px, py, px + Math.cos(angle) * leaf * 0.7 + leaf * 0.25, py + leaf * 0.7, colour, 1);
      }
    }
    for (const dx of [-2, 1.5, 0]) dab(tx + dx, ty + 2.5, size * 0.022, size * 0.025, css(lit('#6b5a2a')));
  }

  function camel(x, y, size, face) {
    const body = lit('#a97a48'), dark = lit('#6d4a2a');
    shadow(x, y, size * 0.8);
    ctx.save(); ctx.translate(x, y); ctx.scale((face * size) / 50, size / 50);
    ctx.lineCap = 'round';
    for (const [lx, c] of [[-13, dark], [8, dark], [-17, body], [12, body]]) { line(lx, -22, lx + 1, -11, css(c), 3.6); line(lx + 1, -11, lx, 0, css(c), 2.2); }
    const g = ctx.createLinearGradient(0, -46, 0, -14);
    g.addColorStop(0, css(mix(body, rgb(light.glow), night ? 0.05 : 0.25))); g.addColorStop(1, css(dark));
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
    mountains() {
      const far = ridge(roadY - 42, 175, 120, 3.2, true);
      const rock = lit('#46566b', 0.34), rockLit = lit('#8f9aa6', 0.24), snowDark = lit('#8fa9c9', 0.18), snow = lit('#ffffff', 0.06);
      land(far, roadY - 50, 34, true, (shade, x, y, top) => {
        const line1 = 26 + 34 * noise(x / 15, 4) + 26 * shade;
        const s = clamp((line1 - (y - top)) / 9);
        return mix(mix(rock, rockLit, shade), mix(snowDark, snow, clamp(shade * 1.5)), s);
      });
      mist(roadY - 66, 46, 0.75);
      land(ridge(roadY - 34, 74, 95, 8.1), roadY - 24, 20, false, slopes('#2c5146', '#6f9466', 0.34));
      mist(roadY - 34, 26, 0.45);
      const near = ridge(roadY - 12, 34, 120, 5.5);
      land(near, roadY, 16, false, slopes('#274a2c', '#7a9a4b', 0.05));
      for (let i = 0; i < w / 7; i++) { const x = rand() * w; pine(x, near(x) + 5 + rand() * 4, 13 + rand() * 9, 0.22); }
      grass((x) => near(x) + 8, '#26472a', '#8fae55', 6);
      beside(26, 84, (x, i) => pine(x, roadY - 5 - (i % 3) * 3, 72 - (i % 3) * 13, 0));
    },
    coast() {
      const horizon = roadY - 92, g = ctx.createLinearGradient(0, horizon, 0, roadY - 24);
      g.addColorStop(0, css(lit('#5fa3b8', 0.4))); g.addColorStop(0.35, css(lit('#2f8ba6'))); g.addColorStop(1, css(lit('#7cc9c4')));
      land(ridge(horizon + 5, 24, 210, 2.4), horizon + 1, 30, false, slopes('#4d7a7c', '#8fb09a', 0.6));
      ctx.fillStyle = g; ctx.fillRect(0, horizon, w, 80);
      for (let i = 0; i < w * 1.5; i++) {
        const t = rand() ** 1.5, x = rand() * w, y = horizon + 1 + t * 62, long = 3 + t * 20;
        line(x, y, x + long, y + (rand() - 0.5), rand() > 0.5 ? css(lit('#d9f3f2'), 0.1 + t * 0.22) : css(lit('#155a75'), 0.14 + t * 0.14), 0.6 + t);
      }
      for (let i = 0; i < 150; i++) { const t = rand(), spread = 5 + t * 32; line(sun.x + (rand() * 2 - 1) * spread, horizon + 1 + t * 58, sun.x + (rand() * 2 - 1) * spread, horizon + 1 + t * 58, css(rgb(light.glow), 0.5 * (1 - t * 0.6)), 1.1); }
      const boat = cx - side - 34; // a small fishing boat
      ctx.fillStyle = css(lit('#4a2f22')); ctx.beginPath(); ctx.moveTo(boat - 11, horizon + 13); ctx.quadraticCurveTo(boat, horizon + 20, boat + 12, horizon + 12); ctx.lineTo(boat + 8, horizon + 17); ctx.lineTo(boat - 7, horizon + 18); ctx.fill();
      ctx.fillStyle = css(lit('#f3ead6', 0.1)); ctx.beginPath(); ctx.moveTo(boat, horizon + 13); ctx.lineTo(boat + 1, horizon - 9); ctx.quadraticCurveTo(boat + 12, horizon + 2, boat + 10, horizon + 11); ctx.fill();
      const shore = (x) => roadY - 33 + 5 * Math.sin((x - cx) / 95) + 3 * Math.sin((x - cx) / 31);
      land(shore, roadY, 9, false, slopes('#c39c66', '#f3dcae', 0));
      for (const [dy, alpha] of [[-1, 0.95], [-7, 0.6], [-14, 0.35]]) for (let x = 0; x < w; x += 2) line(x, shore(x) + dy + 2 * noise(x / 9, dy), x + 2.4, shore(x + 2) + dy + 2 * noise((x + 2) / 9, dy), css(lit('#ffffff'), alpha * (0.4 + 0.6 * noise(x / 14, dy + 9))), 1.7);
      grass(() => roadY - 9, '#3c6330', '#a9bf5c', 8);
      beside(30, 128, (x, i, s) => palm(x, roadY - 5 - (i % 2) * 6, 128 - (i % 3) * 14, i % 2 ? -s : s));
    },
    desert() {
      const dune = (base, size, scale, seed) => (x) => { const n = rough((x - cx) / scale + seed, seed, 2); return base - size * n - size * 0.25 * Math.sin((x - cx) / scale * 1.7 + seed); };
      const sand = (dark, bright, depth) => {
        const a = lit(dark, depth), b = lit(bright, depth);
        return (shade, x, y, top) => {
          const face = noise((x + (y - top) * 1.3 * sunSide) / 62 + base, 3);
          return mix(a, b, clamp(0.5 + (face - 0.5) * 2.1 + (shade - 0.5) * 0.35 + 0.13 * Math.sin((y - top) * 1.15 + 3 * noise(x / 26, y / 30) * 3) - (y - top) / 260));
        };
      };
      let base = 1; land(dune(roadY - 60, 62, 210, 1.3), roadY - 40, 60, false, sand('#b9854f', '#f0cd92', 0.42));
      mist(roadY - 56, 22, 0.4);
      base = 5; land(dune(roadY - 34, 46, 170, 4.2), roadY - 12, 50, false, sand('#a96f3c', '#efc27c', 0.16));
      camel(cx - side - 33, roadY - 29, 40, 1); camel(cx + side + 30, roadY - 31, 34, 1);
      if (w > 760) { camel(cx + side + 160, roadY - 34, 38, 1); camel(cx + side + 215, roadY - 35, 35, 1); camel(cx - side - 230, roadY - 33, 36, 1); }
      base = 9; land(dune(roadY - 8, 22, 140, 7.7), roadY, 40, false, sand('#9c6231', '#e8b56c', 0));
      beside(20, 95, (x) => { for (let i = 0; i < 46; i++) { const s = rand() * 2 - 1; line(x + s * 4, roadY - 3, x + s * 15, roadY - 5 - (1 - s * s) * 15 * (0.4 + rand() * 0.6), css(mix(lit('#5d6132'), lit('#b9ad62'), rand())), 0.9); } });
    },
    plains() {
      land(ridge(roadY - 58, 44, 190, 6.3), roadY - 48, 40, false, slopes('#5f8a80', '#9dbb98', 0.58));
      mist(roadY - 56, 26, 0.6);
      const fields = ['#8faa48', '#c9b558', '#6f9a45', '#a9b850', '#5e8c42'], flat = roadY - 56;
      land(() => flat, roadY - 8, 14, false, (shade, x, y) => {
        const t = (y - flat) / 48, across = (x - cx) / (0.35 + t * 1.5); // furrows run to the horizon
        const field = fields[Math.floor(hash(Math.floor(across / 92 + 50), Math.floor(Math.sqrt(t) * 4.5)) * fields.length)];
        const furrow = 0.5 + 0.5 * Math.sin(across * 1.05);
        return mix(mix(lit(field, 0.36 * (1 - t)), lit('#33521f', 0.36 * (1 - t)), 0.34 * furrow * clamp(t * 3)), lit('#f0e6a0', 0.2), (shade - 0.4) * 0.22);
      });
      for (let i = 0; i < w / 6; i++) tree(rand() * w, flat + 2 + rand() * 5, 8 + rand() * 9, 0.42);
      grass(() => roadY - 15, '#365a26', '#a5bd55', 8);
      beside(32, 138, (x, i) => tree(x, roadY - 6 - (i % 2) * 8, 98 - (i % 3) * 16, 0));
    },
  };

  sky();
  scenes[terrain]();
  if (!night) soft(sun.x, sun.y, 230, rgb(light.glow), 0.22);
  shadow(cx, roadY - 1, stoneWidth * 1.15);

  // The road, with a dusty edge.
  const tar = lit(night ? '#4a5054' : '#5b5f61');
  ctx.fillStyle = css(tar); ctx.fillRect(0, roadY, w, h - roadY);
  for (let i = 0; i < w * (h - roadY) * 0.16; i++) { ctx.fillStyle = rand() > 0.55 ? 'rgba(255,255,255,.09)' : 'rgba(0,0,0,.16)'; ctx.fillRect(rand() * w, roadY + rand() * (h - roadY), 1.1, 1.1); }
  const dust = lit('#c2a77a');
  for (let x = 0; x < w; x += 1.5) { ctx.fillStyle = css(dust, 0.85); ctx.fillRect(x, roadY - 1, 1.6, 2 + 4 * noise(x / 7, 1)); }
  for (let x = 0; x < w; x += 2) { ctx.fillStyle = css(lit('#f4f3ea'), 0.45 + 0.5 * noise(x / 6, 5)); ctx.fillRect(x, roadY + 7, 2.1, 2.2); }
}
