// Writes HINDI_REVIEW.md: every Hindi text beside its English, for a Hindi reader to check.
// Run with: node scripts/hindi-review.mjs
import { existsSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const cell = (entry) => (typeof entry === 'string' ? entry : `${entry.one} / ${entry.other}`).replaceAll('|', '\\|');

const out = [
  '# Hindi text to check', '',
  'Made by `node scripts/hindi-review.mjs`. Correct the Hindi in the file named above each table, not here.', '',
  'Words in `{curly brackets}` are filled in by the game and must stay as they are. `one / many` pairs are for a count of 1 and for other counts.',
];
for (const file of ['js/text.js', 'js/reveal.js', 'js/collection.js', 'js/counter.js']) {
  const url = new URL(file, root);
  if (!existsSync(url)) continue;
  const { TEXT } = await import(url);
  if (!TEXT) continue;
  out.push('', `## ${file}`, '', '| Key | English | Hindi |', '| --- | --- | --- |');
  for (const [key, english] of Object.entries(TEXT.en)) out.push(`| ${key} | ${cell(english)} | ${cell(TEXT.hi[key] ?? '(missing)')} |`);
}
writeFileSync(new URL('HINDI_REVIEW.md', root), `${out.join('\n')}\n`);
console.log('HINDI_REVIEW.md is up to date');
