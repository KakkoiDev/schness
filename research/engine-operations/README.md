# What one step costs in each Rust engine

Times the same operations on the same 24 positions in `engine-rust/` (old) and `engine-deep/` (new), counts heap
allocations, and asks how deep the new engine gets when it may only look at as many positions as the old one.
The report is `docs/engine-old-vs-new-2026-12-25.md`.

```sh
cd research/engine-operations
node positions.mjs && cargo run --release --locked
```
