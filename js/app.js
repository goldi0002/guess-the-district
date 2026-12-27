import { DISTRICTS, ORDER } from './data.js';
import { terrainFor, timeOfDay, paintScene } from './scenes.js';
import {
  MAX_GUESSES, DIRECTIONS, distanceKm, directionIndex, dayNumber, dailyId, msToNextDay, closeness,
  HARD_GUESSES, search, exactMatch, stateShown, restore, newSave, addGuess, status, currentStreak, shareText, summary,
  practicePick, nearest,
} from './logic.js';

const DAILY_KEY = 'guess-the-district', PRACTICE_KEY = 'guess-the-district-practice';
const $ = (id) => document.getElementById(id);
const input = $('guess'), options = $('options');
const byId = new Map(DISTRICTS.map((d) => [d.id, d]));
const day = dayNumber(Date.now());
const dailyAnswer = byId.get(dailyId(ORDER, day));
const listFor = (state) => DISTRICTS.filter((d) => d.state === state);
const MAX_OPTIONS = 60;
/** Loads a saved game. In hard mode any district can have been guessed. */
const restoreGame = (saved, forDay, answer) => (
  restore(saved, forDay, new Set((saved?.hard === true ? DISTRICTS : listFor(answer.state)).map((d) => d.id)), answer.id));

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } // storage blocked or damaged
}
function write(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}

// Each game is { answer, save }. Practice also keeps the state the player picked.
const loadDaily = () => restoreGame(read(DAILY_KEY), day, dailyAnswer);
const daily = { answer: dailyAnswer, save: loadDaily() };
const practice = { filter: '', answer: null, save: null };

function newRound() {
  const hard = practice.save?.hard === true;
  practice.answer = practicePick(DISTRICTS, { state: hard ? '' : practice.filter, avoid: [dailyAnswer.id, practice.answer?.id] });
  practice.save = { ...newSave(0), hard };
  savePractice();
}
const savePractice = () => write(PRACTICE_KEY, { filter: practice.filter, answer: practice.answer.id, save: practice.save });
function loadPractice() {
  const saved = read(PRACTICE_KEY);
  if (DISTRICTS.some((d) => d.state === saved?.filter)) practice.filter = saved.filter;
  practice.answer = byId.get(saved?.answer) || null;
  // Never show today's answer in practice, even if it was left over from an earlier day.
  if (!practice.answer || practice.answer === dailyAnswer) return newRound();
  practice.save = restoreGame(saved.save, 0, practice.answer);
}

// Phones get their own share menu. On computers copying is quicker.
const phoneShare = matchMedia('(pointer: coarse)').matches && typeof navigator.share === 'function';

let game = daily, shown = [], active = -1;
const knowsState = () => stateShown(game.save, game.answer.id);
const pool = () => (knowsState() ? listFor(game.answer.state) : DISTRICTS);

const kmText = (km) => (km < 1 ? 'under 1 km' : `${Math.round(km).toLocaleString('en-IN')} km`);
const clue = (from, answer) => {
  const km = distanceKm(from, answer);
  return { km: kmText(km), dir: directionIndex(from, answer), near: closeness(km, game.save.hard) };
};

function arrow(dir) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'arrow');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', DIRECTIONS[dir].name);
  path.setAttribute('d', 'M12 21V4M5 11l7-7 7 7');
  path.setAttribute('transform', `rotate(${dir * 45} 12 12)`);
  svg.append(path);
  return svg;
}

function nameTag(district, withState) {
  const node = el('span', 'name', district.name);
  if (withState) node.append(' ', el('small', '', district.state));
  return node;
}
function board(node, district, answer) {
  node.className = 'board';
  if (district === answer) {
    node.classList.add('correct');
    node.replaceChildren(el('span', 'name', district.name), el('span', 'km', 'Correct'));
    return node;
  }
  const c = clue(district, answer);
  const blocks = el('span', 'blocks');
  blocks.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 5; i++) blocks.append(el('span', i < c.near ? 'full' : ''));
  node.replaceChildren(nameTag(district, !knowsState() || district.state !== answer.state), blocks, el('span', 'km', c.km), arrow(c.dir));
  return node;
}

function render({ fresh = false } = {}) {
  const { answer, save } = game;
  const isDaily = game === daily;
  const guesses = save.guesses.map((id) => byId.get(id));
  const state = status(save, answer.id), over = state !== 'playing';
  const left = MAX_GUESSES - guesses.length;
  const streak = currentStreak(daily.save, day);

  $('mode-daily').setAttribute('aria-pressed', String(isDaily));
  $('mode-practice').setAttribute('aria-pressed', String(!isDaily));
  $('streak').textContent = streak ? `Streak: ${streak} ${streak === 1 ? 'day' : 'days'}` : '';
  $('picker').hidden = isDaily || save.hard;
  $('state').textContent = knowsState() ? answer.state : 'Which state?';
  $('hard-row').hidden = guesses.length > 0;
  $('hard').checked = save.hard;
  input.placeholder = knowsState() ? 'Type a district' : 'Any district in India';
  updateScene();

  const main = $('stone-main');
  main.className = 'stone-main';
  if (over) {
    main.textContent = answer.name;
    main.classList.add(answer.name.length > 16 ? 'long' : 'name');
    $('stone-note').textContent = state === 'won' ? `Found in ${guesses.length} of ${MAX_GUESSES}` : 'This was the answer';
  } else {
    main.textContent = '?';
    $('stone-note').textContent = guesses.length ? `${left} ${left === 1 ? 'try' : 'tries'} left` : 'Find it in six tries';
  }
  $('road').replaceChildren(...Array.from({ length: MAX_GUESSES }, (_, i) => (
    el('span', i >= guesses.length ? '' : guesses[i] === answer ? 'won' : 'used'))));

  const boards = guesses.map((d) => board(el('li'), d, answer));
  if (fresh) boards.at(-1).classList.add('new');
  $('guesses').replaceChildren(...boards.reverse());

  $('form').hidden = over;
  $('result').hidden = !over;
  $('share').hidden = !isDaily;
  $('copy').hidden = !isDaily || !phoneShare;
  $('next-round').hidden = isDaily;
  $('next').hidden = !isDaily;
  $('about').hidden = !over;
  if (over) {
    $('nearby').replaceChildren(...nearest(DISTRICTS, answer).map(({ district: d, km }) => {
      const li = el('li');
      li.append(el('span', '', d.state === answer.state ? d.name : `${d.name}, ${d.state}`), el('span', '', kmText(km)));
      return li;
    }));
    $('wiki').textContent = `Look up ${answer.name} on Wikipedia`;
    $('wiki').href = `https://en.wikipedia.org/w/index.php?search=${encodeURIComponent(`${answer.name} district ${answer.state}`)}`;
    if (isDaily) tick();
  }
}

// Scenery. It is repainted only when the landscape, the light or the size changes.
const darkMode = matchMedia('(prefers-color-scheme: dark)');
const view = document.querySelector('.view');
let painted = '', paintTimer = 0;
function updateScene() {
  const terrain = knowsState() ? terrainFor(game.answer.state) : 'plains'; // the scenery would give a hidden state away
  const time = darkMode.matches ? 'night' : timeOfDay(Date.now());
  const width = view.clientWidth, height = view.clientHeight, roadY = height - $('road').offsetHeight;
  const key = [terrain, time, width, height].join();
  view.dataset.time = time;
  if (key === painted || !width) return;
  painted = key;
  clearTimeout(paintTimer);
  paintTimer = setTimeout(() => { // let the page show first, so typing is never held up
    const canvas = $('scenery'), scale = Math.min(2, devicePixelRatio || 1);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    paintScene(ctx, { width, height, roadY, stoneWidth: $('stone').offsetWidth, terrain, time });
    canvas.classList.add('ready');
  }, 60);
}

function setMode(mode) {
  game = mode === 'practice' ? practice : daily;
  if (game === practice && !practice.answer) loadPractice();
  $('practice-state').value = practice.filter;
  history.replaceState(null, '', mode === 'practice' ? '#practice' : location.pathname + location.search);
  startRound();
}
function startRound() {
  input.value = '';
  for (const id of ['message', 'share-status', 'live']) $(id).textContent = '';
  $('share-text').hidden = true;
  $('stone').classList.remove('arrived');
  closeOptions();
  render();
}

function celebrate() {
  $('stone').classList.add('arrived');
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const petals = el('div');
  for (let i = 0; i < 28; i++) {
    const p = el('span', 'petal');
    p.style.left = `${Math.random() * 100}%`;
    p.style.animationDelay = `${Math.random() * 0.7}s`;
    p.style.setProperty('--drift', `${Math.random() * 6 - 3}rem`);
    p.style.setProperty('--spin', `${Math.random() * 900 - 450}deg`);
    petals.append(p);
  }
  view.append(petals);
  setTimeout(() => petals.remove(), 3300);
}

// Suggestion list
function closeOptions() {
  options.hidden = true;
  active = -1;
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute('aria-activedescendant');
}
function openOptions() {
  const open = pool().filter((d) => !game.save.guesses.includes(d.id));
  shown = !knowsState() && !input.value.trim() ? [] : search(open, input.value).slice(0, MAX_OPTIONS);
  active = -1;
  input.removeAttribute('aria-activedescendant');
  options.replaceChildren(...shown.map((d, i) => {
    const li = el('li', '', d.name);
    if (!knowsState()) li.append(' ', el('small', '', d.state));
    li.id = `option-${i}`;
    li.setAttribute('role', 'option');
    li.setAttribute('aria-selected', 'false');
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
  input.value = knowsState() ? d.name : `${d.name}, ${d.state}`;
  $('message').textContent = '';
  closeOptions();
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
  if (game === daily) {
    const stored = loadDaily(); // another tab may have played
    if (stored.guesses.length > daily.save.guesses.length) daily.save = stored;
  }
  const { answer } = game;
  if (status(game.save, answer.id) !== 'playing') return render();
  const d = exactMatch(pool(), input.value);
  let problem = '';
  if (!input.value.trim()) problem = 'Type a district name first.';
  else if (!d) problem = `Pick a district${knowsState() ? ` in ${answer.state}` : ''} from the list.`;
  else if (game.save.guesses.includes(d.id)) problem = `You already tried ${d.name}.`;
  $('message').textContent = problem;
  if (problem) return render();

  game.save = addGuess(game.save, d.id, answer.id);
  const stored = game === daily ? write(DAILY_KEY, daily.save) : savePractice();
  if (!stored) $('message').textContent = 'Your browser is blocking storage, so a refresh will reset this game.';
  input.value = '';
  closeOptions();
  input.blur();
  render({ fresh: true });
  scrollTo({ top: 0 });
  const state = status(game.save, answer.id);
  if (state === 'playing') {
    const c = clue(d, answer);
    $('live').textContent = `${d.name}: the answer is ${c.km} ${DIRECTIONS[c.dir].name}. ${$('stone-note').textContent}.${game.save.hard && game.save.guesses.length === HARD_GUESSES ? ` The state is ${answer.state}.` : ''}`;
  } else {
    $('live').textContent = `${state === 'won' ? 'Correct' : 'Out of tries'}. The answer is ${answer.name}.`;
    $(game === daily ? 'share' : 'next-round').focus({ preventScroll: true });
    if (state === 'won') celebrate();
  }
});

function resultText() {
  const local = !/^https?:$/.test(location.protocol) || ['localhost', '127.0.0.1'].includes(location.hostname);
  return shareText({
    day, state: dailyAnswer.state, answer: dailyAnswer, guesses: daily.save.guesses.map((id) => byId.get(id)),
    streak: currentStreak(daily.save, day), hard: daily.save.hard, url: local ? '' : location.origin + location.pathname,
  });
}
async function copyResult() {
  const text = resultText();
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
}
$('copy').addEventListener('click', copyResult);
$('share').addEventListener('click', async () => {
  $('share-status').textContent = '';
  if (!phoneShare) return copyResult();
  try {
    await navigator.share({ text: resultText() });
  } catch (e) {
    if (e.name !== 'AbortError') await copyResult(); // AbortError: the player closed the menu
  }
});

// Practice
for (const state of [...new Set(DISTRICTS.map((d) => d.state))]) $('practice-state').append(new Option(state, state));
$('practice-state').addEventListener('change', (e) => {
  practice.filter = e.target.value;
  newRound();
  startRound();
});
$('hard').addEventListener('change', (e) => {
  if (game.save.guesses.length) return render();
  game.save = { ...game.save, hard: e.target.checked };
  if (game === daily) write(DAILY_KEY, daily.save);
  else newRound(); // the state was already on show, so start on a new district
  startRound();
});
$('next-round').addEventListener('click', () => { newRound(); startRound(); scrollTo({ top: 0 }); });
$('mode-daily').addEventListener('click', () => setMode('daily'));
$('mode-practice').addEventListener('click', () => setMode('practice'));

// Help and stats
const singhbhum = DISTRICTS.find((d) => d.state === 'Jharkhand' && d.name === 'East Singhbhum');
game = { answer: DISTRICTS.find((d) => d.state === 'Jharkhand' && d.name === 'Ranchi'), save: newSave(0) }; // always the normal scale
board($('example'), singhbhum, game.answer);
function showStats() {
  const { stats } = daily.save, s = summary(stats);
  $('totals').replaceChildren(...[['Played', s.played], ['Won', `${s.percent}%`], ['Streak', currentStreak(daily.save, day)], ['Best streak', stats.best]]
    .map(([label, value]) => { const div = el('div'); div.append(el('dt', '', label), el('dd', '', value)); return div; }));
  const rows = [...stats.wins.map((n, i) => [`${i + 1} ${i ? 'tries' : 'try'}`, n]), ['Missed', stats.losses]];
  const most = Math.max(1, ...rows.map((r) => r[1]));
  $('spread').replaceChildren(...rows.map(([label, n]) => {
    const li = el('li'), track = el('span'), bar = el('div', 'bar', n);
    bar.style.width = `${(n / most) * 100}%`;
    track.append(bar);
    li.append(el('span', '', label), track);
    return li;
  }));
  $('stats').showModal();
}
$('open-stats').addEventListener('click', showStats);
$('open-help').addEventListener('click', () => $('help').showModal());
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => { // a click on the dark area outside closes it
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });
}

// Home-screen app. Only some browsers offer a button; the Help text covers the rest.
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => { installPrompt = e; $('install').hidden = false; });
window.addEventListener('appinstalled', () => { $('install').hidden = true; });
$('install').addEventListener('click', () => {
  $('install').hidden = true; // each offer can be used only once
  installPrompt.prompt();
});
$('install-tip').hidden = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// Offline play. On a computer used for editing, saved files would hide changes, so there it needs ?offline.
const editing = ['localhost', '127.0.0.1'].includes(location.hostname) && !new URLSearchParams(location.search).has('offline');
if (!editing) navigator.serviceWorker?.register('sw.js').catch(() => {}); // the game works without it

function tick() {
  const mins = Math.ceil(msToNextDay(Date.now()) / 60000);
  $('next').textContent = `Next district in ${Math.floor(mins / 60)} h ${mins % 60} min`;
}
function checkDay() {
  if (dayNumber(Date.now()) !== day) return location.reload();
  updateScene();
  if (game === daily && status(daily.save, dailyAnswer.id) !== 'playing') tick();
}
setInterval(checkDay, 15000);
window.addEventListener('hashchange', () => setMode(location.hash === '#practice' ? 'practice' : 'daily'));
darkMode.addEventListener('change', updateScene);
new ResizeObserver(updateScene).observe(view);
window.addEventListener('resize', updateScene);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });

setMode(location.hash === '#practice' ? 'practice' : 'daily');
