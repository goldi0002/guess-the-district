# Guess the District

A daily web game about India's districts, in English and Hindi. Everyone gets the same mystery district, and a
new one arrives at midnight India time.

**[Play today's district](https://goldi0002.github.io/guess-the-district/)**

[![A kilometre stone with a question mark beside a road, and a green sign that says Guess the District](preview.jpg)](https://goldi0002.github.io/guess-the-district/)

[![Tests](https://github.com/goldi0002/guess-the-district/actions/workflows/test.yml/badge.svg)](https://github.com/goldi0002/guess-the-district/actions/workflows/test.yml)

## How to play

1. The kilometre stone shows the state. Type a district you think it could be.
2. Each guess shows how far away the answer is and which way to go.
3. Find it in six tries, then share your result. The share text never names the district.

| Playing | After a game | Your collection, in Hindi |
| --- | --- | --- |
| ![Three guesses in Himachal Pradesh, each with a distance and an arrow](docs/playing.png) | ![A picture with dots for the state's districts and the path of the guesses, with facts below](docs/finished.png) | ![A list of states in Hindi, with how many districts were found in each](docs/collection.png) |

## What's in it

- 770 districts across 29 states and union territories, each with at least seven districts
- Hard mode, which hides the state for three guesses
- Unlimited practice, from any state
- A collection of every district you find
- Scenery that changes with the state and the time of day in India
- Offline play, and an icon on your home screen
- No login and no ads. Your streak and collection stay in your browser

When you finish a daily game, your guesses are added to anonymous totals, so everyone can see how the day went.
[What the counter stores](server/README.md#what-is-stored)

## Run it on your computer

You need [Node.js](https://nodejs.org/) 22.13 or newer. There is nothing to install.

    npm start     # play at http://localhost:4173
    npm test      # run the tests

The game is plain HTML, CSS and JavaScript, with no framework and no build step. The counter is a small
[Cloudflare Worker](server/README.md), and the game works without it.

## Help improve it

Found a wrong district, a spelling mistake or Hindi that sounds odd?
[Open an issue](https://github.com/goldi0002/guess-the-district/issues/new). To change the code or data, read
[CONTRIBUTING.md](CONTRIBUTING.md).

## Data credits

District names and coordinates come from [GeoNames](https://www.geonames.org/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data was filtered and some names were edited.
[Wikidata](https://www.wikidata.org/) (CC0) was used to check spellings, for three Delhi locations, and for the
facts and Hindi names.

[DATA_REPORT.md](DATA_REPORT.md) and [EXTRA_DATA_REPORT.md](EXTRA_DATA_REPORT.md) list the dates, checks,
changes and limits. Doubtful facts are left out, not guessed.

## Rights

Copyright © 2026 goldi0002. All rights reserved. You're welcome to read the code and suggest changes, but please
ask before reusing it elsewhere. The GeoNames and Wikidata data keep their own licences, given above.
