# Changing the game

`npm start` runs the game at http://localhost:4173, and `npm test` runs the tests.

## Before you upload a change

Run `npm run stamp`, then `npm test`. Stamping updates the `?v=` codes in `index.html` and `sw.js`, so browsers
never mix old and new files. A test fails if you forget.

## Where things are

| Path | What it does |
| --- | --- |
| `index.html`, `css/` | The page and its styles |
| `js/app.js` | The page's behaviour: guesses, buttons, saving, language |
| `js/logic.js` | Distance, direction, daily pick, streak and share text |
| `js/text.js` | Every word on the main screens, in English and Hindi |
| `js/reveal.js`, `js/collection.js` | The dot picture and the "Your India" collection, each with its own words |
| `js/scenes.js` | Paints the scenery behind the stone |
| `js/counter.js`, `server/` | "How everyone did". See [server/README.md](server/README.md) |
| `js/data.js`, `js/facts.js`, `js/names-hi.js` | Made by scripts from `data/`. Don't edit them by hand |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline play and the home-screen app |
| `preview.jpg` | The picture shown when the link is shared, drawn by `scripts/preview.html` |
| `docs/` | Screenshots for the README |
| `CNAME` | The game's own web address, for GitHub Pages. Don't delete it |

Offline play is off on localhost, so it can't hide your edits. To try it, open http://localhost:4173/?offline.

## Changing the data

Use a source you can link to, with a licence that allows it. Never guess a district or a coordinate.

- **District names and places:** change the files in `data/`, then run `npm run build-data`. It rebuilds
  `js/data.js` and `DATA_REPORT.md`.
- **Adding or retiring a district:** change `data/new-districts.json`, then run `npm run build-data`. The next 30
  days stay as they are, and new districts come after that.
- **Facts and Hindi names:** change `data/extra-corrections.json`, then run `npm run build-extra`. Run it after
  `build-data` too. `scripts/fetch-extra.mjs` downloads fresh data.

Do not edit or delete `data/daily-order.json`. It fixes which district appears on which day. From day 4 on, no
state comes up twice within a week. Days 4 to 17 are mostly in states with few districts, to be easier for new players.
`npm run spread-order` made the rest of that order, and `build-data` keeps to it.

If `js/data.js` changes, the counter must be put online again. See [server/README.md](server/README.md).

## Changing the Hindi

The wording is in the `js/` file named above each table in [HINDI_REVIEW.md](HINDI_REVIEW.md). After a change, run
`npm run hindi-review` to update that list.
