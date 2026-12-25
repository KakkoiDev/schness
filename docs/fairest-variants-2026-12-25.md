# The two fairest variants, and how we found them

**Update, the same day:** the owner chose Two different pieces as the game everyone plays. The site calls it Standard.

25 December 2026. All games are bot against bot. Nobody has yet tested whether people enjoy them.

| | **Shove and cross** | **Two different pieces** |
|---|---|---|
| Play it | [`mix-2scxb`](https://schness.com/variants.html?variant=mix-2scxb) | [`mix-dkcx`](https://schness.com/variants.html?variant=mix-dkcx) |
| White wins, 400 level 8 games | 51% | 52% |
| White wins when both place their kings well, 200 level 8 games | 52% | 48% |
| Draws | 1 in 400 | 0 in 400 |
| Actions in a typical game | 28 | 26 |
| How games end | 61% king crossing, 39% checkmate | 67% checkmate, 33% king crossing |

Double time, today's main game, takes about 50 actions at level 8 (39 at level 5). The names are only for this report; the site names a
mix by its rules.

## What both share

- The board is 4x4. Each side has a king, rook, bishop and knight. Kings are placed first, each on its own home row;
  the other pieces wait in the reserve.
- **An action is a move or a drop.** You take two each turn. White's very first turn has only one.
- **Giving check ends your turn at once**, even on your first action.
- **A dropped piece may give check, but not checkmate.**
- **You win by checkmate, or by getting your king to the far row.** The king may never step into check, so the way must be safe.
- Repeating a position a third time loses.

## Shove and cross

1. **Black places a king first, then White.** White sees where Black's king is and answers it.
2. **A capture pushes the piece on instead of taking it.** It slides one square further in the direction you came from.
   A knight pushes by its own jump again. Two jumps never fit on four rows, so a knight always shoves a piece off the board.
   - Empty square behind: the piece stays in play there.
   - Edge of the board: it is out of the game for good.
   - Another piece behind: the pushed piece goes back to its owner's reserve.
3. You may use the same piece for both actions.

A capture is not always good: you may push an enemy piece to a better square. Fewer pieces also open the way for a king.

## Two different pieces

1. White places a king first, as in Double time.
2. **The two actions must use two different pieces.** Move the rook and then the knight, or drop the bishop and then
   move the rook, but never the same piece twice in a turn. A piece you just dropped rests too. If no other piece can act, the same one may.
3. **You keep what you capture.** It joins your reserve and you can drop it as your own.

It is Double time with three changes: different pieces, drops that may check, and king crossing.

## Why Black places first in one of them

White has a handicap: one action on the first turn, while Black's first turn has two. Placing a king second is an
advantage, because you see the other king first. Giving that advantage to White pays for the handicap, when it needs paying.

| White wins, kings placed well, level 8 | White places first | Black places first |
|---|---|---|
| Shove and cross | 41% | **52%** |
| Two different pieces | **48%** | 56% |

With two different pieces, one action or two matters less: a turn cannot run one piece across the board. White's handicap
is then small, and placing second would give too much back. That reason is our reading; the numbers are measured.

## How we got here

| Step | What we did | Left |
|---|---|---|
| 1 | Turned the rules into switches: turns, captures, drops, ways to win, the start | 630 combinations |
| 2 | Up to 100 games each at level 6 | 362 roughly even |
| 3 | Merged those that differ only in who places first (kings are random here), and dropped games over 60 actions | 173 |
| 4 | 100 games each at level 8 | 119 close to even |
| 5 | King check at level 6, on those no longer than about Double time and not too slow to play | 66 checked, 21 near even |
| 6 | 400 new games each at level 8 | 16 within 5 points of even |
| 7 | King check at level 8, with either player placing first | **10 fair** |

About 166,000 games in all. "Even" counts a draw as half a win.

**The king check** is what decided it. Steps 2, 4 and 6 start from random king squares, which hides an advantage that
good players would find. So we played all 16 placements, 40 games each, worked out which squares two good players would
choose, and played 200 new games from there.

Before the search, the bot was tuned for every combination of switches. It scored 62% against the old bot on random
combinations. Otherwise a rule could look unfair only because the bot played it badly.

## What we learned

- **Two actions a turn is what makes the game fair.** 328 of 360 two-action combinations stayed close to even at level 6,
  against 34 of 270 with one action.
- **The other rules change speed and style more than balance.**
- **Who places a king first moved the result by up to 24 points.**
- **Looking even at one level proves little.** One favourite at level 6, with 49 to 50% for White, fell to 39% at level 8.

Tried and dropped:

- **Drops that may checkmate, added to Double time.** Fast, but Black won about two games in three with kings placed well.
- **"Pick a side"**: one player places both kings, the other chooses a colour. Fair on paper; in real bot games White won
  37%, 55% and 63% at levels 4, 5 and 6.
- **Two actions on White's first turn.** White then won about 77%.

## How sure are we

- The king check rests on 200 games, so 52% could be anything from about 45% to 59%. The 400-game figures are good to
  about 5 points.
- We picked the best of 32 results, which flatters the winners a little.
- Not checked: games over 40 actions, the slowest combinations, and games where every piece is placed before play.
- The bot is not a person. **Next: ten games between people for each, asking whether they want another.**

## Where things are

- Results: [`research/rule-mixes-v1/`](../research/rule-mixes-v1/README.md)
- Scripts: `scripts/measure-rule-mixes.py`, `scripts/measure-king-starts.js`
- Rules: `src/rules.js`, and the switches in `src/variants.js`
- Decisions along the way: [`DEVLOG.md`](../DEVLOG.md)
