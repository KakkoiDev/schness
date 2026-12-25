# What one step costs in each Rust engine

Times the same operations on the same 24 positions in `engine-rust/` (old) and `engine-deep/` (new), counts heap
allocations, and asks how deep the new engine gets when it may only look at as many positions as the old one.
The report is `docs/engine-old-vs-new-2026-12-25.md`.

```sh
cd research/engine-operations
node positions.mjs && cargo run --release --locked
node operations.mjs                                    # the same operations in both JavaScript engines
cargo run --release --locked -- positions.json 10 1e9  # the new engine natively, 10 actions ahead; milliseconds last
cargo run --release --locked -- positions.json show    # how both hold the first position
```

`node scripts/bench-deep-engine.js` runs all of it, next to the engines in JavaScript and WebAssembly.
