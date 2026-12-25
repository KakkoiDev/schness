# The old and the new Rust engine

25 December 2026. Old: `engine-rust/`, October. New: `engine-deep/`, 23 December, the one every bot level uses.

**The new engine looks at about 32 times more positions in the same time. It is faster because of how it stores
a position, not because it is written in Rust: the old one is Rust too, and is no faster than our JavaScript.**

## Measured

Same 24 positions, 100 ms each, in this repository's cloud container.

| | JavaScript | Old Rust, native | New Rust, in WebAssembly |
|---|---|---|---|
| Positions per millisecond | 127 | 128 | 4,100 |
| Median actions looked ahead | 6 | 6 | 12 |

Against Fairy-Stockfish on the same rules, counted as won, lost, drawn:

| | Time per action | Result |
|---|---|---|
| Old Rust, best version (r4) | 100 ms each | 2, 28, 2 |
| New | 90 ms against its 100 | 89, 59, 12 |

**Speed explains all of the extra depth.** Held to 12,800 positions, what the old engine manages in 100 ms, the
new one also reaches 6. Given 400,000 it reaches 11.

## Where the time went

Nanoseconds for one operation, both engines compiled natively.

| Operation | Old | New | Times faster | Old memory requests |
|---|---|---|---|---|
| List the legal moves | 1,056 | 37 | 28 | 7 |
| Identify the position | 296 | 3.5 | 85 | 8 |
| Make one move | 522 | 12 | 43 | 11 |
| See if the king is in check | 18 | 1.9 | 10 | 0 |

The new engine makes no memory requests in any of them.

## Why

1. **The board is ten small numbers.** The old one keeps 16 squares and lists of reserve pieces, 528 bytes plus
   more elsewhere in memory. The new one keeps one 16-bit number per kind of piece, one bit per square. "Which
   squares does this rook attack?" is one table lookup, and a whole position is 40 bytes.
2. **A position's name is a number, not a sentence.** To recognise a position it has seen, the old engine wrote it
   out as text, rules included, about 100 letters, several times per position. The new one mixes it into one 64-bit number.
3. **Moves are copied, not undone.** Copying 40 bytes is cheaper than recording how to reverse a move.
4. **Illegal moves are never made.** The old engine tries each move on a copy of the board and looks for check.
   The new one works out pins and blocks first, once per position.
5. **Rules are settled before the game.** The old engine looked up rule names in JSON at every step. The new one
   turns them into switches once.

## Lessons

- **Translating slow code into a faster language keeps it slow.** The old engine copied the JavaScript design, so
  it copied its speed. Compiled to WebAssembly it was 1.35 to 1.9 times slower than the JavaScript.
- **Fix the data before the search.** October went on tuning the old search: caches, ordering, pruning. It moved the
  Fairy result by a game or two in 32.
- **Measure one operation at a time.** Positions per millisecond said that it was slow. Timing each step says why.
- **Being allowed to play differently made it possible.** The old engine had to give the same moves as the JavaScript bot.
  Only the new one's rules must match, and a test compares them with the page's rules on all 52 rulesets.
- **General and fast are not opposites.** The new one plays every ruleset in the lab. This week's twelve new ones
  needed a few switches, and its speed did not change.

## What it cost

- The rules now exist twice more, in Rust, and every new one must be written in both languages.
- It fills 4 MB of tables when it starts.
- Its judgement of a position was tuned for one ruleset, the six-slot capture bank. More depth hides that; it does not fix it.
- Faster is not more fun, or fairer. In the Fairy match White scored 78% and Black 41%.

## Limits

The two engines count positions in slightly different ways, and prune differently. Timings move about 15% between
runs; one JavaScript run read 109. Nothing here was measured on a phone. The Fairy matches used different openings and
numbers of games, so compare them loosely.

## Run it again

```sh
cargo build --release --locked --manifest-path engine-rust/Cargo.toml
node scripts/bench-deep-engine.js
cd research/engine-operations && node positions.mjs && cargo run --release --locked
```
