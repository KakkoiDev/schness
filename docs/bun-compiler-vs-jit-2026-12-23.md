# Bun's compiler against the JIT, and what speed is worth

23 December 2026. Question: does compiling the engine with `bun build --compile --aot` make it search faster
than running the same code on a JIT, and would more speed win more games?

**Answer.** No. On this engine the compiled build searched **10 to 23% fewer nodes per millisecond** than
Bun's own JIT. Rewriting the engine for its data (Rust, bitboards) gave **about 27 times** the nodes per
millisecond, and that version is the first of ours to hold its own against Fairy-Stockfish.

## Compiled against JIT

Same JavaScript, same 32 positions, depth 4. Every run of every runtime searched identical nodes with
identical scores, so the only difference is speed.

| Nodes per ms, median of 12 runs | Reference search | Competitive search |
| --- | ---: | ---: |
| Bun 1.5 JIT | 191 | 197 |
| **Bun 1.5 compiled ahead of time (`--aot`)** | **173 (0.90x)** | **151 (0.77x)** |
| Bun 1.5 single-file executable, still JIT | 214 (1.12x) | 203 (1.03x) |
| Node 24.16 | 194 (1.01x) | 192 (0.97x) |

| Best single run, nodes per ms | Reference search | Competitive search |
| --- | ---: | ---: |
| Bun 1.5 JIT | 276 | 249 |
| Bun 1.5 compiled ahead of time | 225 (0.82x) | 199 (0.80x) |

- Medians and best runs agree on the direction: compiled is slower.
- The JIT and Node rows are too close to rank. Single runs varied by 2x or more.
- What compiling did improve: the first pass of the reference search (334 ms against 376), and the file is
  55 MB instead of 140 MB. The competitive first pass was not faster (1,441 ms against 1,369).

**Likely reason.** `--explain` lists the slow paths it compiled: options objects built by spreading, tables
from `Object.fromEntries`, values read from a `Map`. The compiler cannot know their types in advance; a JIT
sees them at run time. Rewriting those lines might close the gap. That was not tried.

**Players are unaffected either way.** Browsers run JavaScript on their own JIT. A Bun executable cannot be
loaded by a page; WebAssembly can.

## Three engines, same 100 ms

48 positions under the Fairy match rules.

| Engine | Nodes per ms | Median depth |
| --- | ---: | ---: |
| JavaScript, Node JIT | 125 | 6 |
| `engine-rust/`, native, older | 135 | 6 |
| `engine-deep/`, WebAssembly, new | 3,344 | 12 |

"Rust is barely faster than the JIT" was true of the older Rust engine. It copies the JavaScript design:
text keys, cloned positions, rules read from JSON at every node. The language was never the bottleneck.
A node is not the same unit of work in every engine, so read depth alongside nodes.

## Does the speed matter against Fairy-Stockfish?

These games do **not** measure Bun: `engine-deep` is Rust compiled to WebAssembly. They show what speed is
worth. The engine and the openings stay the same; only our thinking time changes. Fairy always gets 100 ms.
One thread each, 160 games per row, colours balanced.

| Our time per move | Our median depth | Won | Lost | Drawn | Score |
| --- | ---: | ---: | ---: | ---: | ---: |
| 90 ms | 12 | 89 | 59 | 12 | **59%** |
| 9 ms, ten times less | 8 | 69 | 80 | 11 | **47%** |

For scale, our JavaScript engine scored 8 to 9% in this match at 100 ms in October (2 wins in 32 games).

- Ten times the speed was worth about 13 points of score. The margin of error is about 11 points, so the
  direction is likely and the size is not settled.
- Much of the jump since October is **not** raw speed. At 3.5 ms the new engine searches about as many nodes as
  the JavaScript one does in 100 ms, and it still won 18 of 32. Search and evaluation changed too.
- That 3.5 ms run (56%) even beat the 9 ms one, which shows how little 32 games prove.
- We score 78% with White and 41% with Black. Under these rules White has a large advantage.

## What a compiler-sized gain would be worth

`engine-deep` against itself, one side with a larger node budget:

| Speed advantage | Games | Won | Lost | Drawn | Score |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1.25x, about the compiled-to-JIT gap | 3,200 | 1,592 | 1,337 | 271 | 54% |
| 2x | 1,200 | 682 | 443 | 75 | 60% |
| 10x | 600 | 454 | 111 | 35 | 79% |

So speed does win games, and here compiling would cost about 4 points of score rather than gain any.

## Limits

- One laptop (Apple M3, 8 cores, 24 GB), busy with other programs: load 11 to 37 during the runtime runs. Each
  process counts by its fastest warm pass and the order rotated, but an idle machine should confirm this.
- Bun's `--aot` is marked experimental; this is version 1.5.0.
- Fairy ran as single-threaded WebAssembly with its neural network off, not as its full native build.
- The match uses the six-slot capture bank with quiet drops, not Classic. Evaluation weights were tuned for it.
- The engines' clocks differ slightly: we averaged 71 ms per move at the 90 ms setting, Fairy 96 ms.

## Repeat it

```sh
bun build --compile --aot --outfile=/tmp/aot scripts/bench-js-runtimes.js
bun build --compile --outfile=/tmp/jit scripts/bench-js-runtimes.js
node scripts/compare-js-runtimes.js --rounds 12 "Bun JIT=bun scripts/bench-js-runtimes.js" "Bun AOT=/tmp/aot" "Bun executable=/tmp/jit" "Node=node scripts/bench-js-runtimes.js"
node scripts/bench-deep-engine.js --positions 48
node scripts/run-deep-fairy.js --output games.jsonl --starts 16 --deep-millis 9 --plies 2 --seed 5
engine-deep/target/release/lab match 1 0 0 20000 400 2 1 - - 16000
```

All 352 Fairy games, move by move: `research/deep-fairy-2026-12-23/`.
