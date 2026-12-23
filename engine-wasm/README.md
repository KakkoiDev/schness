# Bot engine

The bot's fixed-depth search as a dependency-free WebAssembly module. It plays the exact move `src/bot.js`
plays, faster, for Classic and unrestricted-drop rules. Every other ruleset stays in JavaScript.

```sh
rustup target add wasm32-unknown-unknown
cargo build --release --locked --target wasm32-unknown-unknown --manifest-path engine-wasm/Cargo.toml
cp engine-wasm/target/wasm32-unknown-unknown/release/schness_bot.wasm assets/bot.wasm
node --test test/wasm-bot.test.js
```

`assets/bot.wasm` is committed because the site has no build step. A change to evaluation, move order or
rules in `src/` must be made here too; the test compares both engines and fails otherwise.
