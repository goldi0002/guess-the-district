// Decorative roadside scenery behind the stone. It hints at the state's landscape, not at the district.
const GROUPS = {
  mountains: ['Arunachal Pradesh', 'Himachal Pradesh', 'Jammu and Kashmir', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Uttarakhand'],
  coast: ['Andhra Pradesh', 'Gujarat', 'Kerala', 'Maharashtra', 'Odisha', 'Tamil Nadu'],
  desert: ['Rajasthan'],
};
const W = 1600, H = 220; // drawn at full size and centred, so phones see the middle
export const terrainFor = (state) => Object.keys(GROUPS).find((k) => GROUPS[k].includes(state)) || 'plains';

/** A smooth ridge line, filled down to the ground. */
function ridge(cls, base, waves) {
  let d = `M0 ${H}`;
  for (let x = 0; x <= W; x += 20) {
    d += `L${x} ${(base - waves.reduce((y, [size, length, shift]) => y + size * Math.sin(x / length + shift), 0)).toFixed(1)}`;
  }
  return `<path class="${cls}" d="${d}L${W} ${H}Z"/>`;
}
const spots = (step, offset) => Array.from({ length: Math.ceil(W / step) }, (_, i) => i * step + offset);

function peaks() {
  let rock = '', snow = '';
  spots(150, 25).forEach((x, i) => {
    const top = 40 + ((i * 37) % 45), half = 115;
    rock += `M${x - half} ${H}L${x} ${top}L${x + half} ${H}Z`;
    snow += `M${x} ${top}l19 30l-9 -4l-10 9l-10 -9l-9 4Z`;
  });
  return `<path class="far" d="${rock}"/><path class="snow" d="${snow}"/>`;
}
const pine = (x, y) => `<path class="leaf" d="M${x} ${y - 44}l13 24h-7l10 20h-32l10 -20h-7Z"/>`;
const tree = (x, y) => `<path class="trunk" d="M${x} ${y}v-26"/><ellipse class="leaf" cx="${x}" cy="${y - 36}" rx="19" ry="16"/>`;
const palm = (x, y) => `<path class="trunk" d="M${x} ${y}q-3 -34 7 -62"/><path class="frond" d="M${x + 7} ${y - 62}q-15 -11 -27 5m27 -5q15 -11 27 5m-27 -5q-13 1 -17 17m17 -17q13 1 17 17m-17 -17q-3 -14 -15 -13m15 13q3 -14 15 -13"/>`;
const camel = (x, y) => `<path class="leaf" d="M${x} ${y}v-20q2 -8 9 -8q4 -12 11 0q6 0 9 3q5 -2 5 -14l9 -2l1 4l-5 2q0 17 -9 20v15h-3v-14h-18v14h-3v-14l-3 1v13Z"/>`;

const SCENES = {
  mountains: () => peaks() + ridge('mid', 160, [[14, 90, 0], [8, 37, 2]]) + ridge('near', 196, [[7, 120, 1]])
    + spots(100, 27).map((x, i) => pine(x, 200 + (i % 3) * 5)).join(''),
  coast: () => `<path class="sea" d="M0 128H${W}V${H}H0Z"/><path class="foam" d="${spots(90, 10).map((x, i) => `M${x} ${142 + (i % 3) * 12}h34`).join('')}"/>`
    + ridge('near', 192, [[6, 140, 0.5]]) + spots(212, 23).map((x, i) => palm(x, 200 + (i % 2) * 6)).join('')
    + palm(948, 202),
  desert: () => ridge('far', 140, [[20, 120, 0.4], [6, 50, 0]]) + ridge('mid', 168, [[14, 95, 2]]) + ridge('near', 196, [[8, 130, 0]])
    + camel(630, 196) + camel(935, 200) + camel(1250, 196),
  plains: () => ridge('far', 150, [[12, 160, 0], [5, 60, 1]]) + ridge('mid', 172, [[6, 110, 2]]) + ridge('near', 194, [[4, 150, 0]])
    + spots(125, 0).map((x, i) => tree(x + (i % 3) * 11, 198 + (i % 2) * 7)).join('') + tree(953, 203),
};
export const sceneSvg = (terrain) => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${SCENES[terrain]()}</svg>`;
