// Lets the game open without internet. The page itself always comes from the network when it can,
// so updates still arrive at once. The saved copy is one complete version, never a mix of two.
const VERSION = 'fb160247'; // both lines are filled in by npm run stamp
const FILES = ["css/style.css?v=8c170536","css/scenery.css?v=49ff832e","css/reveal.css?v=2c73a754","css/collection.css?v=68d8b4da","js/collection.js?v=86137c41","js/counter.js?v=7ffd0751","js/data.js?v=111a571e","js/facts.js?v=701bf1de","js/logic.js?v=8c88dcef","js/names-hi.js?v=39d7ab9c","js/reveal.js?v=0b0e56a9","js/scenes.js?v=e14aa724","js/text.js?v=6928199a","js/app.js?v=518f7f7e","manifest.webmanifest","icon.svg","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png"];
const PREFIX = 'guess-the-district-'; // other sites on the same address may have caches too
const CACHE = PREFIX + VERSION;
const WAIT = 3000; // on a very slow connection, use the saved page after this many ms

async function save() {
  const page = await fetch('./', { cache: 'reload' });
  const html = page.ok ? await page.clone().text() : '';
  // Just after an upload the server can still send the old page. Stop, and the browser tries again later.
  if (!FILES.filter((f) => f.includes('?v=')).every((f) => html.includes(f))) throw new Error('The page and files do not match yet');
  const cache = await caches.open(CACHE);
  await cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })));
  await cache.put('./', page);
}

async function clean() {
  const old = (await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
}

async function openPage(request) {
  const saved = await (await caches.open(CACHE)).match('./');
  const network = fetch(request);
  if (!saved) return network;
  const live = network.then((r) => (r.status >= 400 ? saved : r), () => saved);
  return Promise.race([live, new Promise((done) => { setTimeout(done, WAIT, saved); })]);
}

const openFile = async (request) => (await (await caches.open(CACHE)).match(request)) || fetch(request);

// A new version waits until the game is closed, so an open game keeps its own files.
self.addEventListener('install', (e) => e.waitUntil(save()));
self.addEventListener('activate', (e) => e.waitUntil(clean()));
self.addEventListener('fetch', (e) => {
  const { request } = e, url = new URL(request.url), home = new URL('./', self.location.href);
  if (request.method !== 'GET' || url.origin !== home.origin) return;
  if (request.mode === 'navigate') {
    if (url.pathname === home.pathname || url.pathname === `${home.pathname}index.html`) e.respondWith(openPage(request));
  } else if (url.pathname.startsWith(home.pathname)) e.respondWith(openFile(request));
});
