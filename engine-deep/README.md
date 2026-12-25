# Deep engine

The strongest Schness engine. It deepens until its time runs out, so unlike `engine-wasm/` it does not
copy the JavaScript bot's moves, and its choices can differ between machines. It plays the app's
bot levels (`src/deep-engine.js`), our side of the Fairy-Stockfish match, and the self-play lab for
judging whether a ruleset is balanced.

`src/position.rs` holds the rules on bitboards, `src/search.rs` the search and evaluation, `src/wasm.rs`
the browser interface, `src/mate.rs` the proof of forced mates (puzzle files and the puzzle page), `src/bin/lab.rs`
the self-play program.

```sh
cargo build --release --locked --target wasm32-unknown-unknown --manifest-path engine-deep/Cargo.toml
cp engine-deep/target/wasm32-unknown-unknown/release/schness_deep.wasm assets/deep.wasm
node --test test/deep-engine.test.js   # same legal actions and positions as src/rules.js

node scripts/bench-deep-engine.js      # against the JavaScript and older native engines
node scripts/run-deep-fairy.js --output games.jsonl --starts 16

# Self-play: capture, flags, tempo, depth, games, random opening actions, seed, evaluation noise
cargo run --release --manifest-path engine-deep/Cargo.toml --bin lab -- play 1 8 2 5 300 2 1
# Ladder: capture, flags, tempo, level, pairs of games, random opening actions, seed; Classic is 0 0 0
cargo run --release --manifest-path engine-deep/Cargo.toml --bin lab -- ladder 0 0 0 7 50 4 9
```

| Lab code | Values |
| --- | --- |
| capture | 0 returns to its owner, 1 joins the capturer, 2 gone, 3 Turncoat, 4 shove |
| flags, added up | 1 drops may check, 2 four in line wins, 4 stalemate loses, 8 third repetition loses, 16 place the whole reserve before play, 32 on the home rows only; for Double time 64 both first turns have one action, 128 both have two; 256 Black places a king first, 512 White places both kings and Black picks a side; 1024 Black wins draws, 2048 a king on the enemy home row wins, 4096 two different pieces a turn |
| tempo | 0 one action, 1 Black opens with two, 2 two actions every turn, 3 Black starts |
| limits, added up, after the tempo as `0:16` | when a drop may check: `limit` in `src/position.rs` |
| reserve size, after the limits as `0:0:4` | the most a reserve holds when captures join the capturer |

Double time is `1 8 2`. The switches are independent, so a ruleset nobody has written down is one line:
`1 9 2:8:4` is two actions a turn, a four-slot capture bank, and checking drops only while in check.

### Adding a ruleset

The search never asks which game it is playing. It asks the rules three things: which actions are legal,
what position each leads to, and whether the game is over.

1. If existing switches describe it, map its name to them in `engineRules` (`src/deep-engine.js`).
2. If it needs an idea no switch covers, add one to `Rules` in `src/position.rs`, used in `generate`,
   `play` or `Search::outcome`. Anything about earlier turns that a rule reads belongs in `memory`.
3. Add it to `src/rules.js` as well: the page still referees with those. `test/deep-engine.test.js` then
   compares the two on every preset, with no list to extend.

The search cannot reach the end of most games, so where it stops it scores the position. Those weights
are a sum of rows in `src/weights.rs`, one for every ruleset and one for each switch it uses, fitted to the engine's own
games by `scripts/tune-deep-weights.py`. `scripts/check-deep-weights.py` plays them against others.
 `assets/deep.wasm` is committed because the site has no build step. A rule change
in `src/rules.js` must be made here too; the test compares both.
