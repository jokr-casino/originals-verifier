# JOKR Originals verifier

Recompute the result of a JOKR Originals round yourself, from the values the game publishes. No account, no network call: the code runs locally, in Node.js or in your browser.

It covers the 12 JOKR Originals: Crash, Dice, Limbo, Plinko, Wheel, Coinflip, Hilo, Keno, Mines, Roulette, Blackjack and Duel.

## Quick start

Requires Node.js 20 or later. There is no dependency to install.

```sh
git clone https://github.com/jokr-casino/originals-verifier.git
cd originals-verifier
npm test          # replays the published test vectors
node bin/verify.mjs dice --server-seed <seed> --client-seed <seed> --nonce <n> --chance-bp 5000 --mode under --stake 100
node bin/verify.mjs --game crash --seed <seed> --salt <salt> --terminal-hash <h0>
node bin/verify.mjs --help
```

The result is printed as JSON. The exit code is 1 when a commitment does not match.

You can also use the page in `docs/` ("Verify a round"), which runs the same code in the browser, or import the functions:

```js
import { verify } from './src/index.mjs';
const round = await verify('limbo', { serverSeed, clientSeed, nonce, serverSeedHash, targetCents: 200, stake: 100 });
```

## What you need, and where to find it

| Value | Where it is shown |
| --- | --- |
| Server seed hash | In the Fairness panel of the game, before you bet. |
| Client seed and nonce | In the Fairness panel, and on each bet record. |
| Server seed | Revealed on your past bets once you press "New seed" in the Fairness panel. |
| Game options and stake | On the bet record (win chance, rows, risk, picks, ...). |
| Crash: seed, salt, hash | On the bet record, after the round has crashed. |
| Crash: terminal hash and salt of the chain | Published at `https://jokr.casino/api/fair/crash-chain`. |

A server seed is never shown while it is in use. You can only verify a bet after you have rotated your seeds; from then on the old server seed is public to you and every bet made with it can be recomputed.

Stakes and payouts are whole numbers of the game's internal unit, as printed on the bet record.

## How a round is derived

### Per-player games (all except Crash)

Scheme `jokr-fair-1`:

- The server holds a 32-byte **server seed** and publishes `serverSeedHash = SHA-256(serverSeed)` before any bet.
- You hold a **client seed**, which you can change.
- The **nonce** is the number of the bet made with this pair of seeds: 0, 1, 2, ...

Random words come from `HMAC-SHA256(key = serverSeed, message = "<clientSeed>:<nonce>:<tag>:<counter>")`, with counter 0, 1, 2, ... Each 32-byte block is read as eight 32-bit big-endian words. The tag separates the uses within one bet.

A uniform integer in `[0, n)` is taken from one word `u` by rejection: `u` is accepted when `u < floor(2^32 / n) * n`, otherwise the next word is read; the result is `u mod n`. There is no modulo bias.

| Game | Tag | Derivation |
| --- | --- | --- |
| Dice | `dice` | roll = integer in `[0, 10000)`, shown as roll / 100. Under wins when roll < chance; over wins when roll >= 10000 - chance (chance in hundredths of a percent). |
| Limbo | `limbo` | h = first word. Result in hundredths = `min(1000000, floor(99 * 2^32 / h))`. Wins when result >= target. |
| Plinko | `plinko` | One integer in `[0, 2)` per row (0 left, 1 right). Bucket = number of 1s. Multiplier from the fixed table. |
| Wheel | `wheel` | Segment = integer in `[0, segments)`. Multiplier from the fixed table. |
| Keno | `keno` | First 10 entries of a Fisher-Yates shuffle of 0..39, sorted. Numbers are 0-based (board number minus 1). |
| Coinflip | `coinflip` | Flip k = k-th integer in `[0, 2)` (0 heads, 1 tails). |
| Hilo | `hilo` | Card i = i-th integer in `[0, 52)`, with replacement. Rank = card % 13 + 1 (1 = Ace, 13 = King). |
| Mines | `mines` | First `mines` entries of a Fisher-Yates shuffle of the tiles, sorted. Tiles are numbered from 0, row by row. |
| Roulette | `roulette` | Pocket = integer in `[0, 37)`. |
| Blackjack | `bj` | Six decks in a fixed order, shuffled with Fisher-Yates, dealt from the end of the shoe. |
| Duel | `duel:<round>` | House card of each round = integer in `[0, 3)` (red, blue, orange). Commission fraction from `duel:fee`. |

The paytables of Plinko, Wheel and Keno are in `src/tables/`. The test suite recomputes the exact return of every table.

### Payout rounding

Payouts are whole units. When the exact payout `num / den` is not whole, the whole part is always paid and one more unit is paid with probability exactly `remainder / den`. The draw comes from the tag `<game>:round` of the same bet, so the rounding can be verified like the result itself. This applies to Dice, Limbo, Plinko, Wheel, Keno, Coinflip and Hilo. Mines and Roulette round down.

### Crash

Crash is shared by all players, so it has no client seed. It uses a chain of hashes committed in advance:

- `h_N` is a secret; `h_(i-1) = SHA-256(h_i)`. The terminal hash `h_0` and a public salt are published before the first round.
- Round `i` uses `h_i` as its seed. `hash = SHA-256(seed + salt)` is shown while bets are open, and the seed is revealed after the crash.
- Applying SHA-256 `i` times to the revealed seed gives `h_0`.
- Crash point: `h` = first 52 bits of `HMAC-SHA256(key = seed, message = salt)`; crash point = `floor(99001 * 2^52 / (1000 * (2^52 - h))) / 100`, at least 1.00.
- A cash-out pays `stake * multiplier`; the fraction of a unit is rounded with a draw taken from `HMAC-SHA256(seed, "<salt>:cashout:<playerId>:<multiplier x 100>")`.

Each file in `src/games/` starts with the exact rule of its game.

## What a check proves, and what it does not

A matching hash proves that the server seed (or the Crash chain) was fixed before you placed the bet, and a matching result proves that the outcome was derived from that seed, your client seed and the nonce by the published method.

It does not prove that the server could not have chosen its seeds. Your protection against a chosen seed is your own client seed: the server commits to its seed before it knows the client seed you will use, so change it whenever you like. For Crash there is no client seed; the protection is that the whole chain was committed before the first round.

A check also says nothing about account limits (maximum bet, maximum win), which the server applies and which are not recomputed here.

## Test vectors

`npm test` replays the files in `test/vectors/`. Each vector carries a `source` field:

- `production`: a real round played on jokr.casino, whose seed has since been revealed. The file contains the revealed seeds, the nonce, the options, the expected result and the day of the round. It contains no account, bet or player identifier.
- `server-code`: **not a real round.** The expected values were produced by the game server's own code on seeds that were never used in play.

| Game | Vectors in this version |
| --- | --- |
| Crash (crash point, round hash, chain link) | production |
| Crash (cash-out rounding) | **server-code** - a real round would require publishing a player identifier |
| Dice, Limbo, Plinko, Wheel, Hilo, Keno, Mines, Roulette, Blackjack | production |
| **Coinflip** | **server-code only** - no production round with a revealed seed is available yet |
| **Duel** | **server-code only** - no production round with a revealed seed is available yet |

Coinflip and Duel are therefore checked against the server's code, but not yet against a round that a player actually played. Production vectors for these two games will be added in a later version and listed in `CHANGELOG.md`.

## How this repository is kept identical to the game servers

The functions here are extracted from the code of the games. Before each release they are compared with the server code on random inputs and replayed against revealed production rounds; a release is tagged only when every round matches. Rule changes are listed in `CHANGELOG.md`.

This repository contains no secret: no key, no unrevealed server seed, no environment variable. The verifier reads nothing but the values you give it.

## Reporting a problem

Open an issue, or see `SECURITY.md` for anything sensitive.

## Licence

MIT. See `LICENSE`.

Project page: https://jokr.casino/guides/provably-fair
