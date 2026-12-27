// "Your India": every district the player has solved, state by state.
// It says how many districts are missing but never which ones, because a missing name could be the answer.

export const COLLECTION_KEY = 'guess-the-district-found';

export const TEXT = {
  en: {
    'collection.title': 'Your India',
    'collection.india': 'India',
    'collection.total': 'of {total} districts found',
    'collection.empty': 'Your collection is empty. Solve today\'s district or a practice game, and the district you find will be kept here.',
    'collection.states.one': '1 state complete',
    'collection.states.many': '{count} states complete',
    'collection.started': 'In progress',
    'collection.done': 'Complete',
    'collection.untouched': 'Not started',
    'collection.count': '{found} of {total}',
    'collection.all': 'All {total} found',
    'collection.left.one': '1 district still to find',
    'collection.left.many': '{count} districts still to find',
    'collection.practise': 'Practise {state}',
  },
  hi: {
    'collection.title': 'आपका भारत',
    'collection.india': 'भारत',
    'collection.total': 'ज़िले मिले, कुल {total} में से',
    'collection.empty': 'अभी यहाँ कोई ज़िला नहीं है। आज का ज़िला या अभ्यास का कोई ज़िला खोजें। जो ज़िला मिलेगा, वह यहाँ जुड़ जाएगा।',
    'collection.states.one': '1 राज्य पूरा',
    'collection.states.many': '{count} राज्य पूरे',
    'collection.started': 'जारी',
    'collection.done': 'पूरे हुए',
    'collection.untouched': 'शुरू नहीं हुए',
    'collection.count': '{total} में से {found}',
    'collection.all': 'सभी {total} मिले',
    'collection.left.one': '1 ज़िला खोजना बाकी है',
    'collection.left.many': '{count} ज़िले खोजने बाकी हैं',
    'collection.practise': '{state} का अभ्यास करें',
  },
};

/** The collection is a plain list of district ids, so it can be saved as JSON. */
export const addFound = (found, id) => (found.includes(id) ? [...found] : [...found, id]);

/** Turns whatever was in storage into a valid collection. */
export function cleanFound(saved, validIds) {
  const valid = new Set(validIds);
  return Array.isArray(saved) ? [...new Set(saved)].filter((id) => valid.has(id)) : [];
}

/**
 * States under way come first, the nearest to complete at the top, so there is always a next goal.
 * Then complete states, then untouched ones. Ties keep the order of the data, which is alphabetical.
 * Only counts of solved districts decide the order, so it says nothing about today's answer.
 */
export function progress(districts, found) {
  const have = new Set(found), byState = new Map();
  for (const d of districts) {
    if (!byState.has(d.state)) byState.set(d.state, { state: d.state, found: [], total: 0, done: false });
    const row = byState.get(d.state);
    row.total++;
    if (have.has(d.id)) row.found.push(d);
    row.done = row.found.length === row.total;
  }
  const group = (row) => (row.done ? 1 : row.found.length ? 0 : 2);
  const share = (row) => row.found.length / row.total;
  const states = [...byState.values()].sort((a, b) => group(a) - group(b) || share(b) - share(a));
  return {
    states,
    found: states.reduce((sum, row) => sum + row.found.length, 0),
    total: districts.length,
    statesDone: states.filter((row) => row.done).length,
  };
}

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  return node;
}
const plural = (t, key, count) => t(`${key}.${count === 1 ? 'one' : 'many'}`, { count });

/** The kilometre stone at the top, with the total on its face. */
function drawStone({ found, total }, t) {
  const stone = el('div', 'collection-stone'), face = el('p', 'collection-face');
  face.append(el('strong', '', found), ' ', el('span', '', t('collection.total', { total })));
  stone.append(el('p', 'collection-cap', t('collection.india')), face);
  return stone;
}

function drawState({ state, found, total, done }, { t, nameOf, stateOf, onPractise }) {
  const row = el('details', `collection-state ${done ? 'done' : found.length ? 'started' : 'untouched'}`);
  const summary = el('summary'), body = el('div', 'collection-body');
  const count = done ? t('collection.all', { total }) : t('collection.count', { found: found.length, total });
  summary.append(el('span', 'collection-name', stateOf(state)), ' ', el('span', 'collection-count', count));

  if (found.length) {
    const names = el('ul', 'collection-districts');
    names.append(...found.map((d) => el('li', '', nameOf(d))));
    body.append(names);
  }
  if (!done) {
    if (found.length) { // the bar repeats the count in the text, so screen readers can skip it
      const bar = el('span', 'collection-bar'), fill = el('span');
      bar.setAttribute('aria-hidden', 'true');
      fill.style.width = `${(found.length / total) * 100}%`;
      bar.append(fill);
      summary.append(bar);
    }
    const practise = el('button', '', t('collection.practise', { state: stateOf(state) }));
    practise.type = 'button';
    practise.addEventListener('click', () => onPractise(state));
    body.append(el('p', '', plural(t, 'collection.left', total - found.length)), practise);
  }
  row.append(summary, body);
  return row;
}

/** Everything below the dialog's heading. */
export function drawCollection(districts, found, options) {
  const { t } = options, all = progress(districts, found), root = el('div', 'collection');
  root.append(drawStone(all, t));
  if (!all.found) root.append(el('p', '', t('collection.empty')));
  if (all.statesDone) root.append(el('p', 'collection-states', plural(t, 'collection.states', all.statesDone)));
  const groups = [
    ['collection.started', all.states.filter((s) => s.found.length && !s.done)],
    ['collection.done', all.states.filter((s) => s.done)],
    ['collection.untouched', all.states.filter((s) => !s.found.length)],
  ];
  for (const [key, states] of groups) {
    if (states.length) root.append(el('h3', '', t(key)), ...states.map((s) => drawState(s, options)));
  }
  return root;
}
