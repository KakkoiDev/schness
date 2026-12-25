# The deep engine, in JavaScript

`engine-deep/` once more, in plain JavaScript: the same bitboards, tables, 64-bit position names, move order, pruning
and weights. It exists to answer one question, what Rust itself brings, and nothing on the site may import it.
The answer is in `docs/engine-old-vs-new-2026-12-25.md`.

It searches the very same tree: `same-engine.js` compares actions, scores and the number of positions looked at with
`assets/deep.wasm`, on every ruleset and on random combinations of switches.

```sh
node --test research/engine-js/same-engine.js   # about ten seconds
node research/engine-js/example.mjs             # one position in both representations
node scripts/bench-deep-engine.js               # all five engines, about a minute and a half
```

- `npm test` does not run the comparison, so that a change to `engine-deep/` need not be made here too. The benchmark
  refuses to report when the two search different trees. Port the change, or delete this folder and its rows in the benchmark.
- The weights are read from `engine-deep/src/weights.rs`.
- It differs from Rust only where JavaScript wants it to: positions live in one preallocated block, 32 bytes each,
  instead of being returned by value; features are weighed while they are counted; 64-bit numbers are two halves.
- Matching Rust's 64-bit name costs JavaScript about a tenth of its speed. A name made for 32-bit arithmetic would be
  cheaper, but the two engines would then count slightly different positions.
