import { DISTRICTS, ORDER } from './data.js';
import {
  MAX_GUESSES, DIRECTIONS, distanceKm, directionIndex, dayNumber, dailyId, msToNextDay, normalise,
  search, restore, addGuess, status, currentStreak, shareText,
} from './logic.js';

const KEY = 'guess-the-district';
const $ = (id) => document.getElementById(id);
const input = $('guess'), options = $('options');
const byId = new Map(DISTRICTS.map((d) => [d.id, d]));

const day = dayNumber(Date.now());
const answer = byId.get(dailyId(ORDER, day));
const inState = DISTRICTS.filter((d) => d.state === answer.state);

function load() {
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage blocked or damaged */ }
  return restore(saved, day, new Set(inState.map((d) => d.id)), answer.id);
}
let save = load();
let shown = [], active = -1;

const kmText = (km) => (km < 1 ? 'under 1 km' : `${Math.round(km).toLocaleString('en-IN')} km`);
const clue = (d) => ({ km: kmText(distanceKm(d, answer)), dir: directionIndex(d, answer) });

function arrow(dir) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'arrow');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', DIRECTIONS[dir].name);
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M12 21V4M5 11l7-7 7 7');
  path.setAttribute('transform', `rotate(${dir * 45} 12 12)`);
  svg.append(path);
  return svg;
}

function render() {
  const guesses = save.guesses.map((id) => byId.get(id));
  const state = status(save, answer.id);
  const over = state !== 'playing';
  const left = MAX_GUESSES - guesses.length;
  const streak = currentStreak(save, day);

  $('streak').textContent = streak ? `Streak: ${streak} ${streak === 1 ? 'day' : 'days'}` : '';
  $('state').textContent = answer.state;
  const main = $('stone-main');
  main.className = 'stone-main';
  if (over) {
    main.textContent = answer.name;
    main.classList.add(answer.name.length > 16 ? 'long' : 'name');
    $('stone-note').textContent = state === 'won' ? `Found in ${guesses.length} of ${MAX_GUESSES}` : 'Out of tries. This was the answer.';
  } else {
    main.textContent = '?';
    $('stone-note').textContent = guesses.length ? `${left} ${left === 1 ? 'try' : 'tries'} left` : 'Find this district in six tries';
  }

  $('guesses').replaceChildren(...guesses.map((d) => {
    const li = document.createElement('li');
    const name = document.createElement('span'), km = document.createElement('span');
    name.textContent = d.name;
    km.className = 'km';
    li.append(name, km);
    if (d.id === answer.id) {
      li.className = 'correct';
      km.textContent = 'Correct';
    } else {
      const c = clue(d);
      km.textContent = c.km;
      li.append(arrow(c.dir));
    }
    return li;
  }).reverse());

  $('form').hidden = over;
  $('result').hidden = !over;
  if (over) tick();
}

function closeOptions() {
  options.hidden = true;
  active = -1;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}

function openOptions() {
  shown = search(inState.filter((d) => !save.guesses.includes(d.id)), input.value);
  active = -1;
  input.removeAttribute('aria-activedescendant');
  options.replaceChildren(...shown.map((d, i) => {
    const li = document.createElement('li');
    li.id = `option-${i}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');
    li.textContent = d.name;
    return li;
  }));
  options.scrollTop = 0;
  options.hidden = !shown.length;
  input.setAttribute('aria-expanded', String(shown.length > 0));
}

function highlight(i) {
  options.children[active]?.setAttribute('aria-selected', 'false');
  active = (i + shown.length) % shown.length;
  const li = options.children[active];
  li.setAttribute('aria-selected', 'true');
  li.scrollIntoView({ block: 'nearest' });
  input.setAttribute('aria-activedescendant', li.id);
}

function choose(d) {
  input.value = d.name;
  $('message').textContent = '';
  closeOptions();
}

/** The district typed in full, by its name or a spelling only one district uses. */
function typed() {
  const q = normalise(input.value);
  if (!q) return null;
  const exact = inState.find((d) => normalise(d.name) === q);
  if (exact) return exact;
  const alias = inState.filter((d) => d.aliases.some((a) => normalise(a) === q));
  return alias.length === 1 ? alias[0] : null;
}

input.addEventListener('input', () => { $('message').textContent = ''; openOptions(); });
input.addEventListener('focus', () => {
  openOptions();
  if (matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('typing');
    $('guess-label').scrollIntoView({ block: 'start' });
  }
});
input.addEventListener('click', () => { if (options.hidden) openOptions(); });
input.addEventListener('blur', () => { closeOptions(); document.body.classList.remove('typing'); });
input.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (options.hidden) openOptions();
    if (shown.length) highlight(e.key === 'ArrowDown' ? active + 1 : active < 0 ? -1 : active - 1);
  } else if (e.key === 'Escape') {
    closeOptions();
  } else if (e.key === 'Enter' && active >= 0) {
    e.preventDefault();
    choose(shown[active]);
  }
});
options.addEventListener('pointerdown', (e) => e.preventDefault()); // keep focus in the box while scrolling
options.addEventListener('mousedown', (e) => e.preventDefault());
options.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (li) choose(shown[[...options.children].indexOf(li)]);
});

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (dayNumber(Date.now()) !== day) return location.reload();
  save = load().guesses.length > save.guesses.length ? load() : save; // another tab may have played
  const d = typed();
  let problem = '';
  if (!input.value.trim()) problem = 'Type a district name first.';
  else if (!d) problem = `Pick a district in ${answer.state} from the list.`;
  else if (save.guesses.includes(d.id)) problem = `You already tried ${d.name}.`;
  $('message').textContent = problem;
  if (problem) return render();

  save = addGuess(save, d.id, answer.id);
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {
    $('message').textContent = 'Your browser is blocking storage, so a refresh will reset this game.';
  }
  input.value = '';
  closeOptions();
  input.blur();
  render();
  const state = status(save, answer.id);
  if (state === 'playing') {
    const c = clue(d);
    $('live').textContent = `${d.name}: the answer is ${c.km} ${DIRECTIONS[c.dir].name}. ${$('stone-note').textContent}.`;
  } else {
    $('live').textContent = `${state === 'won' ? 'Correct' : 'Out of tries'}. The answer is ${answer.name}.`;
    $('share').focus({ preventScroll: true });
  }
  scrollTo({ top: 0 });
});

$('share').addEventListener('click', async () => {
  const local = !/^https?:$/.test(location.protocol) || ['localhost', '127.0.0.1'].includes(location.hostname);
  const text = shareText({
    day, state: answer.state, answer, guesses: save.guesses.map((id) => byId.get(id)),
    streak: currentStreak(save, day), url: local ? '' : location.origin + location.pathname,
  });
  try {
    await navigator.clipboard.writeText(text);
    $('share-status').textContent = 'Copied. Paste it anywhere.';
  } catch {
    const box = $('share-text');
    box.hidden = false;
    box.value = text;
    box.focus();
    box.select();
    $('share-status').textContent = 'Your browser blocked copying. Copy the text below.';
  }
});

function tick() {
  const mins = Math.ceil(msToNextDay(Date.now()) / 60000);
  $('next').textContent = `Next district in ${Math.floor(mins / 60)} h ${mins % 60} min`;
}
function checkDay() {
  if (dayNumber(Date.now()) !== day) location.reload();
  else if (status(save, answer.id) !== 'playing') tick();
}
setInterval(checkDay, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });

render();
