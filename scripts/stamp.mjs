// Adds a short content code to each file link in index.html. When a file changes, its link changes
// too, so browsers fetch the new one instead of mixing it with old copies. Run before every upload.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8').replace(/\r\n/g, '\n');
const stamped = (p) => `${p}?v=${createHash('sha256').update(read(p)).digest('hex').slice(0, 8)}`;

export function stamp(html) {
  const imports = Object.fromEntries(['data', 'logic', 'scenes'].map((m) => [`./js/${m}.js`, `./${stamped(`js/${m}.js`)}`]));
  return html
    .replace(/<script type="importmap">.*?<\/script>/s, `<script type="importmap">${JSON.stringify({ imports })}</script>`)
    .replace(/href="css\/style\.css[^"]*"/, `href="${stamped('css/style.css')}"`)
    .replace(/src="js\/app\.js[^"]*"/, `src="${stamped('js/app.js')}"`);
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('index.html', root), stamp(read('index.html')));
  console.log('index.html is up to date');
}
