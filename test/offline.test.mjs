import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

const HOME = 'https://example.test/game/';
const file = (p) => new URL(`../${p}`, import.meta.url);
const source = readFileSync(file('sw.js'), 'utf8');
const html = readFileSync(file('index.html'), 'utf8');

/** Runs sw.js with a pretend network and cache. */
function worker(network) {
  const stores = new Map([['another-site-v1', new Map()], ['guess-the-district-old', new Map()]]);
  const full = (r) => new URL(typeof r === 'string' ? r : r.url, HOME).href;
  const events = {};
  const fetch = async (r) => network(full(r));
  const caches = {
    keys: async () => [...stores.keys()],
    delete: async (name) => stores.delete(name),
    open: async (name) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        match: async (r) => store.get(full(r))?.clone(),
        put: async (r, res) => { store.set(full(r), res); },
        addAll: async (list) => {
          const got = await Promise.all(list.map(fetch));
          if (got.some((r) => !r.ok)) throw new Error('missing file');
          list.forEach((r, i) => store.set(full(r), got[i]));
        },
      };
    },
  };
  class Request { constructor(url) { this.url = new URL(url, HOME).href; } }
  vm.runInNewContext(source, {
    caches, fetch, Request, URL, Promise, Error,
    setTimeout: (f, ms, v) => setTimeout(f, ms / 100, v), // 3 s becomes 30 ms
    self: { location: { href: `${HOME}sw.js` }, addEventListener: (type, f) => { events[type] = f; } },
  });
  const run = (type) => { let p; events[type]({ waitUntil: (x) => { p = x; } }); return p; };
  const get = (path, mode = 'cors') => {
    let answer = null;
    events.fetch({ request: { url: new URL(path, HOME).href, method: 'GET', mode }, respondWith: (x) => { answer = x; } });
    return answer;
  };
  return { run, get, stores };
}
const online = (url) => new Response(url === HOME ? html : `file ${url}`);
const offline = () => { throw new TypeError('offline'); };

test('every file needed offline exists, and the manifest points at real icons', () => {
  const files = JSON.parse(source.match(/const FILES = (\[.*?\]);/s)[1]);
  assert.ok(files.length >= 10);
  for (const f of files) assert.ok(existsSync(file(f.split('?')[0])), f);
  const { icons } = JSON.parse(readFileSync(file('manifest.webmanifest'), 'utf8'));
  for (const { src, sizes } of icons) {
    const png = readFileSync(file(src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, sizes);
  }
});

test('the whole game opens offline after one visit', async () => {
  let net = online;
  const w = worker((u) => net(u));
  await w.run('install');
  net = offline;
  assert.equal(await (await w.get('./?x=1', 'navigate')).text(), html);
  for (const f of html.matchAll(/(?:css|js)\/[\w-]+\.\w+\?v=\w{8}/g)) assert.ok((await w.get(f[0])).ok, f[0]);
});

test('online, the newest page is used; a slow or broken server falls back to the saved one', async () => {
  let net = online;
  const w = worker((u) => net(u));
  await w.run('install');
  net = () => new Response('newer page');
  assert.equal(await (await w.get('./', 'navigate')).text(), 'newer page');
  net = () => new Response('error', { status: 503 });
  assert.equal(await (await w.get('./', 'navigate')).text(), html);
  net = () => new Promise(() => {});
  assert.equal(await (await w.get('./', 'navigate')).text(), html);
});

test('a page that does not match its files is never saved', async () => {
  const w = worker((u) => new Response(u === HOME ? 'old page' : 'file'));
  await assert.rejects(w.run('install'), /do not match/);
  assert.equal(w.stores.size, 2);
});

test('cleaning up removes only old copies of this game, and other pages are left alone', async () => {
  const w = worker(online);
  await w.run('install');
  await w.run('activate');
  assert.ok(w.stores.has('another-site-v1'));
  assert.ok(!w.stores.has('guess-the-district-old'));
  assert.equal(w.stores.size, 2);
  assert.equal(w.get('README.md', 'navigate'), null);
  assert.equal(w.get('https://example.test/other/a.js'), null);
});
