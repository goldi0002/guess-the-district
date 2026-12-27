// Small local server for playing and testing. Not needed once the site is online.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webmanifest: 'application/manifest+json' };
const FILES = new Set(['index.html', 'css/style.css', 'js/app.js', 'js/logic.js', 'js/data.js', 'js/scenes.js', 'icon.svg', 'preview.jpg',
  'sw.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png']);
const port = Number(process.env.PORT) || 4173;
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!FILES.has(path)) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(new URL(`../${path}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()], 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Play at http://localhost:${port}`));
