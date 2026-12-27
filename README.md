# Guess the District

A daily web game about India's districts. Everyone gets the same mystery district, and it changes at
midnight India time. You get the state as a hint, six tries, and a distance and direction after each guess.
In hard mode the state is hidden for three guesses. Practice mode gives unlimited extra games, and stats are kept in the browser.

It is a static site: plain HTML, CSS and JavaScript, with no server or login.

## Run it

You need [Node.js](https://nodejs.org/) 22 or newer. There is nothing to install.

    npm start     # play at http://localhost:4173
    npm test      # run the tests

Offline play is off on localhost, so it can't hide your edits. To try it, open http://localhost:4173/?offline.

## Files

- `index.html`, `css/`, `js/`, `icon.svg`: the site
- `js/logic.js`: distance, direction, daily pick, streak and share text
- `js/scenes.js`: paints the scenery behind the stone, lit by the time of day in India
- `sw.js`: keeps a copy of the game for playing offline
- `manifest.webmanifest`, `icons/`: name and icons for the home-screen app
- `preview.jpg`: the picture shown when the link is shared, drawn by `scripts/preview.html`
- `data/`: source data, spelling corrections, extra search names and the daily order
- `scripts/build-data.mjs`: rebuilds `js/data.js` and `DATA_REPORT.md` with `npm run build-data`

Do not edit or delete `data/daily-order.json`. It fixes which district appears on which day. To add or
retire a district, change `data/new-districts.json` and run `npm run build-data`. It leaves the next 30 days
as they are and places new districts after that.

## Before you upload a change

Run `npm run stamp`, then `npm test`. Stamping updates the `?v=` codes in `index.html` and `sw.js`, so browsers
never mix old and new files. A test fails if you forget.

## Data credits

District names and coordinates come from [GeoNames](https://www.geonames.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data was filtered and some names were
edited. [Wikidata](https://www.wikidata.org/) (CC0) was used to check spellings and for
three Delhi locations. See
[DATA_REPORT.md](DATA_REPORT.md) for the date, checks, changes and limits.
