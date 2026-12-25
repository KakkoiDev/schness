# The old and the new Rust engine

25 December 2026. Old: `engine-rust/`, October. New: `engine-deep/`, 23 December, the one every bot level uses.

**The new engine looks at about 30 times more positions in the same time. Most of that comes from how it stores a
position. To check, we wrote it a third time, in JavaScript: that is already about 50 times quicker than the old
JavaScript at the same task. Rust makes it 1.8 times quicker again in the browser, and 2.6 times outside it.**

## Measured

Same 24 positions, in this repository's cloud container. The three new engines are one engine in three languages:
they give the same answers after looking at exactly the same positions.

| | Old, JavaScript | Old, Rust native | New, JavaScript | New, Rust in WebAssembly | New, Rust native |
|---|---|---|---|---|---|
| Milliseconds to look 6 actions ahead in all 24 | 5,112 | 4,403 | 99 | 57 | 37 |
| Milliseconds to look 10 ahead | | | 986 | 532 | 384 |
| Positions per millisecond, 100 ms each | 113 | 137 | 2,300 | 4,275 | 5,626 |
| Median actions looked ahead in 100 ms | 5 | 5 | 11 | 11 | 12 |

WebAssembly is what the site uses. "Native" means compiled for this computer, which a web page cannot do.

Against Fairy-Stockfish on the same rules, counted as won, lost, drawn:

| | Time per action | Result |
|---|---|---|
| Old Rust, best version (r4) | 100 ms each | 2, 28, 2 |
| New | 90 ms against its 100 | 89, 59, 12 |

**Speed explains nearly all of the extra depth.** Held to 12,800 positions, about what the old engines manage in 100 ms,
the new one reaches 6, one more than they do. Given 400,000 it reaches 11.

## One position, stored both ways

Black to move. Capital letters are White. White also holds a bishop and a knight in reserve, Black a rook and a bishop.

```
4  . k . .
3  . . . .
2  . R . n
1  . . . K
   a b c d
```

**Old: a list of 16 squares.** In JavaScript each piece is an object with words in it:

```js
{ board: [null, {owner: 'black', piece: 'king'}, null, null, null, null, null, null,
          null, {owner: 'white', piece: 'rook'}, null, {owner: 'black', piece: 'knight'},
          null, null, null, {owner: 'white', piece: 'king'}],
  banks: {white: ['bishop', 'knight'], black: ['rook', 'bishop']},
  turn: 'black', phase: 'play', repetitions: {}, rules: {...}, research: {...} }
```

The old Rust has the same shape, with a number for each piece:

```
board [0, 5, 0, 0, 0, 0, 0, 0, 0, 2, 0, 8, 0, 0, 0, 1], banks [[3, 4], [2, 3]], turn 1, phase "play", rules (JSON), ...
```

**New: one number per kind of piece.** Each has 16 bits, one per square: a4 is the lowest bit, d1 the highest.

| | King | Rook | Bishop | Knight | All | Reserve R, B, N |
|---|---|---|---|---|---|---|
| White | `0x8000` | `0x0200` | `0x0000` | `0x0000` | `0x8200` | 0, 1, 1 |
| Black | `0x0002` | `0x0000` | `0x0000` | `0x0800` | `0x0802` | 1, 1, 0 |

Four small numbers follow: turn 1, phase 3, no second action, nothing remembered. White's rook, `0x0200`, is
`0000 0010 0000 0000`. Put back on the board, with every occupied square beside it (`0x8200 | 0x0802 = 0x8a02`):

```
   White's rook    Occupied
4  . . . .         . 1 . .
3  . . . .         . . . .
2  . 1 . .         . 1 . 1
1  . . . .         . . . 1
   a b c d         a b c d
```

**Its name**, by which the engine recognises a position it has already searched:

| | |
|---|---|
| Old, 140 letters | `quiet-drops\|{"allowCheckingDrops":false,"experiment":"capture-bank","bankCapacity":6}\|null\|play\|black\|--bK--------------wR--bN------wK\|BN\|BR` |
| New, 8 bytes | `3f4190db6b71519e` |

**Its size:**

| | Bytes |
|---|---|
| Old, JavaScript | about 755 |
| Old, Rust | 528, plus 1,993 in 26 other places in memory |
| New, JavaScript | 32 |
| New, Rust native | 40, some of it unused padding |

**Which squares does the rook on b2 attack?** The old engines walk: from b2 go up, down, left and right one square at a time,
read the board, stop at a piece or the edge. The new one worked out every answer when it started, and looks this one
up by square and occupied squares: `slide[rook][9][0x8a02]` is `0x2d22`.

```
4  . 1 . .
3  . 1 . .
2  1 . 1 1
1  . 1 . .
   a b c d
```

**Is Black's king in check?** The old Rust finds the king, then goes through all 16 squares, and for each white piece asks
whether it could reach the king and whether anything stands between. The new one asks the question backwards: what would a
rook attack if it stood where the king stands? That is one lookup, `slide[rook][1][0x8a02] = 0x022d`. Then it keeps only the
squares that hold a white rook: `0x022d & 0x0200 = 0x0200`. Not zero, so it is check. It does the same for the other three pieces.

**One move, in one number.** Black can block with the knight, d2 to b3. The old JavaScript writes
`{type: 'move', from: 11, to: 5}`. The new engines write `0x06ab`, 11 bits:

| Bits | `11` | `0101` | `01011` |
|---|---|---|---|
| Means | piece 3, knight | to square 5, b3 | from square 11, d2 |

To play it, the engine copies the position and flips two bits: the knights go from `0x0800` to `0x0020`.

## Where the time went

Nanoseconds for one operation, best of seven runs. The last column counts requests for memory.

| Operation | Old JavaScript | New JavaScript | Old Rust | New Rust | Memory requests, old Rust |
|---|---|---|---|---|---|
| List the legal moves | 1,555 | 74 | 935 | 45 | 7 |
| Identify the position | 910 | 33 | 317 | 3.3 | 8 |
| Make one move | 2,323 | 16 | 544 | 12 | 11 |
| See if the king is in check | 5.7 | 7.5 | 15 | 2.2 | 0 |

The new Rust makes no memory requests in any of them. The last row is telling: for that one question the old
JavaScript already kept one number per kind of piece, and there it is as quick as the new one.

## What Rust itself brings

Follow one task, looking 6 actions ahead in all 24 positions, from the old JavaScript to the engine on the site:

| Step | Milliseconds | Times quicker |
|---|---|---|
| Old JavaScript | 5,112 | |
| New JavaScript: looks at 2.8 times fewer positions (better search) | | 2.8 |
| New JavaScript: spends less on each one (layout, simpler judgement) | 99 | 18.6 |
| Same engine in Rust, as WebAssembly | 57 | 1.8 |
| Same engine in Rust, native | 37 | 1.5 |

- **The layout matters most, and Rust is worth more once it is there.** Rewriting the old design in Rust made it 1.2 times
  quicker. Rewriting the new one made it 1.8 times quicker in the browser and 2.6 times natively.
- **Rust helps most with 64-bit numbers.** JavaScript has none that are fast, so naming a position takes ten times as long.
  A simpler name would win back about a tenth of the speed. Listing moves and making one are 1.6 and 1.3 times slower.
- **Rust is quick from the first move.** JavaScript starts slowly and speeds up while it runs. In the first 100 ms of a fresh
  process it managed 970 to 1,270 positions per ms over three runs, half of its usual speed; WebAssembly managed 3,900,
  nine tenths of its own. A first level 5 move took 20 ms against 6.
- **They take the same time to get ready**, about 20 ms, most of it filling the 4 MB of tables.
- **A player would hardly notice.** The JavaScript one also looks 11 actions ahead in 100 ms. Rust pays off at
  the deepest levels, in the millions of positions behind the variant lab, and probably on slow devices, which we did not measure.

## Why

1. **The board is ten small numbers**, not 16 squares and lists of reserve pieces.
2. **A position's name is a number, not a sentence.** The old engine wrote out its 140 letters several times per position.
3. **Moves are copied, not undone.** Copying 40 bytes is cheaper than recording how to reverse a move.
4. **Illegal moves are never made.** The old Rust tries each move on a copy of the board and looks for check.
   The new one works out pins and blocks first, once per position.
5. **Rules are settled before the game.** The old Rust looked up rule names in JSON at every step. The new one
   turns them into switches once.

## Lessons

- **Translating slow code into a faster language keeps it slow.** The old engine copied the JavaScript design, so
  it copied its speed, or nearly. Compiled to WebAssembly it was 1.35 to 1.9 times slower than the JavaScript.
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
- Faster is not more fun, or fairer. In the Fairy match White scored 78% and Black 41%.

## Limits

- **Not measured: phones, and any browser.** All of this ran in Node.js 22, which shares its engine with Chrome. Safari and Firefox
  run both JavaScript and WebAssembly differently.
- The old and new engines search and judge positions differently, so "layout" in the table above also holds a simpler judgement.
  Between the three new ones there is no such difference.
- Another program was using three of the four cores. Runs of the same task still agreed within 5%, once within 11%.
- The Fairy matches used different openings and numbers of games, and an earlier version of the engine's judgement. Compare them loosely.

## Run it again

```sh
node scripts/bench-deep-engine.js                 # builds the Rust, then every table above; a minute and a half
node research/engine-js/example.mjs one.json      # the position above, in JavaScript
node --test research/engine-js/same-engine.js     # the JavaScript and WebAssembly engines are the same
cd research/engine-operations && cargo run --release --locked -- ../../one.json show    # the same position in Rust
node positions.mjs && cargo run --release --locked                                      # memory requests, fixed numbers of positions
```
