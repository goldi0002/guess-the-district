import { DISTRICTS, ORDER } from './data.js';
import { TEXT, makeT, pickLanguage } from './text.js';
import { TEXT as REVEAL_TEXT, drawReveal } from './reveal.js';
import { TEXT as COLLECTION_TEXT, COLLECTION_KEY, addFound, cleanFound, drawCollection } from './collection.js';
import {
  TEXT as COUNTER_TEXT, COUNTER_KEY, START_KEY, counterAddress, newReport, cleanReport, cleanTotals, sendReport, loadTotals,
  totalRows, newStart, cleanStart, sendStart,
} from './counter.js';
import { terrainFor, timeOfDay, sceneLayers, paintLayer } from './scenes.js';
import {
  MAX_GUESSES, DIRECTIONS, distanceKm, directionIndex, dayNumber, dailyId, msToNextDay, closeness,
  HARD_GUESSES, search, shortlist, guessFor, stateShown, restore, newSave, addGuess, status, currentStreak, shareText, summary,
  practicePick, nearest, NO_HINDI, isNewcomer, tipStep,
} from './logic.js';

const DAILY_KEY = 'guess-the-district', PRACTICE_KEY = 'guess-the-district-practice', LANGUAGE_KEY = 'guess-the-district-lang';
const SKIP_TIPS_KEY = 'guess-the-district-skip-tips';
const $ = (id) => document.getElementById(id);
const input = $('guess'), options = $('options');
const byId = new Map(DISTRICTS.map((d) => [d.id, d]));
const day = dayNumber(Date.now());
const dailyAnswer = byId.get(dailyId(ORDER, day));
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

// Language. Saved games hold ids and English state names, so they work the same in both languages.
const TEXT_TABLES = [TEXT, REVEAL_TEXT, COLLECTION_TEXT, COUNTER_TEXT]; // screens in other files keep their own words
let lang = pickLanguage(read(LANGUAGE_KEY), navigator.languages);
let t = makeT(lang, ...TEXT_TABLES);
let hindi = NO_HINDI; // Hindi names, loaded only when needed. Until then, or if that fails, names stay in English.
let sorted = DISTRICTS; // in alphabetical order for the language on show
const nameOf = (d) => (lang === 'hi' && hindi.NAMES_HI[d.id]) || d.name;
const stateOf = (state) => (lang === 'hi' && hindi.STATES_HI[state]) || state;
const byText = (a, b) => a.localeCompare(b, lang);
const listFor = (state) => sorted.filter((d) => d.state === state);

// Each game is { answer, save }. Practice also keeps the state the player picked.
const loadDaily = () => restoreGame(read(DAILY_KEY), day, dailyAnswer);
const daily = { answer: dailyAnswer, save: loadDaily() };
const practice = { filter: '', answer: null, save: null };
/** Another tab may have played on. Its game is taken over, or this tab would later overwrite it. */
function syncDaily() {
  const stored = loadDaily(), newer = stored.guesses.length > daily.save.guesses.length;
  if (newer) daily.save = stored;
  return newer;
}

// Every district solved, in either game. Read afresh each time, as another tab may have added some.
// The copy here keeps it right until the page closes, even if the browser blocks storage.
let foundHere = [];
const loadFound = () => {
  const stored = cleanFound(read(COLLECTION_KEY), byId.keys());
  return cleanFound([...stored, ...foundHere], byId.keys());
};
function collect({ answer, save }) {
  if (!save || status(save, answer.id) !== 'won') return;
  foundHere = addFound(loadFound(), answer.id);
  write(COLLECTION_KEY, foundHere);
}

function newRound() {
  const hard = practice.save?.hard === true, state = hard ? '' : practice.filter;
  const avoid = [dailyAnswer.id, practice.answer?.id];
  // Districts not found yet come first, but only once today's game is over. Practice never offers today's
  // answer, so before that, a repeat would show that it is the one still missing in the state.
  const over = status(daily.save, dailyAnswer.id) !== 'playing';
  practice.answer = (over && practicePick(DISTRICTS, { state, avoid: [...avoid, ...loadFound()] })) || practicePick(DISTRICTS, { state, avoid });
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
let tipsSkipped = read(SKIP_TIPS_KEY) === true;
const knowsState = () => stateShown(game.save, game.answer.id);
const pool = () => (knowsState() ? listFor(game.answer.state) : sorted);

const kmText = (km) => (km < 1 ? t('km.under-1') : t('km', { km: Math.round(km).toLocaleString('en-IN') }));
const dirText = (dir) => t(`dir.${DIRECTIONS[dir].name}`);
const clue = (from, answer, hard = false) => {
  const km = distanceKm(from, answer);
  return { km: kmText(km), dir: directionIndex(from, answer), near: closeness(km, hard) };
};

function arrow(dir) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'arrow');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', dirText(dir));
  path.setAttribute('d', 'M12 21V4M5 11l7-7 7 7');
  path.setAttribute('transform', `rotate(${dir * 45} 12 12)`);
  svg.append(path);
  return svg;
}

const nameAndState = (d) => `${nameOf(d)}, ${stateOf(d.state)}`;
function nameTag(district, withState) {
  const node = el('span', 'name', nameOf(district));
  if (withState) node.append(' ', el('small', '', stateOf(district.state)));
  return node;
}
function board(node, district, answer, { hard = false, withState = false } = {}) {
  node.className = 'board';
  if (district === answer) {
    node.classList.add('correct');
    node.replaceChildren(nameTag(district), el('span', 'km', t('board.correct')));
    return node;
  }
  const c = clue(district, answer, hard);
  const blocks = el('span', 'blocks');
  blocks.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 5; i++) blocks.append(el('span', i < c.near ? 'full' : ''));
  node.replaceChildren(nameTag(district, withState), blocks, el('span', 'km', c.km), arrow(c.dir));
  return node;
}

function showTip(guesses, answer, where) {
  const step = tipStep(guesses.length), last = guesses.at(-1);
  let text = t('tip.closer');
  if (step === 'start') text = knowsState() ? t('tip.start', where) : t('tip.start-anywhere');
  if (step === 'clue') {
    const c = clue(last, answer);
    text = t('tip.clue', { name: nameOf(last), km: c.km, dir: dirText(c.dir) });
  }
  $('tip').textContent = text;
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
  $('streak').textContent = streak ? t('streak', { n: streak }) : '';
  $('picker').hidden = isDaily || save.hard;
  $('state').textContent = knowsState() ? stateOf(answer.state) : t('stone.which-state');
  const newcomer = isNewcomer(daily.save), guiding = newcomer && !over;
  // Newcomers aren't offered hard mode, but one who already ticked it must be able to untick it.
  $('hard-row').hidden = guesses.length > 0 || (newcomer && !save.hard);
  $('question').hidden = !guiding;
  $('guess-label').classList.toggle('sr-only', guiding); // the question says it
  $('tips').hidden = !guiding || tipsSkipped;
  const where = { state: stateOf(answer.state) };
  $('question').textContent = knowsState() ? t('guide.question', where) : t('guide.question-anywhere');
  if (guiding) showTip(guesses, answer, where);
  $('hard').checked = save.hard;
  input.placeholder = t(knowsState() ? 'guess.in-state' : 'guess.anywhere');
  updateScene();

  const main = $('stone-main');
  main.className = 'stone-main';
  if (over) {
    main.textContent = nameOf(answer);
    const width = nameOf(answer).replace(/\p{Mn}/gu, '').length; // Hindi signs above and below add no width
    main.classList.add(width > 16 ? 'long' : 'name');
    $('stone-note').textContent = state === 'won' ? t('stone.won', { n: guesses.length, max: MAX_GUESSES }) : t('stone.lost');
  } else {
    main.textContent = '?';
    $('stone-note').textContent = guesses.length ? t('stone.left', { n: left }) : t('stone.start');
  }
  $('road').replaceChildren(...Array.from({ length: MAX_GUESSES }, (_, i) => (
    el('span', i >= guesses.length ? '' : guesses[i] === answer ? 'won' : 'used'))));

  const boards = guesses.map((d) => board(el('li'), d, answer, { hard: save.hard, withState: !knowsState() || d.state !== answer.state }));
  if (fresh) boards.at(-1).classList.add('new');
  $('guesses').replaceChildren(...boards.reverse());
  // What the box would otherwise hide on a phone: the state and the clues so far.
  $('recap').replaceChildren(...(!guesses.length ? [] : [
    ...(knowsState() ? [el('b', '', stateOf(answer.state))] : []),
    ...guesses.map((d) => {
      const c = clue(d, answer);
      const chip = el('span');
      chip.append(`${nameOf(d)} ${c.km}`, arrow(c.dir));
      return chip;
    }),
  ]));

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
      li.append(el('span', '', d.state === answer.state ? nameOf(d) : nameAndState(d)), el('span', '', kmText(km)));
      return li;
    }));
    const name = nameOf(answer);
    const [site, word] = name === answer.name ? ['en', 'district'] : ['hi', 'ज़िला']; // Hindi Wikipedia needs the Hindi name
    $('wiki').textContent = t('about.wiki', { name });
    $('wiki').href = `https://${site}.wikipedia.org/w/index.php?search=${encodeURIComponent(`${name} ${word} ${stateOf(answer.state)}`)}`;
    if (isDaily) tick();
    showPlace(answer, guesses);
  }
  if (isDaily && over) joinTotals();
  showTotals();
  $('collected').textContent = state === 'won' ? collectedText(answer.state) : '';
}

function collectedText(state) {
  const all = DISTRICTS.filter((d) => d.state === state), found = new Set(loadFound());
  return t('result.collected', { state: stateOf(state), n: all.filter((d) => found.has(d.id)).length, total: all.length });
}

// Where the district is, and a few facts. Drawn once per game, so the picture doesn't start again.
let placeKey = '', facts = null;
function showPlace(answer, guesses) {
  const key = [answer.id, ...guesses.map((d) => d.id), lang, hindi === NO_HINDI].join();
  if (key !== placeKey) $('where').replaceChildren(drawReveal(answer, DISTRICTS, guesses, { t, nameOf }));
  placeKey = key;
  showFacts(answer);
}
async function showFacts(answer) {
  $('facts').replaceChildren();
  try { facts ??= (await import('./facts.js')).FACTS; } catch { return; } // the game works without them
  if (game.answer !== answer) return; // a new round started while they loaded
  const { hq, pop, popYear } = facts[answer.id] || {};
  const rows = [];
  if (hq) rows.push([t('fact.hq'), (lang === 'hi' && hq.hi) || hq.en]);
  if (pop) rows.push([t('fact.pop', { year: popYear }), pop.toLocaleString('en-IN')]);
  $('facts').replaceChildren(...rows.flatMap(([label, value]) => [el('dt', '', label), el('dd', '', value)]));
}

// How everyone did
const counter = counterAddress(location.hostname);
let totals = null, joining = false;
/** Sends today's finished game once, then gets the day's totals. If it fails, the next visit tries again. */
async function joinTotals() {
  if (!counter || joining) return;
  joining = true;
  let report = cleanReport(read(COUNTER_KEY), day);
  if (report?.day !== day) {
    report = newReport(day, daily.save);
    write(COUNTER_KEY, report);
  }
  try {
    const got = await (report.sent ? loadTotals(counter, day) : sendReport(counter, report));
    if (!report.sent) write(COUNTER_KEY, { ...report, sent: true });
    totals = cleanTotals(got, day);
    showTotals();
  } catch { joining = false; }
}
/** Counts today's game once it has a guess. If that fails, the next guess or visit tries again. */
let start = null, starting = false;
async function countStart() {
  if (!counter || starting) return;
  start = cleanStart(read(START_KEY), day) ?? start; // another tab may have counted it already
  if (start?.day !== day && daily.save.guesses.length) {
    start = newStart(day, daily.save);
    write(START_KEY, start);
  }
  if (!start || start.sent) return;
  starting = true;
  try {
    await sendStart(counter, start);
    start = { ...start, sent: true };
    write(START_KEY, start);
  } catch { /* tried again later */ }
  starting = false;
}
/** Yesterday's game, if it was finished without internet. */
async function sendLateReport() {
  const report = cleanReport(read(COUNTER_KEY), day);
  if (!counter || !report || report.sent || report.day === day) return;
  try {
    await sendReport(counter, report);
    if (read(COUNTER_KEY)?.day === report.day) write(COUNTER_KEY, { ...report, sent: true });
  } catch { /* the next visit tries again */ }
}
function showTotals() {
  const { guesses } = daily.save, state = status(daily.save, dailyAnswer.id);
  const show = totals && game === daily && state !== 'playing'; // never before the game is over
  $('everyone').hidden = !show;
  if (!show) return;
  const { played, missed, first } = totals, percent = (n) => Math.round((n / played) * 100);
  $('everyone-summary').textContent = t('counter.summary', { n: played.toLocaleString('en-IN'), percent: percent(played - missed) });
  const rows = totalRows(totals, state === 'won' ? guesses.length : 'X', t);
  drawBars($('everyone-spread'), rows.map(([label, n, mine]) => [label, n, `${mine ? `${t('counter.you')} ` : ''}${percent(n)}%`, mine]));
  const common = first && byId.get(Number(first.id)) || byId.get(first?.id); // newer districts have ids like Q147011
  $('everyone-first').textContent = common ? t('counter.first', { name: nameOf(common) }) : '';
}

// Scenery. It is repainted only when the landscape, the light or the size changes.
const darkMode = matchMedia('(prefers-color-scheme: dark)');
const view = document.querySelector('.view'), scenery = $('scenery');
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
  // Let the page show first, so typing is never held up.
  paintTimer = setTimeout(() => paintLayers(key, { width, height, roadY, stoneWidth: $('stone').offsetWidth, terrain, time }), 60);
}
/** Paints every layer out of sight, a few milliseconds at a time, then swaps them in together. */
async function paintLayers(key, scene) {
  const { width, height } = scene, scale = Math.min(2, devicePixelRatio || 1), canvases = [];
  let rest = performance.now() + 8;
  for (const layer of sceneLayers(scene)) {
    const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.className = layer.name;
    canvas.width = Math.round(width * layer.copies * scale * layer.detail);
    canvas.height = Math.round(layer.height * scale * layer.detail);
    Object.assign(canvas.style, { top: `${(layer.top / height) * 100}%`, width: `${layer.copies * 100}%`, height: `${(layer.height / height) * 100}%` });
    // Canvas sizes are whole pixels, so fill exactly that, or the last column can be left half painted.
    ctx.scale(canvas.width / (width * layer.copies), canvas.height / layer.height);
    ctx.translate(0, -layer.top);
    const steps = paintLayer(ctx, layer.name, { ...scene, copies: layer.copies });
    while (!steps.next().done) {
      if (performance.now() < rest) continue;
      await new Promise((done) => { setTimeout(done); });
      if (key !== painted) return; // the scene changed meanwhile, and a new painting has started
      rest = performance.now() + 8;
    }
    canvases.push(canvas);
  }
  scenery.style.setProperty('--drift-time', `${Math.round(width / 1.5)}s`); // the same slow speed on every screen
  scenery.replaceChildren(...canvases);
  scenery.classList.add('ready');
}
// Nothing moves while nobody can see it, which saves battery.
let onScreen = true;
const restScene = () => scenery.classList.toggle('paused', document.hidden || !onScreen);
new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; restScene(); }).observe(view);
document.addEventListener('visibilitychange', restScene);

function setMode(mode) {
  game = mode === 'practice' ? practice : daily;
  if (game === practice && !practice.answer) loadPractice();
  $('practice-state').value = practice.filter;
  history.replaceState(null, '', mode === 'practice' ? '#practice' : location.pathname + location.search);
  startRound();
}
function clearMessages() {
  for (const id of ['message', 'share-status', 'live']) $(id).textContent = '';
  $('share-text').hidden = true;
}
function startRound() {
  input.value = '';
  clearMessages();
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
  shown = !knowsState() && !input.value.trim() ? [] : shortlist(search(open, input.value, hindi), knowsState());
  active = -1;
  input.removeAttribute('aria-activedescendant');
  options.replaceChildren(...shown.map((d, i) => {
    const li = el('li', '', nameOf(d));
    if (!knowsState()) li.append(' ', el('small', '', stateOf(d.state)));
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
  input.value = knowsState() ? nameOf(d) : nameAndState(d);
  $('message').textContent = '';
  closeOptions();
}

input.addEventListener('input', () => { $('message').textContent = ''; openOptions(); });
input.addEventListener('focus', () => {
  openOptions();
  if (matchMedia('(pointer: coarse)').matches) {
    document.body.classList.add('typing');
    $($('recap').hasChildNodes() ? 'recap' : 'guess-label').scrollIntoView({ block: 'start' });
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
// Pressing Guess must not take focus from the box: the page would shift and the press would be lost.
$('form').querySelector('[type="submit"]').addEventListener('mousedown', (e) => e.preventDefault());
options.addEventListener('pointerdown', (e) => e.preventDefault()); // keep focus in the box while scrolling
options.addEventListener('mousedown', (e) => e.preventDefault());
options.addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (li) choose(shown[[...options.children].indexOf(li)]);
});

$('form').addEventListener('submit', (e) => {
  e.preventDefault();
  if (dayNumber(Date.now()) !== day) return location.reload();
  if (game === daily) syncDaily();
  const { answer } = game;
  if (status(game.save, answer.id) !== 'playing') return render();
  const d = guessFor(pool(), input.value, hindi);
  let problem = '';
  if (!input.value.trim()) problem = t('problem.empty');
  else if (!d) problem = knowsState() ? t('problem.unknown-in-state', { state: stateOf(answer.state) }) : t('problem.unknown');
  else if (game.save.guesses.includes(d.id)) problem = t('problem.repeat', { name: nameOf(d) });
  $('message').textContent = problem;
  if (problem) {
    closeOptions(); // the list would cover the message
    return render();
  }

  game.save = addGuess(game.save, d.id, answer.id);
  if (game === daily) countStart();
  const stored = game === daily ? write(DAILY_KEY, daily.save) : savePractice();
  collect(game);
  if (!stored) for (const id of ['message', 'share-status']) $(id).textContent = t('problem.storage'); // only one is on show
  input.value = '';
  closeOptions();
  if (matchMedia('(pointer: coarse)').matches) input.blur(); // puts the phone's keyboard away
  render({ fresh: true });
  scrollTo({ top: 0 });
  const state = status(game.save, answer.id);
  if (state === 'playing') {
    const c = clue(d, answer);
    const spoken = [t('live.clue', { name: nameOf(d), km: c.km, dir: dirText(c.dir), left: $('stone-note').textContent })];
    if (game.save.hard && game.save.guesses.length === HARD_GUESSES) spoken.push(t('live.state', { state: stateOf(answer.state) }));
    $('live').textContent = spoken.join(' ');
  } else {
    $('live').textContent = t(`live.${state}`, { name: nameOf(answer) });
    $(game === daily ? 'share' : 'next-round').focus({ preventScroll: true });
    if (state === 'won') celebrate();
  }
});

function resultText() {
  const local = !/^https?:$/.test(location.protocol) || ['localhost', '127.0.0.1'].includes(location.hostname);
  return shareText({
    t, day, state: stateOf(dailyAnswer.state), answer: dailyAnswer, guesses: daily.save.guesses.map((id) => byId.get(id)),
    streak: currentStreak(daily.save, day), hard: daily.save.hard, url: local ? '' : location.origin + location.pathname,
  });
}
async function copyResult() {
  const text = resultText();
  try {
    await navigator.clipboard.writeText(text);
    $('share-status').textContent = t('result.copied');
  } catch {
    const box = $('share-text');
    box.hidden = false;
    box.value = text;
    box.focus();
    box.select();
    $('share-status').textContent = t('result.copy-blocked');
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
function fillStates() {
  const menu = $('practice-state');
  const states = [...new Set(DISTRICTS.map((d) => d.state))].sort((a, b) => byText(stateOf(a), stateOf(b)));
  menu.replaceChildren(menu.options[0], ...states.map((state) => new Option(stateOf(state), state)));
  menu.value = practice.filter;
}
$('practice-state').addEventListener('change', (e) => {
  practice.filter = e.target.value;
  newRound();
  startRound();
});
$('hard').addEventListener('change', (e) => {
  if (game === daily) syncDaily();
  if (game.save.guesses.length) return render();
  game.save = { ...game.save, hard: e.target.checked };
  if (game === daily) write(DAILY_KEY, daily.save);
  else newRound(); // the state was already on show, so start on a new district
  startRound();
});
$('next-round').addEventListener('click', () => { newRound(); startRound(); scrollTo({ top: 0 }); });
$('mode-daily').addEventListener('click', () => setMode('daily'));
$('mode-practice').addEventListener('click', () => setMode('practice'));

$('skip-tips').addEventListener('click', () => {
  tipsSkipped = true;
  write(SKIP_TIPS_KEY, true);
  $('tips').hidden = true;
  input.focus({ preventScroll: true });
});

// Help and stats
const inJharkhand = (name) => DISTRICTS.find((d) => d.state === 'Jharkhand' && d.name === name);
const example = { guess: inJharkhand('East Singhbhum'), answer: inJharkhand('Ranchi') };
/** Fills a list with bars: [label, size, text on the bar, is it the player's own]. */
function drawBars(list, rows) {
  const most = Math.max(1, ...rows.map((r) => r[1]));
  list.replaceChildren(...rows.map(([label, n, text, mine]) => {
    const li = el('li', mine ? 'mine' : ''), track = el('span'), bar = el('div', 'bar', text);
    bar.style.width = `${(n / most) * 100}%`;
    track.append(bar);
    li.append(el('span', '', label), track);
    return li;
  }));
}
function showStats() {
  if (syncDaily()) render();
  const { stats } = daily.save, s = summary(stats);
  $('totals').replaceChildren(...[['played', s.played], ['won', `${s.percent}%`], ['streak', currentStreak(daily.save, day)], ['best', stats.best]]
    .map(([key, value]) => { const div = el('div'); div.append(el('dt', '', t(`stats.${key}`)), el('dd', '', value)); return div; }));
  drawBars($('spread'), [...stats.wins.map((n, i) => [t('stats.tries', { n: i + 1 }), n, n]), [t('stats.missed'), stats.losses, stats.losses]]);
  $('stats').showModal();
}
$('open-found').addEventListener('click', () => {
  $('found-list').replaceChildren(drawCollection(sorted, loadFound(), { t, nameOf, stateOf, onPractise: practise }));
  $('found').showModal();
  $('found').scrollTop = 0; // as in Help
});
/** Starts a practice game in one state, from the collection. */
function practise(state) {
  $('found').close();
  practice.filter = state;
  practice.save = newSave(0); // the state is chosen, so hard mode is off
  newRound();
  setMode('practice');
  $('mode-practice').focus({ preventScroll: true }); // not back on the Found button
  scrollTo({ top: 0 });
}
$('open-stats').addEventListener('click', showStats);
$('open-help').addEventListener('click', () => {
  $('help').showModal();
  $('help').scrollTop = 0; // the browser scrolls down to the first button
});
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => { // a click on the dark area outside closes it
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });
}

// Switching language
/** Fills in the text that never changes during a game: every element with data-t, or data-t-label for its aria-label. */
function showFixedText() {
  const { guess, answer } = example, c = clue(guess, answer);
  const vars = { name: nameOf(guess), km: c.km, dir: dirText(c.dir), state: stateOf('Arunachal Pradesh') }; // for the help text
  for (const node of document.querySelectorAll('[data-t]')) node.textContent = t(node.dataset.t, vars);
  for (const node of document.querySelectorAll('[data-t-label]')) node.setAttribute('aria-label', t(node.dataset.tLabel));
  board($('example'), guess, answer);
}
/** Puts the page into the current language. The game and anything typed stay as they are. */
function showLanguage() {
  t = makeT(lang, ...TEXT_TABLES);
  sorted = lang === 'hi' ? [...DISTRICTS].sort((a, b) => byText(nameOf(a), nameOf(b))) : DISTRICTS;
  document.documentElement.lang = lang;
  $('language').lang = lang === 'hi' ? 'en' : 'hi'; // the button is written in the other language
  showFixedText();
  fillStates();
}
async function loadHindiNames() {
  if (lang !== 'hi' || hindi !== NO_HINDI) return;
  try { hindi = await import('./names-hi.js'); } catch { return; } // the game works without it
  showLanguage();
  render();
  if (!options.hidden) openOptions(); // the player was already typing
}
$('language').addEventListener('click', () => {
  lang = lang === 'hi' ? 'en' : 'hi';
  write(LANGUAGE_KEY, lang);
  showLanguage();
  clearMessages(); // they were in the old language
  closeOptions();
  render();
  loadHindiNames();
});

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
// Browsers inside apps, such as Claude's, refuse it and put an error in the console each time.
const insideApp = /\b(Claude|Electron)\//.test(navigator.userAgent);
if (!editing && !insideApp) navigator.serviceWorker?.register('sw.js').catch(() => {}); // the game works without it

function tick() {
  const mins = Math.ceil(msToNextDay(Date.now()) / 60000);
  $('next').textContent = t('result.countdown', { h: Math.floor(mins / 60), m: mins % 60 });
}
function checkDay() {
  if (dayNumber(Date.now()) !== day) return location.reload();
  if (syncDaily()) render();
  updateScene();
  if (game === daily && status(daily.save, dailyAnswer.id) !== 'playing') tick();
}
setInterval(checkDay, 15000);
window.addEventListener('hashchange', () => setMode(location.hash === '#practice' ? 'practice' : 'daily'));
darkMode.addEventListener('change', updateScene);
new ResizeObserver(updateScene).observe(view);
window.addEventListener('resize', updateScene);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });

collect(daily); // games won before the collection existed
if (read(PRACTICE_KEY)) { loadPractice(); collect(practice); }
$('counter-help').hidden = !counter;
window.addEventListener('online', () => { countStart(); if (status(daily.save, dailyAnswer.id) !== 'playing') joinTotals(); });
sendLateReport();
countStart();
showLanguage();
setMode(location.hash === '#practice' ? 'practice' : 'daily');
loadHindiNames();
