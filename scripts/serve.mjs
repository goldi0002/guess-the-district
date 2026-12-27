// Small local server for playing and testing. Not needed once the site is online.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { localCounter } from '../server/local.mjs';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webmanifest: 'application/manifest+json' };
const TOP = new Set(['index.html', 'icon.svg', 'preview.jpg', 'sw.js', 'manifest.webmanifest']);
const isSiteFile = (path) => TOP.has(path) || /^(css|js|icons)\/[\w-]+\.\w+$/.test(path);
const port = Number(process.env.PORT) || 4173;
const site = `http://localhost:${port}`;
// The results counter, starting empty each time. With --sample it starts with made-up players.
const counter = await localCounter({ site, sample: process.argv.includes('--sample') });
async function passToCounter(req, res) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const answer = await counter(new Request(site + req.url.slice('/counter'.length), { method: req.method, headers: req.headers, body }));
  res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(await answer.text());
}
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (path.startsWith('counter/')) return passToCounter(req, res);
  if (!isSiteFile(path)) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(new URL(`../${path}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()], 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Play at ${site}`));
