# Guess the District

A daily web game about India's districts. Everyone gets the same mystery district, and it changes at
midnight India time. You get the state as a hint, six tries, and a distance and direction after each guess.
Practice mode gives unlimited extra games, and stats are kept in the browser.

It is a static site: plain HTML, CSS and JavaScript, with no server, login or build step.

## Run it

You need [Node.js](https://nodejs.org/) 22 or newer. There is nothing to install.

    npm start     # play at http://localhost:4173
    npm test      # run the tests

## Files

- `index.html`, `css/`, `js/`, `icon.svg`: the site
- `js/logic.js`: distance, direction, daily pick, streak and share text
- `js/scenes.js`: the drawn scenery behind the stone
- `data/`: source data, spelling corrections and the daily order
- `scripts/build-data.mjs`: rebuilds `js/data.js` and `DATA_REPORT.md` with `npm run build-data`

Do not edit or delete `data/daily-order.json` after launch. It fixes which district appears on which day.

## Data credits

District names and coordinates come from [GeoNames](https://www.geonames.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data was filtered and some names were
edited. [Wikidata](https://www.wikidata.org/) (CC0) was used to check spellings. See
[DATA_REPORT.md](DATA_REPORT.md) for the date, checks, changes and limits.
