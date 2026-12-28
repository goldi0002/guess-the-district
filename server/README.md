# The daily results counter

A small Cloudflare Worker that adds up finished daily games, so players can see how everyone did.
The game works the same without it. It is off until its address is filled in at the top of `js/counter.js`.

## What is stored

- Totals for each day: games by number of tries (normal and hard mode apart), games missed, and wrong first guesses
- How many games were started that day (normal and hard mode apart). Players don't see this number
- A random receipt for each start and each result, so one sent twice counts once. They are different from each other,
  new every day, and deleted after a few days

There is no name, account, location, device or list of a player's guesses. The sender's internet address is
used for a moment to limit floods, and is not stored by this code. Cloudflare handles it, as any web host does.

`SITE` in `wrangler.toml` is the game's address. If the game moves, change it and put the counter online again, or it
refuses every result.

There is no login, so a determined person could still send made-up results. Treat the totals as a guide.

## Try it on this computer

`npm start` runs the game with an empty counter. `npm start -- --sample` fills today with made-up players.

## Put it online

You need a free Cloudflare account and [Node.js](https://nodejs.org/). Run these in this `server` folder.

1. Sign in: `npx wrangler login`
2. Make the database: `npx wrangler d1 create guess-the-district`, and copy the `database_id` it shows into `wrangler.toml`
3. Make its tables: `npx wrangler d1 execute guess-the-district --remote --file schema.sql`
4. Put the counter online: `npx wrangler deploy`. It shows an address ending in `workers.dev`
5. Put that address, without a `/` at the end, in `ADDRESS` in `js/counter.js`. Then run `npm run stamp` and `npm test`, and upload the game

If step 4 refuses the `ratelimits` part, delete that part from `wrangler.toml`. The counter works without it.

**Run step 4 again whenever `js/data.js` changes.** The counter uses it to know each day's answer, and refuses
results that don't fit.

## See the numbers

Totals are hidden from players until 50 people have played that day (`LEAST_PLAYERS`). You can always see them:

    npx wrangler d1 execute guess-the-district --remote --command "SELECT * FROM counts ORDER BY day DESC, kind, n DESC LIMIT 100"

Rows of kind `start` are games begun. Compare them with the `normal` and `hard` rows, which are games finished: the
difference is games given up, or still being played.

## Free limits

Cloudflare's free plan allows 100,000 requests and 100,000 written rows a day (checked 27 December 2026). A game
writes up to 7 rows, counting its start and the later clean-up, so that is about 14,000 games a day. Past that, results are
refused until midnight UTC. Nothing is charged, and the game carries on.
