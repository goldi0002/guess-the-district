// Adds a short content code to each file link in index.html. When a file changes, its link changes
// too, so browsers fetch the new one instead of mixing it with old copies. It also tells sw.js which
// files make up this version, for playing offline. Run before every upload.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
const code = (...parts) => parts.reduce((hash, part) => hash.update(part), createHash('sha256')).digest('hex').slice(0, 8);
const stamped = (p) => `${p}?v=${code(read(p))}`;
const ICONS = ['icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

/** The scripts that js/app.js needs before it can start. Those it loads later with import() are left out. */
function neededAtStart(file = 'app.js', found = new Set()) {
  for (const [, name] of read(`js/${file}`).matchAll(/^(?:import|export)\b[^;]*?from '\.\/([\w-]+\.js)'/gm)) {
    if (!found.has(name)) neededAtStart(name, found.add(name));
  }
  return found;
}

export function stamp(html) {
  const modules = readdirSync(new URL('js/', root)).filter((f) => f !== 'app.js').sort();
  const imports = Object.fromEntries(modules.map((f) => [`./js/${f}`, `./${stamped(`js/${f}`)}`]));
  const early = [...neededAtStart()].sort().map((f) => `  <link rel="modulepreload" href="${stamped(`js/${f}`)}">\n`).join('');
  return html
    .replace(/ *<link rel="modulepreload"[^>]*>\n/g, '')
    .replace(/ *<script type="module"/, (script) => early + script)
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports })}</script>`)
    .replace(/href="(css\/[\w-]+\.css)[^"]*"/g, (_, p) => `href="${stamped(p)}"`)
    .replace(/src="js\/app\.js[^"]*"/, `src="${stamped('js/app.js')}"`);
}
/** Fills in sw.js. Its version changes when anything the player loads changes. */
export function stampWorker(worker, html) {
  const files = [...new Set([...html.matchAll(/"(?:\.\/)?((?:css|js)\/[\w-]+\.\w+\?v=\w{8})"/g)].map((m) => m[1]))];
  const plain = ['manifest.webmanifest', 'icon.svg'];
  const version = code(html, ...plain.map(read), ...ICONS.map((p) => readFileSync(new URL(p, root))));
  return worker
    .replace(/const VERSION = '.*?';/, `const VERSION = '${version}';`)
    .replace(/const FILES = \[.*?\];/s, `const FILES = ${JSON.stringify([...files, ...plain, ...ICONS])};`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const html = stamp(read('index.html'));
  writeFileSync(new URL('index.html', root), html);
  writeFileSync(new URL('sw.js', root), stampWorker(read('sw.js'), html));
  console.log('index.html and sw.js are up to date');
}
