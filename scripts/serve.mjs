// Small local server for playing and testing. Not needed once the site is online.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml', jpg: 'image/jpeg', png: 'image/png', webmanifest: 'application/manifest+json' };
const TOP = new Set(['index.html', 'icon.svg', 'preview.jpg', 'sw.js', 'manifest.webmanifest']);
const isSiteFile = (path) => TOP.has(path) || /^(css|js|icons)\/[\w-]+\.\w+$/.test(path);
const port = Number(process.env.PORT) || 4173;
createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.slice(1) || 'index.html';
  if (!isSiteFile(path)) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(new URL(`../${path}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': TYPES[path.split('.').pop()], 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`Play at http://localhost:${port}`));
