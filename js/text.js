// Every word the main screens show, in English and Hindi. After changing the Hindi, run
// `node scripts/hindi-review.mjs` to refresh the list a Hindi reader checks.
//
// {name} marks a value filled in by the page. Where the wording depends on the count n, give
// { one, other } instead of a single text. Both languages need the same keys and the same values.
// District and state names are never written here: they come from data.js and names-hi.js.

const en = {
  title: 'Kaunsa Zila',
  'language.other': 'हिन्दी',
  'menu.found': 'Found',
  'menu.stats': 'Stats',
  'menu.help': 'Help',
  'mode.label': 'Game type',
  'mode.daily': 'Today',
  'mode.practice': 'Practice',
  streak: { one: 'Streak: {n} day', other: 'Streak: {n} days' },

  'stone.label': 'Mystery district',
  'stone.which-state': 'Which state?',
  'stone.start': 'Find it in six tries',
  'stone.left': { one: '{n} try left', other: '{n} tries left' },
  'stone.won': 'Found in {n} of {max}',
  'stone.lost': 'This was the answer',

  'practice.state': 'Practice in state',
  'practice.any': 'Any state',
  'guide.question': 'Which district of {state} is it?',
  'guide.question-anywhere': 'Which district in India is it?',
  'tip.start': 'Tap the box and pick any district of {state}.',
  'tip.start-anywhere': 'Tap the box and pick any district in India.',
  'tip.clue': 'The answer is {km} {dir} of {name}. Pick a district in that direction.',
  'tip.closer': 'More yellow blocks mean you are closer. Keep going!',
  'tip.skip': 'Skip tips',
  'guess.label': 'Your guess',
  'guess.in-state': 'Tap to pick a district',
  'guess.anywhere': 'Any district in India',
  'guess.list': 'Districts',
  'guess.submit': 'Guess',
  'guess.hard': 'Hard mode: hide the state for three guesses',

  'problem.empty': 'Type a district name first.',
  'problem.unknown': 'Pick a district from the list.',
  'problem.unknown-in-state': 'Pick a district in {state} from the list.',
  'problem.repeat': 'You already tried {name}.',
  'problem.storage': 'Your browser is blocking storage, so a refresh will reset this game.',

  'board.correct': 'Correct',
  'board.list': 'Your guesses',
  km: '{km} km',
  'km.under-1': 'under 1 km',
  'dir.north': 'north',
  'dir.north-east': 'north-east',
  'dir.east': 'east',
  'dir.south-east': 'south-east',
  'dir.south': 'south',
  'dir.south-west': 'south-west',
  'dir.west': 'west',
  'dir.north-west': 'north-west',

  // Read aloud by screen readers after each guess
  'live.clue': '{name}: the answer is {km} {dir}. {left}.',
  'live.state': 'The state is {state}.',
  'live.won': 'Correct. The answer is {name}.',
  'live.lost': 'Out of tries. The answer is {name}.',

  'result.share': 'Share result',
  'result.copy': 'Copy result',
  'result.next-round': 'Next district',
  'result.copied': 'Copied. Paste it anywhere.',
  'result.copy-blocked': 'Your browser blocked copying. Copy the text below.',
  'result.text-label': 'Your result to copy',
  'result.countdown': 'Next district in {h} h {m} min',

  'result.collected': '{state}: {n} of {total} districts found',

  'about.where': 'Where it is',
  'fact.hq': 'Headquarters',
  'fact.pop': 'Population ({year} census)',
  'about.nearby': 'Closest districts',
  'about.wiki': 'Look up {name} on Wikipedia',

  // The result sent to friends. It must never name the district.
  'share.score': 'Kaunsa Zila #{day} {tries}/{max}',
  'share.hint': 'Hint: {state}',
  'share.hard': 'Hard mode: state hidden',
  'share.streak': '🔥 {n} days in a row',

  // One sentence with two links in it: GeoNames comes after the first part, the licence after the second.
  'credit.source': 'District data from',
  'credit.licence': ', licensed under',
  'credit.edited': ', with some names edited. Facts and Hindi names from Wikidata.',
  'credit.also': 'Also by the maker of this game:',
  'credit.ovi': 'Ovi, a free URL shortener',

  'help.title': 'How to play',
  'help.goal': 'Find the mystery district in six tries. The yellow top of the stone shows its state.',
  'help.board': 'After each guess, a green board shows how far away the answer is and which way to go.',
  'help.example': 'Here the answer is {km} {dir} of {name}. More yellow blocks mean you are closer.',
  'help.hard': 'In hard mode the state stays hidden for three guesses, and you can guess any district in India. Choose it before your first guess.',
  'help.daily': 'A new district arrives at midnight India time. Practice games are unlimited and never change your streak.',
  'help.distance': 'Distances run between one point in each district: usually its centre, or the main town for the newest districts.',
  'help.missing': 'Bichom in {state} is not in the list yet.',
  'help.install': 'To keep the game on your phone, choose "Add to Home Screen" in your browser\'s menu. It opens like an app and works without internet. On an iPhone, the app keeps its own streak and stats, separate from Safari.',
  'help.install-button': 'Add to home screen',
  close: 'Close',

  'stats.title': 'Your daily stats',
  'stats.played': 'Played',
  'stats.won': 'Won',
  'stats.streak': 'Streak',
  'stats.best': 'Best streak',
  'stats.spread': 'Tries needed',
  'stats.tries': { one: '{n} try', other: '{n} tries' },
  'stats.missed': 'Missed',
  'stats.where': 'Stats are kept only in this browser.',
};

// Words used throughout: अंदाज़ा = guess, कोशिश = try, जवाब = answer, मुश्किल खेल = hard mode, लगातार = streak.
const hi = {
  title: 'कौन सा ज़िला',
  'language.other': 'English',
  'menu.found': 'मिले',
  'menu.stats': 'आँकड़े',
  'menu.help': 'मदद',
  'mode.label': 'खेल का प्रकार',
  'mode.daily': 'आज',
  'mode.practice': 'अभ्यास',
  streak: 'लगातार {n} दिन',

  'stone.label': 'छिपा हुआ ज़िला',
  'stone.which-state': 'कौन सा राज्य?',
  'stone.start': 'छह कोशिशों में पहचानें',
  'stone.left': { one: '{n} कोशिश बाकी', other: '{n} कोशिशें बाकी' },
  'stone.won': { one: '{max} में से {n} कोशिश में मिला', other: '{max} में से {n} कोशिशों में मिला' },
  'stone.lost': 'यह था सही जवाब',

  'practice.state': 'अभ्यास के लिए राज्य',
  'practice.any': 'कोई भी राज्य',
  'guide.question': 'यह {state} का कौन सा ज़िला है?',
  'guide.question-anywhere': 'यह भारत का कौन सा ज़िला है?',
  'tip.start': 'बॉक्स दबाएँ और {state} का कोई भी ज़िला चुनें।',
  'tip.start-anywhere': 'बॉक्स दबाएँ और भारत का कोई भी ज़िला चुनें।',
  'tip.clue': 'जवाब {name} से {km} दूर, {dir} में है। उस दिशा का कोई ज़िला चुनें।',
  'tip.closer': 'जितने ज़्यादा पीले खाने, आप उतने ही पास। लगे रहें!',
  'tip.skip': 'सुझाव बंद करें',
  'guess.label': 'आपका अंदाज़ा',
  'guess.in-state': 'ज़िला चुनने के लिए दबाएँ',
  'guess.anywhere': 'भारत का कोई भी ज़िला',
  'guess.list': 'ज़िले',
  'guess.submit': 'जाँचें',
  'guess.hard': 'मुश्किल खेल: तीन अंदाज़ों तक राज्य छिपा रहे',

  'problem.empty': 'पहले ज़िले का नाम लिखें।',
  'problem.unknown': 'सूची में से कोई ज़िला चुनें।',
  'problem.unknown-in-state': 'सूची में से {state} का कोई ज़िला चुनें।',
  'problem.repeat': 'आप {name} पहले ही आज़मा चुके हैं।',
  'problem.storage': 'आपका ब्राउज़र खेल को सहेजने नहीं दे रहा, इसलिए पेज दोबारा खोलने पर यह खेल फिर शुरू से होगा।',

  'board.correct': 'सही जवाब',
  'board.list': 'आपके अंदाज़े',
  km: '{km} किमी',
  'km.under-1': '1 किमी से कम',
  'dir.north': 'उत्तर',
  'dir.north-east': 'उत्तर-पूर्व',
  'dir.east': 'पूर्व',
  'dir.south-east': 'दक्षिण-पूर्व',
  'dir.south': 'दक्षिण',
  'dir.south-west': 'दक्षिण-पश्चिम',
  'dir.west': 'पश्चिम',
  'dir.north-west': 'उत्तर-पश्चिम',

  'live.clue': '{name}: जवाब यहाँ से {km} दूर, {dir} में है। {left}।',
  'live.state': 'राज्य है {state}।',
  'live.won': 'सही जवाब। ज़िला है {name}।',
  'live.lost': 'कोशिशें खत्म हो गईं। सही जवाब है {name}।',

  'result.share': 'नतीजा दोस्तों को भेजें',
  'result.copy': 'नतीजा कॉपी करें',
  'result.next-round': 'अगला ज़िला',
  'result.copied': 'कॉपी हो गया। अब कहीं भी पेस्ट करें।',
  'result.copy-blocked': 'ब्राउज़र ने कॉपी नहीं करने दिया। नीचे लिखा नतीजा खुद कॉपी करें।',
  'result.text-label': 'कॉपी करने के लिए आपका नतीजा',
  'result.countdown': 'अगला ज़िला {h} घंटे {m} मिनट में',

  'result.collected': { one: '{state}: {total} में से {n} ज़िला मिला', other: '{state}: {total} में से {n} ज़िले मिले' },

  'about.where': 'यह कहाँ है',
  'fact.hq': 'मुख्यालय',
  'fact.pop': 'आबादी ({year} की जनगणना)',
  'about.nearby': 'सबसे पास के ज़िले',
  'about.wiki': 'विकिपीडिया पर {name} के बारे में पढ़ें',

  'share.score': 'कौन सा ज़िला #{day} {tries}/{max}',
  'share.hint': 'संकेत: {state}',
  'share.hard': 'मुश्किल खेल: राज्य छिपा हुआ',
  'share.streak': '🔥 लगातार {n} दिन',

  'credit.source': 'ज़िलों की जानकारी:',
  'credit.licence': ', लाइसेंस:',
  'credit.edited': '। कुछ नाम सुधारे गए हैं। जानकारी और हिंदी नाम Wikidata से।',
  'credit.also': 'इस खेल के निर्माता की ओर से:',
  'credit.ovi': 'Ovi, मुफ़्त URL शॉर्टनर',

  'help.title': 'कैसे खेलें',
  'help.goal': 'छह कोशिशों में छिपा हुआ ज़िला पहचानें। पत्थर के ऊपर पीले हिस्से में उसका राज्य लिखा है।',
  'help.board': 'हर अंदाज़े के बाद हरा बोर्ड बताता है कि जवाब कितनी दूर है और किस दिशा में है।',
  'help.example': 'यहाँ जवाब {name} से {km} दूर, {dir} में है। जितने ज़्यादा पीले खाने, आप जवाब के उतने ही पास।',
  'help.hard': 'मुश्किल खेल में तीन अंदाज़ों तक राज्य छिपा रहता है, और आप भारत के किसी भी ज़िले का नाम लिख सकते हैं। इसे पहला अंदाज़ा लगाने से पहले चुनें।',
  'help.daily': 'नया ज़िला रोज़ रात 12 बजे (भारत के समय से) आता है। अभ्यास जितना चाहें करें, इससे आपके लगातार दिनों की गिनती नहीं बदलती।',
  'help.distance': 'दूरी हर ज़िले की एक जगह से नापी जाती है: ज़्यादातर ज़िले के बीच से, और सबसे नए ज़िलों में मुख्य शहर से।',
  'help.missing': '{state} का एक नया ज़िला (Bichom) अभी सूची में नहीं है।',
  'help.install': 'खेल को फ़ोन पर रखने के लिए ब्राउज़र के मेन्यू में "होम स्क्रीन में जोड़ें" (Add to Home Screen) चुनें। यह ऐप की तरह खुलता है और बिना इंटरनेट के भी चलता है। iPhone पर ऐप के लगातार दिन और आँकड़े Safari से अलग रहते हैं।',
  'help.install-button': 'होम स्क्रीन में जोड़ें',
  close: 'बंद करें',

  'stats.title': 'रोज़ के खेल के आँकड़े',
  'stats.played': 'खेले',
  'stats.won': 'जीते',
  'stats.streak': 'लगातार दिन',
  'stats.best': 'सबसे ज़्यादा लगातार',
  'stats.spread': 'कितनी कोशिशें लगीं',
  'stats.tries': { one: '{n} कोशिश', other: '{n} कोशिशें' },
  'stats.missed': 'नहीं मिला',
  'stats.where': 'ये आँकड़े सिर्फ़ इसी ब्राउज़र में रहते हैं।',
};

export const TEXT = { en, hi };

/**
 * Returns t(key, vars), which gives the text for a key in one language. Each table is { en, hi },
 * so other screens can keep their own words. A text missing in Hindi is shown in English.
 */
export function makeT(lang, ...tables) {
  const words = Object.assign({}, ...tables.map((table) => table.en), ...tables.map((table) => table[lang]));
  return (key, vars = {}) => {
    const entry = words[key] ?? key;
    const text = typeof entry === 'string' ? entry : entry[vars.n === 1 ? 'one' : 'other'];
    return text.replace(/\{(\w+)\}/g, (gap, name) => vars[name] ?? gap);
  };
}

/** The saved choice, or else Hindi only for people whose browser puts Hindi first. */
export function pickLanguage(saved, browserLanguages = []) {
  if (Object.hasOwn(TEXT, saved ?? '')) return saved;
  return /^hi(-|$)/i.test(browserLanguages[0] ?? '') ? 'hi' : 'en';
}
