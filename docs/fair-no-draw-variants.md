# Fair variants without draws: ideas and tests

2026-12-24. Same 4x4 board, same four pieces. The aim is a second game as even and as decisive as Double time.

## What "fair" can mean here

A game that cannot be drawn is a win for one side under perfect play. So no rule makes such a game fair in theory.
The aim is weaker and measurable: neither colour is favoured at the strength people and bots play, and the split does
not drift as the search gets deeper. Only choosing sides (idea 1) is fair whatever the strength.

Two problems need separate answers:

- **No draws.** Repetition, stalemate and endless games each need a winner. A rule that only renames draws as
  wins is not enough: count how each game ended.
- **Even colours.** Moving first is worth a lot on 16 squares. Something must pay it back.

## Pass mark, set before any test

1. At most 2% draws and unfinished games, over 300 actions a game.
2. White wins 45% to 55% of decided games at every depth from 4 to 6.
3. No steady drift with depth.
4. Most games end in the way the game is about, not by repetition.
5. Median length between 15 and 80 actions.

A first screen of 200 games per ruleset is accurate to about 7 points either way. With dozens of rulesets some will look
even by luck, so every survivor is replayed with new seeds and more games. Only the replay counts.

## Ideas

"Lab" means the switches in `engine-deep` already describe it.

### Fairness

| # | Idea | Rule | Why it may work | Risk | Work |
|---|---|---|---|---|---|
| 1 | Choose sides | One player makes the first actions, the other picks a colour. | The opener is paid to make it even. | One more step before play. | Match page, no engine |
| 2 | Black wins draws | Anything that would be drawn is a win for Black. | Turns draws into Black's compensation. In the stored level 5 games this alone gives 206-194 for *Both deploy two* and 201-199 for *Full setup, checking drops, White first*. | Those bots did not know the rule; White will avoid draws and Black seek them. | Small |
| 3 | Black opens with two | One action each, except Black's first turn has two. | Pays the first move back once. | Even in one 200-game run before, never replayed. | Lab |
| 4 | Balanced turn order | Actions go W, B, B, W, B, W, W, B and repeat (Thue-Morse). | Neither side is ever ahead in tempo for long. | Hard to remember without the turn line. | Medium |
| 5 | Black's extra piece | Black starts with a second knight in reserve. | Material against tempo. | A piece may be worth far more than a move. | Small |
| 6 | Black goes first after setup | All pieces are placed first, then Black acts. | White places with the initiative, Black moves with it. | Black won 74% with checking drops. | Lab |

### No draws

| # | Idea | Rule | Why it may work | Risk | Work |
|---|---|---|---|---|---|
| 7 | Whoever repeats loses | A third repetition loses for the player who makes it. | Already ends Double time's loops. | Can become the main way to win. | Lab |
| 8 | No way out loses | Stalemate is a loss for the player who cannot act. | Trapping a king is what the game is about. | Rare, changes little alone. | Lab |
| 9 | Checkmate by the bell | After 60 actions the side with more pieces wins, Black if equal. | Every game ends. | Rewards hoarding. | Medium |

### New ways to win

| # | Idea | Rule | Why it may work | Risk | Work |
|---|---|---|---|---|---|
| 10 | King's crossing | Your king reaching the enemy home row, safely, wins. Checkmate still wins. | Kings have to come out, and each step is progress. | Three steps may be a plain race White wins. | Small |
| 11 | Three checks | The third check you give wins. | Repeated checks, a cause of draws, become progress. | Favours whoever attacks first. | Small |
| 12 | Hold the centre | A king on a centre square at the start of its next turn wins. | A place to fight over. | An earlier version was won by White at once every time. | Medium |
| 13 | Four in line, no draws | *Four in line* with 7 and 8. | 37% of its games are drawn now. | White may keep its lead. | Lab |

### New ways to act

| # | Idea | Rule | Why it may work | Risk | Work |
|---|---|---|---|---|---|
| 14 | Double turn with other captures | Double time's turn, with Turncoat, shoving, lost or returned pieces. | The turn may be what makes Double time fair, not the captures. | May be too close to Double time. | Lab |
| 15 | Two different pieces | Double time, but one piece may not act twice in a turn. | Less sudden, easier to foresee. | Slower. | Small |
| 16 | Growing turns | One action, then two, then three, up to four. A check ends the turn. | Must end; popular as progressive chess. | Whoever gets the big turn first wins. | Medium |

Tested before and not repeated: forbidding any repeated position (games too long to follow), and Double time with checking
drops (White's share moved from 32% to 58% with depth). See `DEVLOG.md`, 2026-12-23.

## Order of work

1. Screen every Lab combination: five captures, four turn orders, with and without four in line and checking drops,
   always with 7 and 8.
2. Add 2, 10, 11 and 15 to the engine and screen them with the best turn orders.
3. Replay the survivors with new seeds at depths 4, 5 and 6.
4. Whatever passes gets the rules, a page and a person to play it. Bots cannot say whether it is fun.

## Results

2026-12-24, about 97,000 games between equal bots. Raw lines, with how every game ended: `research/fair-variants-v1/`.

**1. The double turn is what makes a game even.** 58 of the rulesets screened were near even with few draws. Replayed
with new seeds at depth 5, all 36 that stayed within 7 points give both players two actions a turn. None of the nine others
did, whatever happened to captured pieces.

**2. No draws is the easy half.** With 7 and 8 and a double turn, unfinished games almost vanish.

**3. Several rulesets meet the mark after random openings.** White's share of decided games:

| Rules, all with double turns | Depth 4 (1,000) | Depth 5 (300) | Depth 6 (400) | Median actions |
|---|---|---|---|---|
| *King's crossing*: captures return, a king on the enemy home row wins | 49.8% | 53.3% | 50.5% | 39 |
| The same, two different pieces a turn | 50.6% | 49.0% | 51.2% | 41 |
| *Four in line*, two different pieces a turn | 50.4% | 52.7% | 48.2% | 39 |
| Double time today | 54.3% | not run | 52.8% | 35 |

**4. None of them meets it when the bots choose their own openings,** and neither does Double time:

| Rules | Depth 4 (600) | Depth 5 (400) | Depth 6 (300-400) |
|---|---|---|---|
| King's crossing | 47.8% | 39.5% | not run |
| King's crossing, two different pieces | 52.3% | 59.5% | not run |
| Four in line, two different pieces | 53.8% | 54.2%, then 58.7% of 1,000 | 52.5% |
| Double time today | 46.2% | 57.7% | 52.0% |

The bots play the same few openings over and over, so one good or bad line moves the total, and the side it favours
changes with depth. Random openings average that away. Real players are somewhere between the two.

**What this means.** The rules are close to even; single openings are not. Changing the rules further will not fix that.
Choosing sides (idea 1) will: whoever opens has to open evenly.

**Not kept.** *Black wins draws* with single actions: most of Black's wins were repetitions, so it renames draws. Shoving
with a crossing king: 55.8% for White at depth 6. Capture bank with four in line: 37% to 77% depending on depth.

**Not tested yet.** Ideas 1, 4, 5, 9, 11, 12 and 16. Whether any of these is fun.

**Next.** Make *King's crossing* playable, since it has the simplest new goal, and let the second player choose sides.
