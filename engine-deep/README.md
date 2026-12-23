# Deep engine

The strongest Schness engine. It deepens until its time runs out, so unlike `engine-wasm/` it does not
copy the JavaScript bot's moves, and its choices can differ between machines. It is the Bot Arena's
"Deep" level (`src/deep-engine.js`), our side of the Fairy-Stockfish match, and the self-play lab for
judging whether a ruleset is balanced.

`src/position.rs` holds the rules on bitboards, `src/search.rs` the search and evaluation, `src/wasm.rs`
the browser interface, `src/bin/lab.rs` the self-play program.

```sh
cargo build --release --locked --target wasm32-unknown-unknown --manifest-path engine-deep/Cargo.toml
cp engine-deep/target/wasm32-unknown-unknown/release/schness_deep.wasm assets/deep.wasm
node --test test/deep-engine.test.js   # same legal actions and positions as src/rules.js

node scripts/bench-deep-engine.js      # against the JavaScript and older native engines
node scripts/run-deep-fairy.js --output games.jsonl --starts 16

# Self-play: capture, flags, tempo, depth, games, random opening actions, seed, evaluation noise
cargo run --release --manifest-path engine-deep/Cargo.toml --bin lab -- play 1 8 2 5 300 2 1
```

| Lab code | Values |
| --- | --- |
| capture | 0 returns to its owner, 1 joins the capturer, 2 gone, 3 Turncoat, 4 shove |
| flags, added up | 1 drops may check, 2 four in line wins, 4 stalemate loses, 8 third repetition loses |
| tempo | 0 one action, 1 Black opens with two, 2 two actions every turn, 3 Black starts |

Double time is `1 8 2`. `assets/deep.wasm` is committed because the site has no build step. A rule change
in `src/rules.js` must be made here too; the test compares both.
