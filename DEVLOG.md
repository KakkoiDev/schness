# Schness development log

This is the chronological record of experiments and product direction. Each meaningful experiment
records the question, alternatives, decision, evidence, and next step. `DECISIONS.md` remains the
authority for current architecture and invariants; this file explains how and why those decisions
were reached.

Future contributors must add an entry in the same commit when they run an experiment, change product
direction, tune an AI, or accept/reject a meaningful alternative.

## 2026-12-25 — Rules taught by playing, one at a time

**Question.** The owner asked for exercises that add rules one by one, with a bot as the opponent. The six lessons were single
moves on a board where Black never answered.

**Decision.** Eight small games, in the order a beginner can use them: kings first, then crossing with kings alone, drops,
captures, the second action, check, checkmate, and a short game a rook ahead.

**Evidence.** Bots played candidate positions. A learner looking two actions ahead, with a random move now and then, had to pass
most of the time. Kings facing off in the middle of the board lost about half their races, so White now starts in a corner
where walking straight wins. With a knight in reserve the bot answered the taught capture with a check that no drop could stop, so
it has none there.

**Rejected.** Level 2: it punished learners who were still finding out what a drop is. Refusing legal actions
that miss the point: the board would then teach rules that do not exist. Ending on the learner's own action, without the bot's reply.

**Next.** Watch someone new. Do they reach the last exercise, and where do they press Skip?

## 2026-12-25 — A new default: two different pieces, and a king that crosses

**Question.** Which of the fair mixes should everyone play? The owner chose `mix-dkcx`: balanced, simpler than Shove and
cross, and fast.

**Evidence.** Level 8: White wins 52% of 400 games and 48% with kings placed well, 26 actions a game against Double time's
50. Level 5 from random openings: White 55.5%, Black 44.25%, 25 actions, so weaker play leans to White a little. In the new library
(levels 3 to 6, 2,520 games) White wins 55%, and 28% of games end with a king crossing.

**What changed with it.** New games and puzzles, because only 1,734 of Double time's 4,684 solutions still mate under the new rules. A sixth rules lesson, for crossing.
Words for the two things a player would otherwise bump into: a piece that has acted, and a drop that would mate.

**Rejected.** Black's king first, which gives White 56% with kings placed well. Calling a crossing a solved puzzle: the task
says mate, so such positions are left out.

**Next.** Watch whether real players feel White's edge at lower levels, and whether crossing ends games too suddenly.

## 2026-12-25 — Shoving could not be seen

**Question.** The owner did not understand shoving and never saw it in an online game. Is it broken?

**Evidence.** The rule worked; the board hid it. The pushed piece jumped with no movement, a piece pushed off the edge
simply vanished, and the line above the board never mentioned either. In 40 level 5 bot games of `mix-2scxb`, about one
capture every five actions: 51% went off the board, 31% slid one square, 19% went home. So half looked like an
ordinary capture.

**Decision.** The piece is seen being pushed, and fades past the edge. The turn line says where it went. The Variants page
shows the outcomes as pictures while shoving is on. The owner then asked how a knight shoves. It repeats its jump, and two
jumps never fit on four rows, so a knight always destroys what it takes. The texts now say that instead of "one more jump". Rejected: a longer rules text, which the owner had already read.

**Next.** Ask whether shoving is now clear in play. If not, try a mark on the board for where a piece would go.

## 2026-12-25 — The fairest of 630 combinations

**Question.** The owner asked for every combination of the rules, 100 games each, and level 8 for the fair ones. Which
stay even for strong players?

**Method.** Level 6 for all 630, up to 100 games. Level 8, 100 games, for the 173 with White at 35 to 65%, at most 35%
drawn and at most 60 actions. Those games start from random kings, so a second check lets both sides choose: all 16 king
placements, 40 games each, then the placement two good players reach, 200 new games. Level 6 for the 66 that were still
at 42 to 58% and no longer than Double time; level 8 for 16, after 400 new level 8 games each.

**Evidence.** One action a turn is hardly ever even: 34 of 270 passed level 6, against 328 of 360 with two. The other
switches change length and style more than balance. Level 8 on 100 games left 119. The king check is what sorts them:
of 32 (16 mixes, either side placing first), 10 stay at 45 to 55%. Placing first is a handicap: at level 6, White scored
37% placing first and 44% placing second over 29 mixes with two actions, 46% and 57% over 29 with two different pieces.
The best three, all with drops that may check and king crossing, and Black's king first:

| Mix | 400 games | Kings placed well | Actions |
|---|---|---|---|
| `mix-2scxlb` two actions, shove, four in line | 51.5% | 50% | 25 |
| `mix-dgcxb` two different pieces, captures leave | 51.9% | 50% | 24 |
| `mix-2scxb` two actions, shove | 51.1% | 52% | 28 |

`mix-dkcx` is the nearest to Double time (39 actions): different pieces, drops may check, king crossing, White's king
first. 52.3%, 48%, 26 actions.

**Limits.** 200 games leave about 7 points either way, and picking the best of 32 flatters them. Level 6 was a poor guide
to level 8: `mix-2sm` went from 49-50% to 39%. Not covered: mixes over 40 actions, the slowest to play, and "every
piece placed first", whose placement nobody has checked. Bots cannot say whether a mix is fun.

**Alternatives.** Level 8 for all 630 would have taken about 12 hours. Calling the 119 fair on random kings alone was
rejected: Double time with checking drops looked even that way and gave Black two games in three.

**Decision.** The page lists the ten, and a mix is only called fair when both checks agree at level 8. The default does
not change.

The two best are explained in `docs/fairest-variants-2026-12-25.md`.

**Next.** People playing `mix-dkcx` and `mix-2scxb`, ten games each, asked whether they want another.

## 2026-12-25 — Invitations that never connected

**Question.** The owner reported that playing a friend was broken. Why, and is the Cloudflare relay needed?

**Evidence.** Two separate Chromium processes, one invitation, a local nostr relay we can break, 40 seconds to connect:

| Case | p2p-core 0.1.0 | 0.2.0 | 0.2.0 with the Worker |
|---|---|---|---|
| Nothing wrong | 0.4 s | 0.4 s | 0.2 s |
| Signalling drops while the host waits | never | 0.3 s | not run |
| Signalling fails first, then returns | never | 0.3 s | not run |
| Direct links blocked | never | never | 0.2 s |
| Direct links blocked, no signalling at all | not run | not run | 0.2 s |

With the Worker (its real code, run locally by wrangler) kings, a drop and a reload in the middle all arrived. A Worker that refuses
the site changes nothing, and an old page still pairs with a new one.

**Limits.** Which of these the owner hit is not known. No public relay, no deployed Worker, no phone: the sandbox
reaches none of them.

**Decision.** Upgrade, and use the Worker as a second route. **Next.** Once the Worker lists schness.com, one match
between a phone on mobile data and a laptop on Wi-Fi.

## 2026-12-25 — One bot for every combination of rules

**Question.** The deep engine judged positions with weights tuned for the capture bank. Can it be good at any variant,
including ones put together from switches a minute ago?

**Alternatives.** Weights for each ruleset, rejected: 630 mixes would need 630 fits, and a new one would start with nothing.
One set for all, rejected: a reserve piece is worth more where drops may mate, and a line of three is worth something only
where four win. Chosen: a sum of one row for all rulesets and one for each switch, fitted together.

**Method.** The engine plays itself with one action in 33 random. Every quiet position gets the game's result, and a
logistic fit finds the weights that predict it, with a pull towards the present ones. New things it can see: lines one and
two short, squares a drop could check from, a second action in hand, and how far the king has walked where crossing wins.
252 rulesets, 200 of them random mixes, 500 games each.

**Evidence.** On held-out games the error fell for 206 of 252 rulesets. In matches at equal work against the old weights:
64.4% over the 52 named rulesets (6,240 games, 2,000 positions an action; first fit) and 61.7% over 90 random mixes
(5,400 games; final fit). The final fit against the first: 49.5% on named rulesets, 56.0% on mixes. A second round on the
named rulesets alone gave 51.0%, so there was no more to win from repeating it.
Weak spots: checks only as an answer to check, one checking drop each, four in line, a few points below the first fit.

**Decision.** Ship the final fit. `mix-` rulesets, playable and with their own links, in the lab. "Pick a side" is dropped as
a candidate: its owner did not like it either, and play had already shown it unfair.

**Next.** Every mix at level 6, the even ones at level 8, then the finalists with well-placed kings.

## 2026-12-25 — What does Rust itself bring?

**Question.** The report credits the new engine's speed to its data layout, not to Rust. Nobody had tested that: layout, search
and language all changed at once.

**Alternatives.** Timing single operations only, which leaves out the search. A port with a cheaper position name, about a tenth
faster in JavaScript, rejected because the two engines would then search different trees.

**Evidence.** `research/engine-js/` is the new engine in JavaScript, with identical scores and node counts on every ruleset. Six
actions ahead in 24 positions (`scripts/bench-deep-engine.js`): old JavaScript 5,112 ms, old Rust 4,403, new JavaScript 99,
WebAssembly 57, native 37. In the first 100 ms of a fresh process JavaScript runs at half speed, WebAssembly at nine tenths.

**Decision.** Keep WebAssembly on the site. The claim holds, but "not because of Rust" was too strong: Rust is worth 1.2 times
on the old layout and 1.8 on the new one. The port stays a reference, outside the site and `npm test`.

**Next.** The same comparison on a phone, and in Safari.

## 2026-12-25 — Every tried rule in the lab, and does picking a side work when it is played?

**Question.** The balance numbers for "pick a side" assumed that both players choose well. Do they hold when the bots
really place the kings and pick?

**Method.** The Double time rules tried so far became real rulesets (`DOUBLE_VARIANTS`). Bots at levels 4, 5 and 6 place
both kings, pick a side and play, with one action in ten random (`measure-variant-results.js --opening 0 --noise 0.1`).

| White's share (White places, Black picks) | Level 4 | Level 5 | Level 6 | Actions |
|---|---|---|---|---|
| Checks, no mate, pick a side | 37 | 55 | 63 | 24 to 31 |
| Checks and mate, pick a side | 28 | 40 | 37 | 10 to 22 |
| Quiet drops, pick a side | 57 | 51 | 58 | 34 to 37 |

600 games each at levels 4 and 5, 200 at level 6.

**Finding.** Not fair in play yet. The rule offers a fair choice only to someone who can tell which side is better, and these
bots see a few actions ahead. This weakens "best candidate" in the entry below: it is fair on paper.

**Also tried at level 5.** No drop mate plus one checking drop each: 44, 61, 55. No drop mate plus checks after two drops each:
43, 62, 59 (White first, Black first, chooser). Neither beats no drop mate alone (49, 52, 51), at the same 26 to 27 actions.

**Alternatives.** Choosing who starts, with the kings left where they are, needs no swap. Rejected: on the saved tables the
placer keeps up to 77% with free checking drops, because the starter's king and the other king are not worth the same.

**Decision.** Show all twelve in the lab, playable, and the 79 October rules as results only. The game is unchanged.

**Next.** People play "no drop mate, pick a side"; bots that pick from measured tables, not from a shallow search.

## 2026-12-25 — Why is the new Rust engine so much faster than the old one?

**Question.** Both are Rust. One does 128 positions per ms, the other 4,100.

**Evidence.** `research/engine-operations` times one step at a time: listing moves 28 times faster, naming a position 85,
making a move 43, and no memory requests. Held to the old engine's 12,800 positions, the new one also reaches
depth 6, so the extra depth is speed, not better pruning.

**Decision.** Report in `docs/engine-old-vs-new-2026-12-25.md`. `engine-rust/` stays as the conformance reference.

**Next.** Measure on a phone; tune the evaluation for Double time.

## 2026-12-24 — Can the faster game be made fair?

**Question.** Drops that check make a fast game, but Black wins about two in three once kings are placed well. What do
other games do, and does any of it work here?

**Research.** Read through search summaries only; the papers did not open from the sandbox. The swap rule (one side
sets up, the other picks a colour), Go's komi, one move on the first turn (Balanced Marseillais, Connect6), balanced
turn orders (Brams and Ismail, unproven) and bidding time. Double time already has the one-action first turn.

**Method.** `scripts/measure-balance.js`: 16 king placements, mirrored starts pooled, one action in ten random. Squares
are chosen on half the games and scored on the other half, so luck is not counted as skill.

| Rule | Level 5 | Level 6 | Level 7 | Actions |
|---|---|---|---|---|
| Drops may check | 32, 48, 47 | 48, 54, 48 | 45, 75, 61 | 17 to 19 |
| May check, never mate | 49, 52, 51 | 40, 48, 50 | 40, 42, 47 | 26 to 27 |
| May check after two drops each | 44, 53, 49 | 39, 67, 53 | 45, 65, 50 | 19 to 23 |

White's share when White places first, when Black does, and the chooser's share when one side places both kings and the
other picks a colour. 320, 160 and 100 games a start. The current rule at level 5: 50, 52, 50, in 31 actions.

**Rejected at level 5.** One action on Black's first turn too (65, 79, 64), no checking drop on a player's first turn (30, 28,
53), one checking drop each (40, 50, 51). Checks after the enemy's first drop swung from 36 to 62 between levels 5 and 6.

**Decision.** No change to the game. The best candidate is a drop that may check but never mate, with one player
placing both kings and the other choosing a side: 51, 50 and 47. It is only somewhat faster than now: 26 actions, not
31. Free checking drops keep the speed (17 to 19), but no way of placing kings held near even at every level.

**Limits.** Figures move by several points between levels, and best-square figures rest on few games. These are bots.

**Next.** Build that candidate in the lab and have people play it.

## 2026-12-24 — Online play and dialogs, in the app's own shapes

**Question.** The owner wants the dialogs and the online game to match the rest of the app. The match already used the
game table. What stood out were the setup dialog, the waiting and expired pages, and three different dialog frames.

**Decision.** The invitation lies on the board, where the match will start. One frame for small dialogs. The time choice
uses the puzzles' chips.

**Rejected.** Keeping the waiting page and only restyling its card: the page would still be replaced by another layout
when the friend arrives. Making every small dialog a bottom sheet on phones: it was tried and read as misplaced.

**Next.** Watch two people on real phones go from invitation to first move.

## 2026-12-24 — One game for players, a lab for us

**Question.** The owner wants a mainstream experience: hide every variant, keep them for testing.

**Decision.** No page names, offers or links to a variant. The lab stays at `variants.html`, and a link that names a
variant brings its page's variant controls back. "Double time" is now an internal name.

**Rejected.** Deleting them: shared links would break and experiments would lose their boards. A saved "tester"
switch: it hides which rules a page is playing, where a link shows it.

**Next.** Whatever wins in the lab replaces the one game. It does not become a second one.

## 2026-12-24 — Is the faster Double time fair?

**Question.** The owner likes the short game that checking drops give. Random openings called it even. Is it even
when players choose where their kings go?

**Method.** `scripts/measure-king-starts.js`: all 16 king placements, 60 games each, one action in ten random. White
then takes the square whose worst answer costs least, and Black takes that answer.

| Level | Now: all starts | Now: best choices | Drops may check: all starts | Best choices |
|---|---|---|---|---|
| 5 | 48.3% | 46.7% | 40.3% | 33.3% |
| 6 | 48.7% | 47.5% | 46.8% | 35.8% |
| 7 | 46.9% | 43.3% | 43.8% | 32.5% |

White's share. Counts in `research/double-time-drop-checks/king-starts-levels-5-7.json`.

**Finding.** No: Black, who places second and is first to have two actions, wins about two games in three. Single
placements run from 17% to 83%, against 30% to 63% now. This corrects the entry below, which called the rule fair.

**Rejected.** Two actions on White's first turn: 76% and 78% over all starts at levels 4 and 5, so White wins instead.

**Limits.** One cell is 60 games, and mirrored placements, which should agree, differ by up to 41 points: games from
one start resemble each other. Trust the gap between the rules, not a cell.

**Next.** One player places both kings and the other picks a side. The spread between placements is what makes that
work: whoever places wants an even start. Not built or measured.

## 2026-12-24 — The first board, instantly

**Question.** The owner still found the wait for the board far too long. What is left?

**Evidence.** Chromium, compressed responses, CPU four times slower. Time until the board and all pieces show:

| Link | Live site (v153) | Board in the page (v156) | And its styles (v157) |
|---|---|---|---|
| 1.6 Mbps, 300 ms | 4.1 s | 1.5 s | 0.5 s |
| 9 Mbps, 70 ms | 1.1 s | 0.4 s | 0.3 s |

The page's first byte takes 0.3 s and 0.07 s of that. Playable: 3.5, 3.4 and 3.1 to 3.3 s on the slow link.

**Decision.** The page carries what the board needs, taken from the style sheets by a script and checked by a test.

**Next.** Playing sooner means fewer or smaller scripts. Home loads 36.

## 2026-12-24 — What if a drop could give check in Double time?

**Question.** Check ends the turn anyway. What happens if the check may come from a dropped piece? The same idea
was rejected on 2026-12-23 because White's share moved between 32% and 58% with search depth.

**Method.** `scripts/measure-drop-checks.js`: one level against itself, four random opening actions, both rules on the
same seeds. 1,000 games each at levels 3 to 6 and 600 at level 7. Counts in `research/double-time-drop-checks/`.

| Level | White wins, now | White wins, drops may check | Median actions, now | Drops may check | Mates by a drop |
|---|---|---|---|---|---|
| 3 | 46.0% | 52.3% | 37 | 21 | 59% |
| 4 | 47.1% | 52.9% | 37 | 20 | 62% |
| 5 | 49.4% | 51.9% | 37 | 20 | 66% |
| 6 | 47.4% | 52.2% | 44 | 21 | 65% |
| 7 | 47.2% | 49.7% | 43 | 21 | 61% |

Draws: 2 of 4,600 now, none of 4,600 with checking drops. A tenth of those games end within 10 actions, both kings
included; now it is 20 to 25. About half of all drops give check. Checks per game stay between 5 and 10.

When the bots choose their own openings (`lab`, 5% random actions, 300 games a depth, seed 11), White's share is:

| Rule | Depth 3 | 4 | 5 | 6 | Median actions |
|---|---|---|---|---|---|
| Now (`1 8 2`) | 55.5% | 45.7% | 58.9% | 47.0% | 37 to 42 |
| Drops may check (`1 9 2`) | 50.5% | 30.3% | 39.5% | 51.3% | 17 to 23 |
| May check, not mate (`1 9 2:16384`) | 60.4% | 43.3% | 46.2% | 51.7% | 23 to 34 |

**Finding.** From random positions the rule is as even as the present one (but see the entry above). From the bots' own openings it is not
steady, which is the swing seen before: the game is so short that one opening decides it. It halves the game,
and most games end with a piece from the reserve, which its victim cannot see coming on the board.

**Alternatives.** Allowing the check but not the mate gives lengths between the two and a steadier balance.

**Decision.** Double time keeps quiet drops. Neither variant is on the site; that is the owner's choice.

**Limits.** Bots only. Nobody has judged which is more fun, and a short sharp game may be.

**Next.** If people should try it, add it as its own card beside Double time, not in place of it.

## 2026-12-24 — A first visit with an empty board

**Question.** The owner's first load showed an empty board. Is it the scripts, or the Rust engine?

**Evidence.** Chromium at 1.6 Mbps, 300 ms per round trip and a CPU four times slower: the page showed at
1.6 s, the squares at 4.8 s, the pieces at 5.5 s. The bot then answered in 0.8 s, which is its own pause. So
it is the scripts: each was found only after reading the one that imports it.

**Alternatives.** (1) A bundler: fewest requests, but a build step. (2) A spinner: honest, still empty.
(3) The board as markup, with every script listed in the page. Chose 3, and the engine now loads at once
and says so until it is there.

**Result.** Same link: squares at 1.6 s, pieces at 1.7 s, playable at 4.5 s (from 5.5).

**Next.** Measure on the live site, which serves over HTTP/2; this server does not.

## 2026-12-24 — A result cut in half on a phone

**Question.** The owner lost on home and the black box showed half of "You lose by checkmate". Why, when
every size was measured?

**Evidence.** The sizes measured were whole screens. With the browser's bars, a 412px phone has about 660px
of height; the board narrows to fit, the box narrowed with it, and three lines or more did not fit 56px.
The tests also measured the box, never the words in it.

**Alternatives.** (1) A taller line: takes the height from the board. (2) Smaller words: still wraps.
(3) Below 900px, a filled box as wide as the window. Chose 3. A short desktop window has a rail in the way,
so there the words are smaller and the detail is one line.

**Later the same day.** The arena's Edit button was cut the same way. A sweep of every page at four short
sizes, in both languages, found the editor's names, the variant lists and the library's filters too.
One width, `--wide`, now serves everything beside the board that holds words or buttons.

**Next.** Measure new layouts at a phone's height with the browser's bars showing.

## 2026-12-24 — Variants and the library join the frame

**Question.** The designer's second handoff leaves two pages behind the rest: their logo sat at x=240 and x=160 instead of 144, they used 11 to 64px text, and a phone showed five filters before a game.

**Decision.** Both use the shared header, the 72rem frame and the six text sizes. A variant card is a picture, one line, a verdict in words and two buttons; the rules and the percentages are folded. The library shows two menus, Winner and Order, and folds the other four.

**Kept against the handoff.** The percentages stay, one press away, because the owner asked for win and draw rates. The 36 smaller rulesets have no one-line pitch, so their rules text stays in view. The four extra filters are folded, not removed.

**The words are a rule, not a judgement.** Half the games drawn is "Mostly draws"; sides within ten points are "Even sides"; otherwise the better side is named. Ten points is a choice: with 400 games the sampling error on the difference can reach that size.

**Next.** The online page and dialogs come from the designer's patch, which is not in the repository yet.

## 2026-12-24 — Your games

**Question.** The owner wants games saved while they are played, with a person or a bot, and a way to upload them.

**Alternatives.** (1) An account and a server: works across devices, but the site has neither. (2) Reading the move list on upload:
rejected, `Rd2` is ambiguous once a player holds two rooks. (3) A separate file format beside the readable one: rejected, two
buttons for one thing. Chose the browser's own storage, and one file that holds both.

**Evidence.** A game of every ruleset survives a download and an upload (`test/saved-games.test.js`). Not tried: clearing by the
browser itself. Safari may delete storage of a site not visited for seven days, so Download is the only real backup.

**Next.** See whether people go back to their games.

## 2026-12-24 — More puzzles, and a proof fast enough to find them

**Question.** Puzzles repeat and get remembered. Turn them, slide them, or make more?

**Alternatives.** (1) Quarter turns, mirroring and colours: sixteen views, same solution, done in the browser at
random. (2) Sliding the pattern, b1 to c2: the edges move, so the solution may change or vanish; a random slide would
show unsolvable puzzles. (3) More games. Chose all three, with each slide proved and stored as its own puzzle.

**Evidence.** The library went from 638 games to 2,537 and the puzzles from 754 to 4,684, 393 of them in 6
actions. The JavaScript proof took up to a minute for one mate in 6. `engine-deep/src/bin/mates.rs` gave the same depth and
first actions on the first 754 puzzles in 1.2 seconds, and proved 206 late positions to depth 6 in 86 seconds on a busy
laptop. Classic was not extended.

**Next.** See whether long puzzles are fun or only hard; nobody has solved one.

## 2026-12-24 — What makes a game fair here?

**Question.** Is there another game as even and as decisive as Double time?

**Alternatives.** Sixteen ideas in `docs/fair-no-draw-variants.md`, with the pass mark set before testing. Tested: five kinds of
capture, four turn orders, four in line, checking drops, Black wins draws, a king that crosses the board, and two
different pieces a turn.

**Evidence.** About 97,000 games. All 36 rulesets that stayed near even on replay use the double turn; none with single actions did.
King's crossing gave White 49.8%, 53.3% and 50.5% at depths 4, 5 and 6 after random openings, but 39.5% at depth 5
when the bots chose their openings. Double time moves too: 46.2% to 57.7%.

**Decision.** Nothing is added to the site yet. The engine gained the three rules as switches.

**Next.** King's crossing on the site, and choosing sides after the opening.

## 2026-12-24 — An empty board after a deploy

**Question.** The owner opened schness.com after v152 and home had no squares. A new visitor saw nothing wrong.

**Evidence.** Reproduced by deploying v152 over v148 in one browser: no squares on the first, second and third
visit. The page came from the network and the scripts from the old cache; the new cache was then filled from the
browser's ten-minute copies. Every earlier check used a new browser, so none could see it.

**Alternatives.** (1) Network-first for everything: always current, but a request per module on every visit.
(2) Versioned file names: needs a build step. (3) One cache per release, pages included. Chose 3.

**Next.** Check each release over the previous one, not only in a new browser.

## 2026-12-24 — Five steps instead of four rules

**Question.** Should the rules stay a text with a board beside it, or become something you do?

**Alternatives.** (1) Keep four rules with "Try it" buttons: the words come first and the board is
optional. (2) A full practice game against the bot: home is already that. (3) Five positions, one
action each, taught in Double time. Chose 3, from the designer's handoff; the full list stays one click
away under "Every rule".

**Evidence.** Every step fits four window sizes without scrolling. Nobody new to the game has tried it.

**Next.** Watch a newcomer do the five steps, then ask how many actions a turn has.

## 2026-12-24 — The arena is a table too

**Question.** Should the arena keep its own layout and a dialog for editing positions?

**Alternatives.** (1) Restyle the dialog: the player still edits one board and then plays on another.
(2) Edit on the table, with the reserves as palettes. Chose 2, from the designer's handoff.

**Evidence.** Board and both reserves are whole at 1280×720, 390×844, 360×640 and 844×390, playing and
editing. No player has tried the editor yet.

**Next.** Watch someone set up a position without being told how.

## 2026-12-24 — The bot takes a breath

**Question.** The owner could not follow what the bot did. How long should it wait, and who decides?

**Evidence.** At level 3 a bot action reached the board 28 to 177ms after the one before it, so a Double
time turn looked like one jump, and a captured piece was still in the air when the next action started.

**Alternatives.** (1) A longer slide only: two actions still overlap. (2) A fixed wait after every
answer: Deep, which already thinks for a second, would feel slower for nothing. (3) A minimum time from
the question to the action. Chose 3, at 0.8 seconds: the flight of a captured piece takes 0.79.

**Decision.** On by default, with a switch beside the bot level. Watching two bots loses its old wait of
0.7 seconds, which only ran after the search; off now means as fast as the bots answer.

**Next.** Ask players whether 0.8 seconds feels slow by the tenth game.

## 2026-12-24 — Home joins the table, and games are shown before they are described

**Question.** The design has more pages left than one reviewable change can hold. Which come first?

**Alternatives.** (1) The arena and its editor: the largest change, for people who already know the game.
(2) All pages in one change. (3) What a newcomer meets first: home, the variants, the library and sound.
Chose 3.

**Decision.** Home drops its headings and cards for the table, three pictures and two choices. Double
time leads the Variants page. Win rates stay on every card: the design puts words such as "Favours White"
there, and the measured numbers say more. The library keeps its filters, which the design cuts to two.

**Evidence.** `e2e/pages-on-the-table.spec.js` checks that home fits the window, that a failed bot can be
retried, the picks and the sound switch. `test/pictures.test.js` plays every example by its own rules.

**Next.** The arena, replay and the rules lessons. Nobody new has been watched on the new home page.

## 2026-12-24 — A capture that can be seen, one bot level, a new mark

**Question.** A captured piece was said to fly to whoever keeps it, and the owner did not see it. Why?

**Evidence.** Measured frame by frame: the flight ran for 0.3 seconds and was 70% transparent before it
was halfway. The arena, the home board and the puzzles had no motion at all.

**Alternatives.** (1) Only slow the match page's flight: the other three boards stay still. (2) Name the
capture in words only: the turn line already does, and it was not enough. (3) One motion module for every
board, with a solid piece, 0.7 seconds, landing in its own slot. Chose 3.

**Decision.** `motion.js` serves every playable board. Every bot starts at level 3 and every page shares
the last level chosen; the match page used to open at Deep, the hardest. Classic is a game among the
others. The mark is "Two hooks", chosen from the designer's eight.

**Next.** Whether 0.7 seconds is too slow for a fast online game. No person has been watched playing with it.

## 2026-12-24 — The match page becomes one table

**Question.** The audit found the player's own reserve below the window in an online match, on a laptop
and on a phone, and a draw offer that a phone never showed. Patch those, or take the new design whole?

**Alternatives.** (1) Shrink the old board and add a badge to the closed chat: small, but the result
card still covers the mated king and four cards still compete to say what is happening. (2) Build all
thirteen steps of the design at once: one very large change to review. (3) Build the design's match page
and its puzzle page, and leave the other boards alone. Chose 3; the design's own order puts them first.
The design drops Classic and the source games from the puzzle page. Both stay, under More options:
removing a feature was not asked for.

**Evidence.** `e2e/game-table.spec.js` measures the table at eight window sizes, bot and online with
clocks: nothing is cut off or scrolls. Board width at 1280x720 is 450px; at 390x844 it is 358px. Two tabs
of one browser play, offer, undo, disconnect, claim and rejoin. Not tried: a real phone, a live relay, or
a person who has not seen the old page.

**Decision.** Everything speaks in the turn line. Reserve pieces, marks for the two actions and the
answer buttons are inside the table, so the board never moves and is never covered.

**Next measurement.** Watch one newcomer play Double time on a phone: do they notice the marks, and do
they find Resign behind More? Then the home board and the replay move onto the same table.

## 2026-10-03 — Online play moves onto p2p-core

**Question.** Schness, kakkoi-online and asakura each vendored trystero 0.21.5 and each grew its own
relay list, relay-health check and hello-retry. Can the shared part live in one library without
changing what goes on the wire?

**Alternatives.** (1) Keep `net.js` as it was and only swap the import — gains nothing but a shared
relay list. (2) Rewrite matchmaking against a new p2p-core protocol — cleaner, but strands every
cached build until it updates, and the service worker keeps those around. (3) Move the pairing
handshake into p2p-core *verbatim* as `matchmake`, keep the colours, waiting copy and channels
here. Chose 3.

**Evidence.** `npm test` green (229). Playwright desktop: 50 passed; `online-connect` fails as it
did before, on the sandbox proxy refusing every public relay. New `online-tabs` passes: two tabs
pair, get opposite colours and exchange a move with no relay. Served by `p2p-core serve`, two
isolated browsers pair through the server with no relay. With every relay socket redirected to one
local nostr relay, old↔old, new↔new, old↔new and new↔old all pair and exchange a move.

**Decision.** `net.js` keeps its interface; `main.js` is untouched. The relay list is p2p-core's
shared one: ours, minus `relay.nostromo.social`, which refuses our notes and so never carried a
rendezvous. The waiting card still counts relays only, so in a classroom on
`p2p-core serve` with no internet it says no relay is answering while the server pairs players
anyway — wrong in tone, not in function.

**Next measurement.** Two real devices on live relays, old build against new, before the cache
version that ships this has rolled out. Then the waiting copy for the local-server case.

## 2026-09-12 — Check needs both words and a board marker

**Problem.** The live match already identified check, but the turn headline still read “Your turn”
and the checked square used a subdued wash. It was easy to overlook, especially on a phone.

**Decision.** Name CHECK explicitly in the turn headline, tint the turn card, and outline and label
the checked king square. The message also explains that moving, capturing, or a legal reserve drop
can resolve check. The warning is rendered only for a live, unfinished checked turn; the board
marker remains visible when reviewing the checked position. Sound stays opt-in.

**Evidence.** Unit coverage locks the headline, card state, accessibility label, and Japanese copy;
desktop/mobile browser checks exercise the board marker. No chess-rule or legal-action logic changed.

**Palette follow-up.** The vivid red overlay and outline stood apart from the warm green-gray
board. The checked square now takes on one solid muted terracotta color per theme, with a quiet
brick edge and label. The CHECK headline remains the primary warning; the square no longer looks
like an unrelated neon alert or obscures a white or black king.

**Specificity correction.** The checkerboard rule for dark squares had a stronger selector than
the check-color rule, so the status could announce check while the king's dark square stayed green.
The live board now applies check color with board-specific precedence. Browser coverage asserts the
actual rendered background on both square colors in both themes.

**Shared-board correction.** Further testing exposed a second gap: only the live match supplied a
checked-square set to the shared renderer. Arena, puzzles, and library replay silently used the
default empty set, so their king square stayed ordinary even for a real checked position. Check
markers now derive from each displayed position by default, and the same palette applies on every
board. A browser test opens a genuine checked position in Arena and checks its DOM and rendered color.

**Terminal state.** A checkmated king previously retained the CHECK badge from the last move,
even while the match result said Checkmate. The shared renderer now uses the engine result to show
CHECKMATE on the king square, with accessible copy and a deeper terracotta shade. A legal defensive
drop keeps the badge at CHECK, verified against the exact rules; an archived mating position is
replayed to the end in desktop/mobile browser tests.

## 2026-09-11 — One bilingual interface and one product mark

**Language.** English and Japanese now share one browser-native interface rather than separate page
copies that would drift apart. Japanese is selected from the device language on a first visit; an
explicit EN/日本語 control persists the player’s choice. Static copy, live game status, accessibility
labels, chat, tutorials, puzzles, the arena, and the game library all pass through the same translator.

**Layout.** Japanese uses native system Gothic fonts, tighter heading tracking, strict Japanese line
breaking, and guarded button wrapping. The language control is deliberately compact so adding it does
not create a second mobile-header row.

**Mobile correction.** The playable-rule action originally fell into the 20-pixel number column of
the mobile rule grid. Japanese permits a break between characters, so 「試してみる」 became a vertical
stack. The action now explicitly occupies the content column and stays on one horizontal line; the
language control also has a quiet pill border so EN / 日本語 reads as a switch rather than body text.

**Identity.** The earlier landing page omitted the monogram while inner pages sometimes hid it on
phones, and the installed-app icon used unrelated knight artwork. Schness now uses one unrotated dark
rounded-square S with a small coral point everywhere: header, favicon, iOS icon, and PWA icons. The
maskable icon keeps the same mark inside Android’s safe area.

## 2026-09-11 — Research archives, first-run teaching, and focused puzzle practice

**Research durability.** Actions artifacts are useful while investigating a run but are retained for
a limited period; Schness's workflows currently request 30 days. Tournament and puzzle pipelines now
also package their result as versioned GitHub Release assets. Releases become the durable system of
record, while run artifacts remain the convenient short-lived copy. A small manual archive workflow
backfills still-available historical tournament runs without rerunning the experiment.

**Onboarding.** A first-time lobby visitor now enters the interactive king-placement lesson
automatically. Invite links already land directly on `game.html`, so an invited player is never
blocked by onboarding. Opening the lesson marks it seen locally, and Settings provides an explicit
way to replay it. The tutorial continues to use legal engine positions and a real worker reply rather
than a scripted animation that could disagree with the rules.

**Puzzle practice.** Mate depths are independent filters rather than one exclusive choice, so a
player can mix (for example) mate in one and two. An optional hidden-depth prompt trains position
reading instead of target-depth guessing. Auto-next advances only after a genuinely solved puzzle,
not after revealing the answer. On narrow screens, the controls and feedback remain anchored near
the viewport edge. Drag sources stay fully opaque: the previous opacity rule could be triggered by a
scroll gesture crossing the drag threshold, making pieces appear gray even when no move occurred.

## 2026-09-11 — Every board should teach the same interaction language

**Problem.** Live matches supported touch/mouse dragging and fixed three-slot reserves, but puzzles
only accepted taps and recorded games reduced reserves to letters in a sentence. The landing-page
rules were accurate but passive. A player had to relearn the interface in every context.

**Decision.** Use the same piece assets, fixed reserve slots, selection marks, legal targets, and
pointer-following drag ghost wherever a position is playable. Read-only archive positions show the
same two reserve trays and can branch into Bot Arena with **Play from here**. Puzzle feedback uses an
explicit neutral/green/red state rather than relying on a sentence changing in place.

**Tutorial.** The three landing-page rule cards now open legal engine positions. The player can tap
or drag a real action and a depth-two worker replies. This keeps the tutorial instant and truthful;
it is a small playable game, not a video that can drift away from the rules.

## 2026-09-11 — Exact puzzle extraction belongs in Actions

**Question.** Can Sharp identify mate-in-one through mate-in-four positions by walking all recorded
games backward without turning a phone into a compute worker?

**Decision.** Use a dedicated exact mate solver rather than the heuristic evaluation used to choose
ordinary Sharp moves. “Mate in N” counts N moves by the attacking side and must survive every legal
defense, so mate in four searches up to seven plies. Sixty-four Actions shards scan distinct
board/reserve/side-to-move states; the browser will consume only the verified compact result.

**Repetition.** Each puzzle starts with a fresh repetition history. This matches chess-composition
practice and avoids making the answer depend on invisible moves before the displayed position.

**Provenance.** Duplicate positions become one puzzle but retain every source game and ply. Multiple
winning first moves are preserved, each with a mechanically verified representative continuation.

**Result.** The first complete 64-shard run checked 52,371 unique playable positions reconstructed
from the 1,099-game library and found 1,526 unique forced mates: 537 in one, 510 in two, 323 in three,
and 156 in four. Independent integration validation resolved all 1,780 source references back to the
exact archived position and replayed all 1,735 stored solution lines to checkmate.

**Product decision.** Ship the verified corpus as static PWA data with difficulty filters and a mixed
random mode. Do not ask clients to rediscover mates or trust the heuristic Sharp evaluator as proof.

## 2026-09-11 — One bot arena instead of separate modes

**Question.** How can challenging a bot, watching two bots, taking over mid-game, and starting from
a chosen position feel like one feature rather than four unrelated screens?

**Decision.** Model White and Black as two independently configurable seats. Each seat can be You,
Learning, Steady, or Sharp. Changing the side-to-move seat cancels its pending worker request, so a
human can take over without restarting. Reviewing and branching operate on the same timeline.

**Position editing.** The editor owns exactly one king, rook, bishop, and knight per color. Pieces
absent from the board are automatically placed in their original owner's reserve. It rejects missing
or duplicate kings, duplicate pieces, and a position where the player who just moved is left in
check. A custom position begins a fresh repetition history.

**Why not three modes.** Separate human–bot, bot–bot, and position-play controllers would inevitably
diverge on rules, history, controls, and bugs. One seat-based controller makes taking over a simple
configuration change and keeps every move behind the same legal-action boundary.

## 2026-09-11 — Unique, replayable tournament library

**Question.** How can the two 1,040-game experiments become a study corpus without presenting the
same played game multiple times or losing which engine produced it?

**Decision.** Define game identity as the complete ordered action sequence, including both initial
king placements. Engine identity is deliberately excluded from the uniqueness key: the same played
line is one game even if Sharp v1 and Sharp v2 both produced it. Every original occurrence remains
attached as provenance with run number, game index, and both exact AI versions.

**Result.** The 2,080 records collapse to 1,099 unique games; 981 repeated records are removed. A
static 1.1 MB compact dataset ships with GitHub Pages and can be filtered by either AI, result, and
Sharp version. Every line can be replayed one ply at a time or automatically at one ply per second.

**Why static.** The corpus changes only when an experiment runs. Prebuilding it keeps filtering and
replay instant, works offline, and adds no database or server. The checked-in builder makes the
transformation reproducible from future tournament artifacts.

## 2026-09-11 — Tournament run 2: evaluate Sharp v2

**Question.** Does repetition-aware equal-score tie-breaking reduce dull draws without increasing
Sharp's losses?

**Result.** Across the same seeded 1,040-game schedule, threefold draws fell from 467 to 430 and
total draws from 48.8% to 46.2%. Sharp–Sharp draws fell from 89.9% to 87.5%. Against Learning and
Steady combined, Sharp's wins rose from 483 to 504, losses from 28 to 30, and score from 77.34% to
78.49%. The extra two losses mean the strict “without increasing losses” test was not met, although
the score improvement and small loss delta are consistent with a practical improvement.

**Decision.** Retain Sharp v2 as the current default because it produces more wins and fewer
repetitions while preserving the rule that a saving repetition remains preferable to a loss. Do not
change Schness's rules. Do not yet call v2 categorically stronger.

**Next measurement.** Run multiple independent seeds and direct Sharp v1–v2 matches with colors and
all king starts reversed. Treat non-repeating 200-ply draws as a separate engine-conversion problem.

See the [full run-2 report](docs/tournament-report-2026-09-11-sharp-v2.md).

## 2026-09-11 — Japanese live-state coverage audit

### Tutorial interaction parity

The king-placement tutorial applied the placement wash but omitted the shared target class that
draws the real game's destination dot. Tutorial setup and Bot Arena setup now treat legal king
squares as both placements and targets, matching normal play exactly. A regression test locks the
four initial White home-row markers. The English language control is shortened from `日本語` to
`日本` to keep the compact navigation rhythm requested for the bilingual interface.

### Phone navigation: fixed-footprint controls

**Follow-up.** Fixed footprints solved wrapping, but replacing familiar words with a mixed set of
moon, note, plus, and question-mark glyphs made the product feel less considered. The controls now
use short text again inside compact 44px targets. The S mark still reserves enough horizontal room,
so Japanese remains on one line without sacrificing clarity for decoration.

The first responsive pass still depended on translated label widths and left the stylesheet at its
old URL, so a phone could either squeeze Japanese controls or keep serving the pre-fix CSS. Mobile
navigation now uses the established S app mark and four fixed 44px control slots: language, theme,
sound when present, and rules. Text remains available through each button's accessible name. All
five documents reference the same versioned stylesheet, forcing existing PWA installations to fetch
the correction rather than reusing the bad cached asset.

### Mobile navigation and first-screen hierarchy

The first Japanese production screenshot exposed two design failures: header action labels were
allowed to wrap character-by-character, and the desktop-scale lobby gap pushed the useful choices
too far below the fold. The shared mobile header now guarantees one-line controls, reduces the
wordmark before sacrificing actions, and falls back to the established S mark only on extremely
narrow screens. The lobby removes the redundant format eyebrow and brings its purpose and first
actions into the initial viewport. These constraints apply across every page rather than patching
the Japanese landing page alone.

### Production startup regression

The initial language switch used one selector list for the action group, navigation, and header
fallback. DOM query order selected the ancestor header, then `insertBefore` rejected its nested theme
button as a reference child. That exception stopped lobby initialization, leaving every front-page
button inert and the language control absent. The lookup now performs explicit fallbacks and a
regression test protects the required action-group target. The PWA cache was advanced immediately.

**Problem.** The first bilingual release translated the static pages, but several messages that only
appear during a live match remained in English. Japanese also needs more horizontal room in the
smallest game header than English does.

**Decision.** Keep one shared interface and expand the translation boundary instead of creating
separate Japanese templates. Cover connection recovery, media permission failures, draw and
takeback requests, rematches, tutorial prompts, selection help, clocks, reserves, and move-history
sentences. Below 361 px, retain the S product mark but hide the repeated Schness wordmark on the
game page so language, theme, and rules controls remain usable without wrapping.

**Verification.** Added regression coverage for live network, media, tutorial, move-history,
selection, and clock text. The service-worker cache was advanced so installed copies receive the
corrected interface.

## 2026-09-10 — Sharp v2: repetition aversion

**Question.** Is the 89.9% draw rate in Sharp–Sharp evidence that Schness is intrinsically dull, or
that Sharp v1 voluntarily repeats positions it evaluates the same as alternatives?

**Evidence.** Tournament run 1 produced 1,040 games: 276 White wins, 256 Black wins, 467 threefold
draws, and 41 ply-limit draws. Sharp–Sharp drew 187 of 208 games. See the
[full run-1 report](docs/tournament-report-2026-09-10.md).

**Alternatives considered.**

- Change the game rules to suppress draws. Rejected before testing the bot: ordinary engine chess
  also has a high identical-engine draw rate, and changing a novel game's rules to compensate for
  one search policy would confound the experiment.
- Give every draw a negative score (“contempt”). Deferred: this can make Sharp reject a guaranteed
  draw for a genuinely worse position and would change objective playing strength.
- Prefer a less-repeated result only when candidate moves have the same minimax score. Chosen: it
  changes tie-breaking, not the primary evaluation, so a repetition that saves a loss remains valid.

**Decision.** Sharp v2 keeps depth-four alpha-beta, the existing evaluation and seeded random tie
breaking. Among moves with the same search score, it first minimizes the occurrence count of the
immediate resulting position. Learning v1 and Steady v1 remain unchanged as controls.

**Reproducibility.** Tournament schema 2 records the rules and both players' exact level, version,
depth, and behavior in the artifact manifest and every game. `ANALYZE.md` repeats these notes for
human and AI readers.

**Next measurement.** Rerun the same 1,040-game plan and seed. Compare Sharp–Sharp repetition draws,
decisive-game rate, game length, and Sharp's score against both lower levels with run 1. Do not call
Sharp v2 better if it merely converts draws into losses.

## 2026-09-10 — Tournament run 1: establish a baseline

**Question.** How strong is each AI level, is there a meaningful first-player advantage, is a corner
king generally best, and what produces checkmate?

**Decision.** Use an Actions-only experiment rather than the browser, covering all 16 king-start
pairs and both colors against lower levels. This keeps phones responsive and produces one complete,
reproducible dataset for external analysis.

**Result.** Sharp clearly outperformed Steady and Learning, overall color advantage was small, 77.4%
of mates were delivered by rooks, and a universal corner-king advantage was not supported. High
Sharp–Sharp repetition motivated Sharp v2. Full numbers and caveats are in the
[run-1 report](docs/tournament-report-2026-09-10.md).
## 2026-09-12 — One board contract and browser-level user stories

**Problem.** Match, tutorial, arena, editor, puzzle, and library screens independently built and
painted sixteen squares. Their CSS happened to be shared, but behavior and accessibility could
drift; the archive could again lose reserves without the live match noticing. Unit tests also
proved rules and source patterns without proving that a player could complete the real browser
flows.

**Decision.** `board-ui.js` now owns board construction, orientation, accessible rows/cells, pieces,
and visual state. `piece-ui.js` owns the stable three-slot reserve everywhere. All six dynamic board
surfaces call those primitives, and each exposes the same `data-schness-board` contract. Add a
Playwright happy-path suite in desktop and mobile Chromium, kept as a separate CI job so browser
failures retain screenshots and traces without obscuring fast unit failures.

**Interaction follow-ups.** Bot matches can switch the human seat between White and Black. Bot
Arena keeps its transcript internally scrolled instead of using `scrollIntoView`, which moved the
entire page away from the board. During a deliberate drag, the real source is hidden while the
pointer ghost is visible; an invalid release restores it, while a legal release commits the move.

**Why not screenshots alone.** A screenshot can show matching boards while clicks, orientation,
reserves, or routing are broken. The E2E stories exercise those transitions and assert the shared
component marker and three reserve slots wherever a complete position is displayed.
# 2026-09-12 — Opt-in training analysis

Added independent forced-mate hints for bot training and a White-positive advantage bar in bot
training and recorded-game replay. Reused the exact puzzle solver for mate rather than treating a
Sharp preferred line as proof; the bar uses a depth-three bot heuristic because exhaustive mate
proof is inappropriate as a continuous advantage estimate. Both features default off, exclude
online human matches, and compute in a disposable worker. An unfinished five-second mate search
reports inconclusive, not "no mate". This keeps the UI responsive and avoids misleading players.
# 2026-09-12 — Training entry point and clock setup

Follow-up to the initial training implementation: the homepage's primary bot action opens Bot Arena,
but training controls existed only on a legacy bot match page, so users could not find them. Exposed
both opt-in controls next to the Arena board, with the same cancellable worker; preserve the game
library replay toggle. Moved the online time-control selector from a homepage disclosure to a
pre-invitation dialog and made bot games untimed regardless of a previously selected online clock.
Removed the duplicate "Replay interactive tutorial" setting because the homepage's three playable
rule demonstrations are already reachable there. Added arena and invitation browser-path tests.
# 2026-09-12 — Correct defensive mate prediction; simplify evaluation rail

The first mate-warning implementation only asked whether the side-to-move could mate. A player
whose opponent had a forced mate therefore saw "no mate", even when every available defense lost.
The proof now tests both sides from the unchanged position, distinguishing an unavoidable opposing
mate from a mere risky candidate move. On human turns it also lists legal moves that allow an
opponent mate in one (then two if time permits). A five-second budget still reports inconclusive
past its proven depth. Reworked the advantage bar into a compact B/W board-height rail; the numeric
heuristic and its "estimate" label live in the panel, where they cannot overlap either reserve.
Browser CI also caught a duplicate import that prevented Bot Arena from starting; added syntax
checks for every training entry module so this kind of failure is caught before browser tests.

# 2026-09-12 — Consolidate board and bot-profile ownership

Audited the UI and engine import paths. Five dynamic board callers already share
`board-ui.js`, but piece SVG creation and reserve trays lived in `piece-ui.js`.
Moved those primitives into `board-ui.js` and removed the extra module; adjusted
the offline cache and source-contract tests. Live bot play used Learning depth 1,
whereas the arena and tournament used depth 2. Established `settings.js` as the
single profile map (2/3/4), retaining the arena/tournament Learning depth and
making live bot play consistent. Two worker entry points remain deliberate:
move searches and longer exact-mate analyses must not block one another.

# 2026-09-12 — Advantage rail geometry

The B/W rail had two nested sets of rounded corners: the dark container and the
white fill. The fill's curved bottom edge exposed a light-looking sliver of the
underlying dark track, especially on narrow phones. Keep just one clipped outer
silhouette; extend the rectangular fill edge to both sides. Make the track fill
the entire rail and overlay the W/B labels instead of reserving separate blocks
that create seams. The numeric estimate stays outside the rail in the tools panel.
Browser tests now assert the clipped geometry and unchanged board width.

# 2026-09-13 — App-wide Basecoat trial

Question: can a shared component vocabulary make the repeatedly patched interface
more consistent? Audited all five pages and migrated controls together in one
reversible PR. Use pinned Basecoat 1.0.2 Nova locally, with Schness theme tokens and
one integration stylesheet. Rejected a CDN dependency (offline/CSP) and custom
select/dialog runtimes (unnecessary behavior changes). Preserved boards/reserves,
AI, P2P, clocks, drag handling and mode-specific layouts. Added language/theme
overflow and tap-target browser checks. The bundle adds about 223KB before HTTP
compression; next measurement is real-phone usability and compressed transfer,
not another UI dependency. Revert the single squash commit if the trial feels worse.

# 2026-09-13 — Give surface cards their own padding

Mobile feedback exposed controls flush with the puzzle mix card's edge. Its parent
becomes `display:contents`, so parent padding cannot protect it. Give settings,
statistics, filters, analysis, network/result and spectator/tutorial panels a
shared internal inset (16px desktop, 14px small phones); increase the puzzle action
dock inset too. Leave board cells and piece trays unchanged. Test the visible
settings controls against the actual card bounds rather than just its CSS class.

# 2026-09-13 — Stronger, more generous panel insets

Follow-up feedback requested more breathing room. Increase shared surface insets
from 16/14px to 20/16px, cover replay and dialog surfaces, and give selectors enough
specificity to beat legacy nested-panel overrides. Increase the puzzle dock to 12px
and make checkbox text wrap without shrinking its checkbox. Keep board geometry
unchanged. Browser tests measure a minimum 16px settings inset in all themes/languages.

# 2026-09-13 — Remove broad tutorial separator bands

Basecoat integration increased the rule-strip gap from 1px to 1rem while retaining
its brown border-color background. The exposed grid gaps therefore became thick
bands. Restore the intentional 1px gaps rather than altering card padding. Add
computed-gap browser checks in both themes, with tutorial activation preserved.

# 2026-09-13 — Fix stale evaluation and remaining audit notes

A new position previously retained the old advantage fill and ARIA score while
searching. Clear the number, show an unknown neutral track, restore only a finite
current-request result, and invalidate replies on cancellation. Errors/timeouts
remain unknown rather than even. Add a behavioral worker lifecycle regression
test. Define tutorial link color through the tested accent-text token and correct
CLAUDE.md to require unit and desktop/mobile browser CI, not just unit tests.


# 2026-09-13 — One divider after the tutorial list

The tutorial list bottom border and adjacent demo top border both drew separators.
Remove only the adjacent demo's top border, leaving the list divider and all demo
spacing intact. Browser coverage opens a lesson and checks both border widths.

## 2026-09-13 — Select, reserve, and desktop modal spacing

Inset native-select chevrons by 1rem with locally cached, theme-specific SVGs and reserve text clearance. Added 10px between reserves and boards on arena, replay, puzzles, and tutorial. Restore viewport centering for every desktop native dialog after the Basecoat reset; retain mobile layouts and native focus behavior. Added browser regression checks for these geometry constraints.

## 2026-09-14 — Explicit human color choice

Bot Arena now exposes a Play as White/Black selector (plus watching both bots), instead of requiring users to swap two controller dropdowns. Changing color starts a fresh game, preserving the bot strength. Black waits for White's bot king placement before placing their own king. Added pure seat-selection unit tests and browser coverage for both colors.

## 2026-09-14 — Rules and practice in one place

Removed the homepage tutorial strip. A single shared Rules modal now contains the rules and playable king-placement, deployment and capture lessons, using the existing board and bot worker. Rules is present in every page header. Closing the modal cancels pending tutorial replies without affecting the actual match. First homepage visits can still start learning; invite pages never auto-open it. Browser coverage exercises the tutorial from all five pages.

Move-history surfaces also offer a persistent Coordinates toggle. The shared board renderer draws small top-right algebraic labels; labels follow logical squares, remain pointer-transparent and do not interfere with dragging.

## 2026-09-14 — Immediate tutorial board and contextual rule actions

Opening Rules now immediately initializes the current playable lesson, without a second activation step. Each Try it button sits directly after its explanation in the numbered list. Removed the separate lesson button cluster and hid the redundant close-demo control; closing Rules still cancels tutorial work. Added all-page browser checks for immediate board visibility and button-to-rule associations.

Removed the separate gotchas section; the no-check-on-deployment restriction remains directly in Move or deploy so the simplified modal does not omit a core rule.

Coordinates now use a checkbox beside move histories and start unchecked on every page. Tutorial drag ghosts are appended inside the native dialog's top layer, preventing them disappearing behind the modal when their source is hidden.

## 2026-09-15 — Tutorial coordinate control removed

The shared Rules tutorial no longer shows a Coordinates checkbox. Coordinate labels remain opt-in beside real move histories in matches, Bot Arena, and library replays; the instructional modal stays focused on learning the rules.

## 2026-09-16 — Online two-browser discovery recovery

A real Chromium two-context test opened the same invite and exchanged a move, so yesterday's specific failure did not reproduce today. Audited the waiting protocol and found initial `hello` packets had no retry; if lost before the other browser registered an action handler, both pages could keep waiting indefinitely. While unmatched, send a waiting announcement every four seconds and stop on leave. Added a deterministic unit test dropping both initial hellos plus a real two-browser CI test. Relay outages and network paths that cannot establish WebRTC still depend on external infrastructure; this change addresses missed discovery packets.

After twenty seconds without a peer, the waiting screen now explains the exact-link requirement and that an open relay socket cannot prove successful discovery; matchmaking continues retrying.

## 2026-09-20 — Design pass: what was decided, and what is still unproven

**Question.** A fifteen-stage design brief asked for one colour/type/spacing system, a new mark, one
board treatment, real navigation, a playable home page, rebuilt connection states, an online rail that
never outranks the game, a simplified arena, a legible library, four button roles, Japanese parity, and
an accessibility pass. Most of it is straightforward execution. Seven choices were not, and those are
recorded here rather than left to be rediscovered.

**Pieces stay stock.** The brief said to "decide the palette and make `THIRD_PARTY_NOTICES.md` agree."
Two ways to agree: recolour the Chessnut pieces to the ember/ink palette and amend the notice, or keep
them unmodified and say so deliberately. Rejected recolouring: the artwork is the one thing on screen
not authored here, its licence turns on whether it was modified, and a recolour buys a closer palette
match at the cost of a claim in a licence file that someone has to keep true forever. `THIRD_PARTY_NOTICES.md`
now records the stock artwork as a decision, not an oversight. Next measurement: if the ember accent ever
lands next to a piece and reads as a clash, revisit — nothing on any of the five pages does today.

**A QR encoder, written rather than dropped.** The brief offered the QR code as optional ("drop it if you
disagree"). Dropping it was real: it is ~300 lines of pure code for one affordance on one card. Kept it
because the alternative for a phone opening a desktop invite is retyping a URL with a random room id, and
because a CDN or npm dependency is forbidden by the no-runtime-deps rule, so "use a library" was never on
the table. `src/qr.js` is byte-mode, EC level M, versions 1–10. **Evidence:** verified module-for-module
against python `qrcode` for every in-range string at the reference's own mask; three bugs surfaced that no
amount of eyeballing would have caught — a Reed–Solomon generator polynomial built ascending and indexed
descending, format information written LSB-first, and the second format copy split 8+7 instead of 7+8 so it
collided with the dark module. Alignment-pattern centres on the timing row were being skipped, which from
version 7 onward shifted every subsequent data module. **Unproven:** no camera has ever read one of these.
The matrices match a reference implementation; that is not the same as a phone decoding a screen. Next
measurement: point a real phone at the waiting card.

**`aria-pressed` dropped from the theme toggle.** The brief asked for it. Implemented, then removed: the
button's label is an action ("Switch to dark theme"), and a pressed state on an action label says the
opposite of what the label says — a screen reader reads "switch to dark theme, pressed" on a light page.
`aria-pressed` also drew it engaged through `body .btn[aria-pressed="true"]`. Kept the action label and the
dynamic `aria-label`; this is a deliberate deviation from the brief's wording, not an omission.

**CSS weight: measured, and the sheets stay unsplit.** The brief expected the deletions to take roughly a
third off. They did not. `styles.css` + `ui.css` went 89,785 → 90,258 bytes: about 4,300 bytes of dead and
superseded rules came out, and the pass (board states, button roles, the connection cards, the library mini
board) put slightly more back. Coverage over the five pages matches 454 of 539 selectors, so there is no
large unused tail to split off. Rejected splitting per-page sheets: it would add five request paths and five
more entries to the service worker's precache list to save a few kilobytes that are already cached after the
first visit. Recorded in `DECISIONS.md` with the numbers so the next person does not re-measure to find the
same answer.

**The arena asks one question, then a second only when it matters.** The brief said one seat control instead
of three. Strictly one loses the ability to set each bot's strength when watching bot-vs-bot. Landed on one
seat control, with the per-side strength selects shown only for the sides a bot is playing — one question
when playing, two when watching, never three.

**Rules before board on a phone.** In the rules dialog at 390px the board and the four rules cannot both be
above the fold. Rejected board-first: the dialog's job is the rules, the board is the demonstration, and a
dialog that opens on a board asks people to scroll up to find out what they are looking at. The dialog opens
at the top and the demo is sized `min(100%, 22rem, calc(100svh - 25rem))` so it is fully visible without
cropping once reached. **Evidence:** board fully within the viewport at four sizes down to 390×700.

**No dedicated 16px favicon.** The mark's defining feature is a 4-unit gap where the corner block left the
board. Rejected shipping a simplified 16px variant: the gap survives rasterisation at 16px in Chromium, and
a second mark is a second thing to keep in sync. **Unproven on a non-retina display** — checked in one
browser on one machine. Next measurement: look at the tab on a 1x screen.

**What none of this verified.** This is a sandbox: no camera, no second peer, no live relay. The online path
— chat, voice, the connection report, the three connection states reached by actually waiting — has never run
between two real browsers on two real networks. `connectionReport()`'s `relayed` branch cannot fire at all,
because trystero ships STUN and no TURN. `e2e/online-connect.spec.js` fails here, and failed identically at
baseline, for that reason.

## 2026-09-21 — The puzzle board was capped by a number that bought nothing

**Problem.** Reported from use: the puzzles board is very small on a phone. It was. Measured in
Chromium: 332px at 390×844, 288px at 390×800, 188px at 390×700, 128px at 360×640 — against 366px of
available width. The board is the whole content of that page and it was rendering at a third of the
screen on a small phone.

**Cause.** My own fix from the design pass. The board sits above a fixed action bar, and it had been
overlapping it, so I sized the stage `min(100%, calc(100svh - 32rem))` — tying the board's *width*
to the viewport's *height* minus a 512px constant. It cleared the bar, I measured the clearance
once, and I shipped it. What I never checked was whether the constraint was buying anything.

**It was not.** The page scrolls at every mobile height — 1,009px of content at 844 tall — so
capping the board never made the page fit. It only made the board smaller. The whole premise of the
rule was wrong, not merely its constant.

**Decision.** The board takes the width it has; the fixed bar is cleared by reserving space below
the content, which is what a fixed bar actually needs. Rejected tuning the constant: a smaller
subtrahend would still tie width to height for no gain, and would still be wrong at some height I
had not tested. Rejected making the bar non-fixed: on a phone the action bar in the thumb zone is
worth more than the few pixels it costs.

**Evidence.** Board now 366px at 390 wide and 336px at 360 wide, constant across all four heights.
Scrolled to the end, nothing in the flow sits under the bar or the feedback strip at any of them —
worst case 10px of clearance at 360×640, checked in both feedback states.

**What I should have done the first time.** The design pass verified this by hand and left no test,
which is exactly why it could regress to a third of its size without anything going red. There is
now an e2e guard, and I confirmed it fails against the old rule (332px where 366px is required)
before trusting it.

**Found while fixing it.** Every page's rules dialog carries a `.puzzle-feedback` of its own, and
the design pass's `position: fixed` rule was written against the class, not the id — so on any
phone-width page, getting a tutorial answer wrong pulled the lesson's feedback out of its panel and
parked it at the foot of the screen. Scoped to `#puzzle-feedback`.

**Also.** `e2e/online-connect.spec.js` still probed `#search-stalled` and `#search-quiet` in its
failure handler; Stage 7 deleted both, so the diagnostic reported `false` for them however the page
had actually failed. It now reports the status line and which connection card is showing. Exercised
against the sandbox's blocked relays: it correctly reports "no relay is answering yet" on
`card-waiting`.

**Next measurement.** Whether the `:has()` rule that widens the bottom padding for the feedback
strip holds up in browsers without `:has()` support — there, the strip overlaps by ~38px. Every
target browser has shipped it since 2023; worth a look if analytics ever says otherwise.

## 2026-09-21 — The rules dialog on a phone is a stepper, not a reflow

**Question.** The revised brief asks for one rule per screen on a phone. The existing mobile layout
was the desktop dialog stacked: four rules in a column, the demo board taking about half the
viewport, the instruction *below* the board it described, and no next/prev control at all —
scrolling was the only way to reach rule 2.

**Rejected: keep reflowing, just tighten it.** A single column can hold the rules or the board, not
both, and no amount of tightening produces a control that does not exist. The reason to read rules
on a phone is to do the thing they describe; a layout where the instruction arrives after the board
has that backwards.

**Decision.** A stepper: one rule per screen, a four-segment bar and "Rule 3 of 4", the instruction
above the board, Back / Next pinned to the foot, and Next becoming "Start playing" on rule four. It
drives the existing per-rule "Try it" triggers rather than reaching into the tutorial, so there is
still exactly one thing that knows how to open a lesson.

**The constraint that sized everything.** The brief requires the whole step to fit at 390×844
without scrolling. Measured, the first attempt overflowed by up to 57px, so: the board is capped at
`clamp(11rem, calc(100svh - 39rem), 20rem)` (220px there), the panel loses its chrome, and the
resting feedback strip is hidden — in its "ready" state it says "Your turn — tap or drag a piece",
which the instruction directly above the board has just said, and it was costing 54px to repeat it.
The `clamp()` floor is not decoration: an expression with no lower bound is precisely how the
puzzles board reached 128px, fixed earlier today. Below the floor the step scrolls, which is the
right trade — a board too small to read is worth nothing.

**Evidence.** All four steps at 390×844: one rule visible, the instruction above the board, and
`scrollHeight === clientHeight`. Back disabled on rule one, "Start playing" on rule four, and
pressing it closes the dialog.

**Two bugs found while building it.**

1. The stepper opens a lesson to match the rule you are standing on, and opening a lesson calls
   `showModal()`. Laying itself out at load therefore *opened the rules for you* — the exact
   invariant `DECISIONS.md` states, and one I had already tripped over once during the design pass.
   It is gated on the dialog being open, and the e2e test asserts the dialog is closed on load.
2. Moving the instruction into the demo's right-hand column collapsed the board to **12px on
   desktop**. The stage's width was `min(100%, 22rem, …)` and it sits in a `1fr` column: a
   percentage against a track sized from its own content resolves to zero. The percentage is gone.
   This one is worth remembering — it did not look like a layout bug, it looked like the board had
   stopped rendering.

**Test changes.** Four existing tests drove the tutorial by clicking per-rule "Try it" buttons,
which the stepper hides and presses for you. Rather than loosen them, `e2e/rules-dialog.js` now
offers `openLesson` and `closeRules`, which drive whichever layout is on screen, so each test still
asserts what it always did.

**Next measurement.** The stepper's board is 220px at 390×844. Whether that is big enough to learn
a capture on is a question for someone holding a phone, not for a measurement.

## 2026-09-21 — Online joins the nav, and two lines of the brief I did not follow

**Nav.** The design pass gave the header a `<nav>` with Bot arena, Library and Puzzles. The revised
brief adds Play and Online, and it is right about why: starting a game against a person was
reachable from the lobby and nowhere else, which makes a primary thing a side door. The wrinkle is
that Online's target is a dialog, not a page. Rejected giving it its own page for the sake of being
a link — the dialog is three radio buttons and a submit. Rejected a `<button>` in the nav, which
would be the only non-link in a row of links. It is `./index.html#online`: a real link that
cmd-clicks and copies, navigating from elsewhere and opening in place on the lobby. Closing it
strips the hash, or a refresh reopens a dialog nobody asked for.

**Measured** at 390, 360 and 320px in both languages: wordmark holds at 102px, no sideways scroll,
all five items on one row at 390px. At 320px the nav scrolls horizontally, which is what its
`overflow-x` was already there for.

**Two deviations from the brief, both deliberate, both repeated from last time.**

1. **`aria-pressed` on the theme toggle** (Stage 13). Asked for twice now; still wrong, and I want
   the reasoning on the record rather than just the decision. The button's visible word is the
   *action*: it says "Dark" while the page is light. For `aria-pressed` to mean anything it has to
   describe the control's own state, and WCAG 2.5.3 wants the accessible name to contain the
   visible label — so the name has to keep flipping with the action word. Work it through and the
   pressed state is `false` in both directions, because the button always offers the theme that is
   *not* active. A constant attribute is not information. The alternative is to relabel the control
   with its current state rather than its action, which is a different button than the one the
   design asks for. It keeps a dynamic `aria-label` and no `aria-pressed`.
2. **The 0:20 waiting line** (Stage 7a). The brief's table puts "Still listening — no relay is
   answering yet" at twenty seconds. That sentence is a claim about the relay pool, and at twenty
   seconds the app has not detected anything of the kind — the overwhelmingly likely truth is that
   the friend has not clicked yet. Saying it on a timer would be the interface guessing out loud.
   The shipped schedule keeps that sentence for when a dead relay pool is actually detected, where
   it outranks the clock at any elapsed time, and the timed 0:20 line says what is actually known:
   "no one has opened the link yet".

**Next measurement.** Whether anyone uses Online from a page other than the lobby. If nobody does,
the nav item is costing a row of space at 320px for nothing.

## 2026-09-21 — Two corrections from use

**"Play" in the nav was useless.** Reported, and right. It shipped in the morning's nav as
Play · Online · Bot arena · Puzzles · Library. From the lobby, "Play" pointed at the page you were
already standing on; from anywhere else it went to a board you then had to scroll to find. The
wordmark is already the way home, so the entry was a second home link wearing a verb.

**Decision.** One entry, **Play online**, doing what the nav entry people actually want: opening the
invite dialog. Rejected keeping both and renaming "Play" to "Home" — the wordmark is the home link
on every site, and a nav that spends its first slot restating it has one slot fewer for
destinations. Four items now, and at 390px they fit one row in both languages with the wordmark
still at 102px.

**The invite dialog was not centred, and I had measured that it was.** Both are true, which is the
interesting part. On a desktop it centres exactly — 504px either side at 1440×900. At ≤760px it was
`.is-sheet`: a full-width bottom sheet flush to the bottom edge, which the brief asked for and
which my test asserted *as a sheet*, so nothing was red. The test was checking that it matched the
shape I had decided on, not that the shape was right.

**Decision.** Centred at every width. The reasoning for the sheet — the primary action lands in the
thumb zone — is sound for a tall sheet full of content. This dialog is three radio buttons and a
submit, about 290px tall, and a small box pinned to the bottom edge reads as displaced rather than
placed. Measured after: 16px either side and 277px top and bottom at 390×844. The `.is-sheet` class
went with it rather than sitting in the stylesheet unused; if a sheet earns its place later it
returns as a class, not as a rule on one dialog's id.

**What to take from it.** A geometry test proves a dialog is where you told it to go. It cannot
tell you that you told it to go somewhere wrong. The measurement that would have caught this is
someone opening the thing on a phone, which is exactly the check I have repeatedly noted I cannot
run here.

## 2026-09-22 — Looking for what the tests could not see

**Method.** With the reported bugs fixed and the suite green, the useful question is what a green
suite cannot tell you. Two sweeps rather than two guesses: every page rendered at 390 and 1440 in
both themes, and every page loaded in Japanese with every visible text node inspected.

**Found: the Japanese site was still partly English.** The rules stepper I shipped yesterday
carries its own chrome — "Rule 1 of 4", "Back", "Next rule" — and none of it went through
`i18n.js`. "Start playing" *was* translated, which is what made it look fine in passing: that string
already existed for the desktop footer button, so the one label I happened to glance at was the one
label that worked.

**And an older one.** The library's count line reads `1,099 unique games`. There has been a
translation pattern for it all along — `/^(\d+) unique games?$/` — which cannot match, because the
number is written with `toLocaleString()` and carries a comma. It has been silently failing for
every library with more than 999 games, which is every library this project has ever shipped. The
summary line under the heading had no translation at all.

**Decision.** Fix all three, then stop testing this one string at a time. The guard is now a sweep:
load every page with `lang="ja"` and assert that no visible text node is pure Latin script, with
carve-outs for numbers, separators, the AI names (proper nouns), and the language toggle, which by
design names the language it switches *to*. Confirmed to fail against the two library strings before
being trusted.

**Rejected:** adding the three missing strings and moving on. Three bugs of one shape in one
codebase is a pattern, and the shape is "a test that names the strings it knows about cannot report
the ones nobody thought of".

**Also.** `test.yml` now bounds both jobs — 10 minutes for unit, 20 for e2e, against a typical two.
Without a bound a wedged job holds a runner for the six-hour default and reads as "still running"
rather than as a failure. That is not hypothetical here: I have twice sat watching a run that had
either already finished or was never going to.

**Not found, and worth saying.** The visual sweep turned up nothing I would call a defect. The one
thing I would still change is the invite card's link field, which truncates to
`http://…/ga…` — on a real host the game id, the only part that distinguishes one invite from
another, is never visible. The Copy button makes it work; it does not make the link the hero the
design says it is. Left alone for now because it needs a layout decision, not a patch.

**Next measurement.** Someone opening the site on a phone. Still the gap behind every entry above.

## 2026-10-23 — Checking-drops viability experiment

**Question.** Does Schness become more decisive or tactically interesting when a reserve deployment
may immediately check the opposing king?

**Implementation.** Added an explicit `allowCheckingDrops` ruleset flag. It defaults off, so the
published game remains unchanged. With it on, the legal-action generator lifts only the
no-check-on-drop restriction; self-check, occupied-square, ownership, checkmate, stalemate, and
threefold rules are unchanged. Position keys include the ruleset to prevent repetition or peer-sync
collisions. Old positions without rules metadata use canonical quiet drops.

**Research contract.** Tournament schema 3 records the flag in every game and manifest, generates the
matching human-readable rule list, and refuses to aggregate shards from different rulesets. The
GitHub workflow has a manual Checking drops input and an experiment-branch trigger. Unit coverage
proves canonical checking drops remain illegal, variant checking drops are legal and preserved, the
two rulesets have distinct position keys, and tournament transcripts are reproducible with explicit
provenance.

**Smoke result.** An 80-game, eight-ply local pipeline run completed and aggregated successfully
(78 ply-limit draws and 2 White wins). That run validates the data path, not viability: eight plies
is deliberately too short for a strategic conclusion. The full 1,040-game GitHub Action is the
measurement.

**Full result.** [Run 39895779482](https://github.com/KakkoiDev/schness/actions/runs/39895779482)
completed all 1,040 games with verified checking-drop provenance. White won 979 (94.1%), Black 47,
and only 14 games drew. Sharp–Sharp was 197 White wins, 10 Black wins, and one draw. Median length
collapsed from the canonical 54 plies to 9. All games contained a checking drop: White checked by
drop on ply 3 and again on ply 5 in every game. Despite fewer formal repetitions, the corpus had
only 359 distinct action sequences versus 897 canonically. Steady as White beat Sharp as Black
204–0 with four draws, proving that initiative overwhelmed engine strength.

**Decision.** Reject checking drops for standard Schness. They make play decisive but severely
first-player-biased and less varied. Retain the ruleset switch only for reproducible research; do
not expose it in matchmaking or mix its records into canonical datasets. A future compensation
idea must first pass an 80-game pilot with White below 60% of decisive games before spending a full
tournament run. See the [full variant report](docs/tournament-report-2026-10-23-checking-drops.md).

## 2026-10-23 — Screen deployment and setup alternatives

**Question.** Can restricting the opening checking-drop chain rescue the variant? The user
requested all proposed experiments, including an explicit comparison of lone-king protection
that returns after captures versus protection ending permanently after first deployment.

**Alternatives and implementation.** Ten research presets cover two controls, both protection
rules, three-turn grace, quiet return drops after that grace, and full quiet setup with later
checking drops on/off and White/Black taking the first normal turn. Research rights live in
positions and relevant rights enter position hashes; transcripts record actual movers because
Black-first setup breaks ordinary ply parity. Blocked setups are measured as a separate draw.
The standard public rules remain canonical. See docs/deployment-variant-experiments.md.

**Evidence and decision.** The unrestricted result motivates a screening stage, not an assumption
that any compensation works. Tests exercise the two lone-king interpretations, grace, returned
pieces, all setup transitions and full transcript replay. Actions runs a balanced 80-game pilot
per preset and automatically expands qualifying candidates to 1,040 games under the documented
gate. No variant is selected before results exist. Avoid launching ten full tournaments before
screening because gross imbalance and blocked setup can be detected more cheaply.

**Next measurement.** Compare outcomes by color, engine matchup, king starts, blocked setups,
normal-play length, checking drops and transcript diversity; inspect full results for promoted
candidates. Pilot failure is a screening outcome, not a mathematical rejection of the rules.

### Deployment suite outcome

Actions run 39946077456 completed all ten pilots and three full expansions. The release digest
matched and all 3,920 stored records replayed exactly (3,680 distinct scheduled variant/game pairs;
full runs include pilot prefixes). Full quiet setup with White starting produced 283/278/479
White/Black/draw outcomes and 1,017 distinct transcripts: the best candidate for human playtesting,
though draws remain 46.1%. Recurring lone-king protection produced 363/464/213 and fewer draws,
but Sharp–Sharp favors Black 91 to 52. Quiet returns produced 288/339/413 and add memory burden.
Opening-only protection failed the pilot balance gate; grace and White-first checking setup were
borderline and deserve new-seed confirmation rather than categorical rejection. No observed
setup was blocked. Keep canonical default; see docs/deployment-variant-results.md for evidence,
limitations and next measurements. The prior preference for setup with checking drops did not
win this screen.

## 2026-10-24 — Symmetrical checking-drop restrictions and private setup

**Question.** Does the recurring-protection Black advantage come from Black receiving the first
checking deployment after White quietly deploys? The user requested all six proposed alternatives,
two borderline repeats, and quiet first post-king turns for both sides. This causal mechanism
remains a hypothesis, not an inference established solely by aggregate wins.

**Alternatives.** Added quiet first turns alone and with recurring protection; permanent mutual
one/two-distinct-piece gates; one checking-drop budget; checking-drop cooldown; no immediate drop
mate; private home-rank setup with later checking drops on/off. Private setups are independently
seeded uniform legal arrangements rather than pretending the perfect-information search is a
hidden-information strategist. Precommit both armies before serialized replay. Repeat grace and
White-first checking setup; include canonical/unrestricted/recurring controls.

**Decision and evidence.** Screen all fourteen presets across three fresh seeds, combining pilot
results before automatic promotion to three full tournaments. Avoid selecting only favorable
seeds. Tests cover rights, both first turns, actual checking-drop mates, private setup for every
king start, and full transcript replay. See docs/variant-wave2-experiments.md. Results pending.

**Next measurement.** Compare color and equal-engine balance, development timing, checking-drop
usage, mates, draws, length and diversity. Keep the default unchanged pending results. The user
also requested selectable/random game variants and cyberpunk/classic visual concepts; mockups
are to be reviewed before implementing the styling.

## 2026-10-24 — Playable variant selector, design concepts and Lab proposal

**Question.** Let players try the tested rules and a random complete preset; explore a cyberpunk
neo-purple appearance while retaining a clean Classic alternative; propose dynamic boards and
point-budget armies, including queens, duplicate queens and fairy pieces.

**Implementation and alternatives.** Share preset definitions between research and the arena.
Random selects one complete ruleset rather than composing incompatible toggles. Store resolved
identity/seed in the URL and show the rules before play. Human reserve interaction works during
full setup; hidden setups reveal precommitted random armies. Replays use actual movers; editing
resets to canonical because historical rights cannot be inferred from a board. The first release
is arena-only; online invitation negotiation is not silently changed.

**Design decision.** The user chose mockups first, so no cyberpunk CSS or lightning is shipped.
Generated cyberpunk and Classic concept sheets are saved locally under output/design, with prompts and
implementation notes. The Lab proposal in docs/army-builder-proposal.md keeps Classic 4×4 fixed,
proposes 4–10 geometry, shared budgets, copy caps, queens and selected fairy pieces. Captures still
return to the original owner and points apply only before play. Avoid treating ordinary chess
piece prices or fixed-depth search as established balance/performance across these boards.

**Validation.** All 243 unit tests pass. The complete desktop/mobile browser run has 108 passed,
5 skipped and one online-connection timeout with STUN DNS resolution failures. All six new
variant checks pass, including actual setup drops, random/reload identity and hidden reveal.

**Next measurement.**
Review the visual concepts before implementation. Test board size alone before adding queens,
duplicate armies or fairy moves. Wave 2 runs independently on its frozen experiment commit.

## 2026-10-24 — Wave 3 and a wider variant frontier

**Question.** The user wants many possibilities implemented and tested, while reserving major
redesigns for proposal review. Can restricting the location, support or piece type of a checking
drop preserve tactics with less color bias than unrestricted deployment?

**Evidence and decision.** Wave 2's completed quiet-first-turn pilot still favors White (148–52,
40 draws), and forbidding immediate drop mate also leaves strong bias. Add seven independent
spatial/support/piece policies rather than more timers: home half, distant, supported, defensive
countercheck and each of the three piece types separately. Keep quiet drops unrestricted. Use
fresh seeds 20261027–29, matched controls and the existing combined gate. No candidate is selected
by a favorable individual seed. Details: docs/variant-wave3-experiments.md.

**Alternatives and next measurement.** Army markets, recovery timers, deployment networks,
additional victories and simultaneous/fog formats are proposed in docs/variant-frontier-proposals.md;
they require distinct state, UI or search changes, so do not silently bundle them into drop-rule
experiments. Check legality in both colors, exact transcript replay and board-state hashes; verify
unit and browser suites before games start. Inspect equal-strength balance, draw mechanisms,
opening traces and checking-piece usage when results arrive. Classic remains unchanged.

## 2026-10-24 — Capture to your own bank, with variable capacity and overflow return

**Question.** The user proposed shogi-style capture ownership, then corrected capacity to team size N
through 2N (3–6 today), with overflow returned to the opponent. Does material transfer create richer decisive play or runaway advantage?

**Decision and alternatives.** Implement capacities 3, 4, 5 and 6, crossed independently with quiet/checking
drops. Six-slot capacity equals unlimited for today's six non-kings. Capacity counts currently held pieces; return overflow to the side captured
from, not the piece's initial allegiance. Avoid a discard-choice phase or destroying overflow.
Duplicate reserves need count badges and action deduplication so they remain visible and do not
bias search tie-breaking. Classic capture behavior remains unchanged.

**Validation and next measurement.** Tests cover actual transfers, capacity boundaries, unchanged
input positions, repeated capture ownership, duplicate drop consumption and exact tournament
replay. Wave 4 schedules 2,400 balanced pilot games across three fresh seeds with two matched
controls, existing combined screening and conditional full expansions. Inspect snowball/comeback
patterns and overflow frequency before recommending a default; existing finite-depth bots are
not a proof of balance. Details: docs/capture-bank-experiments.md.

**Search adaptation.** Existing evaluation counted deployed material only, appropriate to the
old fixed ownership but misleading after transfers. Capture presets now value every reserve
piece at its base material value while preserving the existing deployed activity bonus. Record
capture-material-v1 in games/manifests; leave control evaluation untouched.

## 2026-10-24 — One-use reserves and permanent capture losses

**Question.** The user suggested that deployed pieces never return after capture. Does finite
material create meaningful exchanges and less repetition, or produce passive reserve hoarding
and king-only draws?

**Decision and alternatives.** Implement two permanent-loss presets, quiet/checking drops, while
leaving unused reserves available. Neither bank receives a captured piece. Avoid mixing in pawn
rules, new victories or insufficient-material adjudication: those would obscure the capture
policy's effect. Reuse full reserve valuation with a separately recorded finite-material-v1
policy, preserving control evaluation. Position/replay already represent missing material.

**Validation and next measurement.** Verify removal and unchanged banks for both colors, normal
reserve deployment, no resurrection, drop-check policy, material-aware search, rules identity and
exact tournament replay with monotonically decreasing material. Wave 5 schedules 960 pilots
across three fresh seeds and four presets with the existing gate and conditional full expansions.
Inspect low-material endings, reserve hoarding, capture timing and first-loss snowball before
judging it superior to renewable or capturer-owned reserves. Classic stays unchanged.

## 2026-10-24 — Explore all implemented variants locally

**Question.** The user now has a stronger machine and requested local exploration alongside CI.
How do we run all variants without tying results to a moving checkout or losing long searches?

**Decision and alternatives.** Run all 36 implemented presets across fresh seeds 20261201–03,
80 games per seed/preset, 8,640 pilots total at the existing 200-ply ceiling. Use eight workers on
the detected 12-core Apple M6 / 32 GiB machine, retaining the existing fixed-depth AI profiles.
Freeze the exact source and record dirty Git provenance rather than falsely labeling results as
local HEAD. Checkpoint each completed game and validate exact replay. Resume missing tasks;
reject changed runtimes and concurrent writers. Avoid a new AI algorithm, browser dashboard or
automatic full expansion in this first local exploration: those require separate evaluation.

**Validation and next measurement.** Tests verify schedule coverage, actual frozen execution,
checkpoint export, idempotent resume, active-lock exclusion and source-tamper detection. A separate
short smoke batch checks multi-worker execution; its clipped games are not balance evidence.
Inspect real throughput and full color/matchup coverage before reporting results or finish times.
Larger-board/fairy proposals are not implemented presets and remain outside this batch. Details:
docs/local-experiments.md. The designer report arrived during this work; its patch was subsequently supplied and
applied as a separate design-reference change. Its 4.5 contrast-floor correction
is verified against test/contrast.test.js and reflected in the designer brief.

## 2026-10-24 — A design reference that cannot rot

**Question.** The Classic-first pass produced an audit and an IA recommendation. Where do the
screens live so they can be reviewed without being mistaken for shipped product?

**Implementation.** `design/` gains a contact sheet, a system page and four screens: Play, a
reserve selected, a result, and settings. They load `../styles.css` and `../ui.css` *before* their
own `design.css`, so every swatch is `var(--token)` and every component is the shipped class. A
reference that restates the tokens is a second source of truth, and the copy is what rots.

**Designer-reported measurements (not independently reproduced here).** Driving the shipped site: the first action a
new player must take is below the fold on every viewport — 7px at 390×844, 205px at 360×640, and
125px even at 1440×900. `.lobby-play{display:none}` below 761px, so a phone has no route to a game
at all; its only play entry is the card reading "Bot arena — take this position further", and
`DECISIONS.md` says that sentence is true *because the card inherits the lobby board*. On a phone
there is no board to inherit, so it is false exactly where it is the only door. And with a rook in
hand against a black king on b4, six of fourteen empty squares refuse the drop — precisely rank 4
and the b-file. The rule is correct; the interface never says why, and the tap clears the selection.

**Rejected:** implementing the IA into `index.html` and `watch.html` in the same pass. That
reverses "The home page is a board, not a picture of one", which needs its own commit with the fold
numbers as evidence, a `CACHE` bump and the e2e specs updated. A proposal that quietly ships is not
a proposal.

**Also rejected:** a `design/tokens.css` for the app to import. It reads as adoptable and would
become a second place tokens live. The reference consumes `styles.css`; it does not feed it.

**Not a defect, worth recording.** `.bank-piece` measures 41×44 in the arena but 46×46 in the
reference's layout. The reserve button is not inherently under the 44px floor — that page's column
is squeezing it, which makes it a layout fix rather than a component one.

**Next measurement.** Someone opening `design/index.html` and disagreeing with the Play screen
before any of it is built. Still, behind that: a real phone.

### Reference publication and new setup proposals

The supplied patch is preserved in design/designer-original.patch alongside the designer's
report, original canvas, Classic/cyberpunk raster concepts and prompt history. The Classic v2
raster is the corrected selected concept; the first draft remains identified as a draft.
A small reference-only fix synchronizes the theme toggle label when opening a dark-theme URL.
Browser verification covered all six reference pages at 390 and 1440 pixels, light and dark:
no page errors, failing resource requests or horizontal overflow. Play screenshots were inspected;
these static screens do not establish product usability or real-device behavior. All 259 unit
checks passed after applying the supplied patch.

The user's next ideas are captured in docs/custom-game-builder-proposal.md and
countdown-variant-proposal.md. Keep Classic as quick start; advanced games use a validated recipe,
with public asymmetries and private simultaneous army purchases followed by joint reveal.
Countdown gates drops on owner turns, comparing reset-on-capture against initial-unlock-only.
A forced wait only outside check avoids manufacturing stalemate while reserves cool down.
These are proposals, not implemented presets; the active 36-preset batch stays frozen. Next:
review setup flow, settle timer timing and wait semantics, then implement and test separately.

## 2026-10-24 — Sharp-only balance experiments

Question: can we retain quiet capture banks' decisiveness while bringing color balance inside
45–55% of decisive games, with at least 80% decisive overall? The user requested running many
recipes with Sharp against Sharp only, preserving all experimental data on GitHub, explicitly
including capacity 5 and bishop/knight 3-turn versus rook 4-turn capture cooldowns.

Decision: isolate the research engine rather than expose unfinished cooldown/Wait mechanics in
the app. Main screen: 43 recipes, six fresh seeds and 16 king starts, 4,128 games, eight workers.
The later own-home-row placement request is a separate two-recipe, 192-game supplement, preserving
the already frozen main runtime. Both sides alternate quiet home-row deployments; then White
starts normal play, comparing quiet versus checking drops and normal capture returns.

Rejected: mixed-strength matches for this color-balance question; excluding capacity 5; silently
changing rules after launch; treating a 48-game near-even result as proven balance; archiving
only summaries or relying on expiring Actions artifacts. The completed prior 8,640-game batch
is preserved as compressed full replay bundles plus source/manifest, not pooled into this screen.
The 32-game max-four-ply smoke is separately labelled and retained only as execution evidence.

Validation includes exact replay/material conservation for every recipe, baseline control
transcript equivalence, all mirrored king starts, timer ownership and capture boundaries,
duplicate ready/cooling copies, hash identity, capacity overflow, and forced-wait/checkmate rules.
Next measurement: complete both schedules, report raw win/draw counts, decisiveness and White's
share of decisive games, then confirm target hits with fresh seeds and a deeper engine budget.

### Home-row setup supplement completed

All 192 Sharp-vs-Sharp games completed and replay-validated. Quiet drops: 0 White wins, 0 Black wins, 96 draws. Post-setup checking drops: 6 White wins, 2 Black wins, 88 draws. Both recipes had 84 setup-blocked draws; the other draws were threefold repetition (12 quiet, 4 checking). The free alternating placement procedure can reach blocked arrangements, and the AI often chooses a draw rather than proceeding into a worse position. These results fail the decisiveness target and do not establish that every legal complete home-row arrangement is drawish. A later experiment could prevalidate full arrangements or use simultaneous complete placement, clearly labelled as a different setup policy. Full replays, frozen source, report and checksums are committed. The main 4,128-game screen remains running separately.

## 2026-10-24 — Symmetric Classic armies and adaptable AI

Question: how much do starting armies influence Classic balance, and can the search accept future
movement/objective changes without embedding each variant into its algorithm?

Launch a separate 31-army screen covering every 2/3/4-piece multiset of current rook/bishop/knight
material, identical for both players. Keep Classic drops/capture returns and freeze Sharp v2:
three seeds and 16 king starts = 1,488 games. Reject adding queens/fairy pieces or asymmetric armies
in the same test, and reject using the newly refactored AI for only this army comparison. The
baseline army remains RBN. Data is preserved with runtime, manifest, reports and replay bundles.

Production search now accepts a variant adapter for actions, immutable transitions, full state
identity, terminal scores, evaluation and ordering. Strength 0–100 maps to depth/node budgets;
iterative deepening returns a completed iteration or explicit legal fallback, with diagnostics.
Repetition-aware cache keys address board-identical positions with different draw rights; this
changes search semantics, so metadata identifies Sharp v3 / lower profiles v2. It may cost cache
hits and speed. No measured playing-strength improvement is claimed yet. Browser workers verified
legacy depth and bounded strength at 390/1440 widths. Next: tactical suites and same-budget matches
before claiming stronger AI, plus completed symmetric-army screening results. Live difficulty
controls retain their existing depths; no new settings slider was added in this pass.

## 2026-10-25 — Completed Classic symmetric-army screen

Question: can army composition alone produce balanced, decisive Classic play? All 1,488 already authorized games across 31 symmetric rook/bishop/knight armies completed. After confirming original runners exited, frozen runtime --resume verified source hashes and all checkpoints/replays. All use unchanged Sharp v2 depth 4, quiet drops and owner-return captures; never pool with production Sharp v3 or rule-changing balance tests.

No army meets both >=80% decisive and 45–55% White share of wins. The most decisive is RRN: 19 White wins, 4 Black wins, 25 draws out of 48 (47.9% decisive; White 82.6% of wins); draws are 24 repetitions and 1 ply ceiling. RRBN is closer in color split: 7 White wins, 6 Black wins, 35 draws (27.1% decisive; White 53.8% of wins); draws are 33 repetitions and 2 ply ceilings. Baseline RBN is 4/0/44. Do not select an official army from these data. Three seeds repeat 16 king starts; small samples, unchanged heuristic and depth/ply bounds limit generalization. Next measurement would need separately authorized stronger-search confirmation or different mechanics; none launched here.

Commit full compressed replay bundles, manifest, frozen runtime, checksums and readable report/rates/progress; preserve the new production search engine and all prior branch contents. Home-row results are independently archived on PR #116 and remain unsuccessful rather than being reinterpreted as a setup success.


## 2026-10-25 — Stabilized generalist search and explicit lookahead levels

Question: make the engine general across deterministic two-player perfect-information zero-sum games, with regression evidence and direct numeric lookahead. Decision: integer level 0–100 requests the matching number of future actions; zero returns an unevaluated legal fallback. Numeric levels use a fixed 262144-node safety budget and expose requested versus completed depth. Add ranked legal continuations and opt-in bounded adapter-defined tactical extensions, preserving old worker responses and named preset fixed depths. Do not enable tactical search by default based on a small sample.

Evidence: 314 workspace unit tests pass; an independent oracle validates all 5478 reachable tic-tac-toe states. Real browser worker checks pass on desktop/mobile. Controlled happy paths: candidate 51 pass/5 fail/2 skip; previous engine on same local interface 50/6/2. Three candidate-only failures all pass on serial rerun. Broad UI release checks remain open. A 32-game paired Classic smoke benchmark at max1024 nodes/move gives default candidate 7W/5L/4D and tactical-depth2 candidate 8W/3L/5D. These small samples do not establish a strength gain; all replays/results and source/checksum identities are verified. Full report: docs/generalist-engine-report-2026-10-25.md; evidence: research/engine-generalist-v1. Reject automatic promotion/merge. Next measurement: larger fresh-opening matched-budget comparisons and independent resolution of remaining UI checks. No historical or active research runtime changed.

## 2026-10-25 — Optimize playing search, pruning and work per node

Question: can exact search reach farther at the same budget, independently of UI automation?
Decision: share alpha at the root for single-line play; preserve full-window ranked analysis;
reuse cached best actions across iterations and bound table memory; share legal actions across
terminal adjudication, expansion and evaluation; reuse immutable root successors. Preserve
complete repetition identities and exact-depth score reuse. Resolve ambiguous bound ties before
random/repetition selection. Reject speculative pruning and mutable undo machinery without
additional general-game safety evidence. Advance named versions to Sharp v4, Learning/Steady v3.

Evidence: 320 workspace unit tests pass, including independent tic-tac-toe oracle, 1,800 seeded
transposition-graph comparisons, bound-tie trap, bounded tables and trusted adjudication parity.
Direct desktop/mobile worker tests pass. On 32 correlated saved positions, all 96 depth-4 score
pairs agree; nodes fall from 165145 to 72755 (55.9%), median time from 2598.8 to 892.0 ms (2.91x).
At 4096 nodes, mean completed depth rises 3.44 to 4.19: 23 positions deeper, 9 equal, none shallower.
CPU profiles identify legal/attack generation as the dominant baseline cost. Cross-depth action
hints are used 5992 times in capped search; score-table hits are zero on this history-sensitive
corpus, so that gain is not attributed to score-cache hits.

A separate deterministic 32-game color-swapped Classic match at 2048 nodes/move gives optimized
13 wins, baseline 1 win, 18 draws (4 repetitions,14 ply ceilings). Small samples are not an Elo
rating or optimal-play proof. Sources, observations, profiles and every replay are fingerprinted,
archived and verified under research/search-performance-v2. Report: docs/search-performance-report-2026-10-25.md.
No prior frozen runtime/dataset modified. No UI behavior changes. No automatic merge. Next
measurement: larger fresh-opening schedules at multiple budgets before a general strength claim.


## 2026-10-25 — Browser engine comparison

Compared the current Schness JavaScript playing engine with pinned Fairy-Stockfish WASM 1.1.12 (one thread, NNUE disabled) in real Chromium on the same machine. Used common six-slot capture-bank rules with quiet drops and no cooldown; this is not a Classic rules comparison. All 32 depth-4 legal trees matched (702,598 leaves), and all 192 timed-search moves were legal. Across 96 searches per engine at a requested 100 ms, aggregate throughput was 87,122 versus 1,602,117 reported nodes/s (18.39x); identical legal-tree enumeration took 890.41 versus 170.60 ms (5.22x). Selective depths and search node counts are not equivalent measures of thinking quality. No head-to-head games or Elo claim. Full UCI output, timing samples, source hashes, configuration, reproducible scripts and limitations are in research/browser-engine-v1. No production changes or variant tournaments were introduced.


## 2026-10-25 — Faster native JavaScript playing engine

Implemented exact 4×4 attack masks, reversible search-only transitions with exception/budget-safe undo, incremental material and masks, cached current keys, bounded collision-free history path IDs, history-independent move hints, killer/history ordering, PVS and retrying aspiration windows. Public rules and immutable replay transitions are unchanged. Sharp is now v5; Learning/Steady v4. No Stockfish integration or frozen research changes.

Against d1db2c5, all 96 depth-4 score pairs match: median workload time 893.25→201.13 ms (4.44x faster), nodes 72,755→50,824 (30.1% fewer). Same-node completed mean depth 4.1875→4.28125. Real Chromium at 100 ms/search completes 4.875→5.792 plies on average. A separate 32-game color-swapped Classic match at 25 ms/move scores candidate 12 wins / baseline 1 / 19 draws (13 mates, 17 ceiling draws, 2 repetitions). These correlated, short samples are not Elo or universal variant-strength evidence.

All 327 workspace unit tests and four desktop/mobile-emulated browser worker tests pass. Verification replays all continuations/matches and checks sources, node caps and compressed hashes. Full report: docs/search-performance-v3-report-2026-10-25.md; complete measurements, prior source snapshots, logs, hashes and all match replays: research/search-performance-v3. Evaluator weights are unchanged; speculative pruning remains disabled.

## 2026-10-25 — Exact two-player speedups and screened tactical search

Finished and archived performance rounds four and five without changing older tournament runtimes.
Round four adds direct generation, exact count-only mobility, pooled private actions, scratch
legality masks, linked continuations and allocation-light ordering. Its same-session 32-position
comparison measured 1.32× speed against the previous optimized engine, or 16.56× against the
earliest preserved generalist baseline; these figures are workload-specific. Its 32-game
equal-time screen was 3 wins / 0 losses / 29 draws (24 move-ceiling draws).

Round five adds proved non-king legality and per-search stack mask reuse. Seven saved-workload
passes measured 160.60→147.96 ms (7.9% less time), with identical depth-four scores and nodes.
All 336 unit tests and four desktop/mobile-emulated browser-worker tests pass. New tests include
15 independently exhaustive sparse mate fixtures across five rule recipes, 5,000 additional
board comparisons, a checking-extension oracle and an explicit reduced-search tactical blind spot.

Four separate 32-game Classic screens at 25 ms/action:
- Final exact engine vs frozen round four: 2 wins / 0 losses / 30 draws.
- Checking extension depth 2 vs frozen round four: 4 / 1 / 27.
- Experimental late-move reductions vs frozen round four: 5 / 3 / 24.
- King-escape evaluation bonus vs final exact engine: 3 / 2 / 27.

These screens are not pooled and establish no Elo gain. Many draws hit the 100-play-ply ceiling.
Exact speedups are retained; checking extensions and reductions are opt-in, and the evaluation
bonus remains a frozen research runtime. Sharp v7 / Learning and Steady v6 retain previous default
depths/evaluation and zero quiescence. Multiplayer is deferred. Null-move/SEE/futility pruning,
trained evaluation and parallel search require separate evidence rather than automatic enabling.

Full measurements, source snapshots, CPU profiles, all 160 round-four/five match replays, logs
and checksum manifests are under research/search-performance-v4 and research/search-performance-v5.
Both verification scripts pass. See docs/search-performance-v4-report-2026-10-25.md,
docs/search-performance-v5-report-2026-10-25.md and docs/how-the-game-engine-works.md.
## 2026-10-25 — Completed frozen Sharp v2 balance screen

Question: which of the 43 already authorized recipes meets both screening targets? All 4,128 games finished; the frozen runtime --resume verified source hashes and every checkpoint/replay after confirming both original runners had exited. No changed rules or new games were launched. Preserve this engine version separately from production Sharp v3 and the older 8,640-game screen.

Three recipes met >=80% decisiveness and 45–55% White share among decisive games: bank-4-delay-1, bank-5-delay-1 and bank-6-delay-1. Each has 44 White wins, 36 Black wins and 16 draws in 96 games (83.3% decisive; White 55.0% of wins). Each draw breakdown is 13 threefold repetitions and 3 stalemates. These use quiet capture-to-bank drops with one owner-turn capture cooldown and overflow returned to the captured owner. Identical counts do not establish that capacities are generally equivalent.

Reject declaring official balance from this screen: six seeds repeat the same 16 king starts, search is depth 4, 200 total plies, and 43 recipes create selection effects. Hits are provisional; fresh positions/seeds and deeper search would be the next measurement, requiring a separate run authorization. No new run started. Home-row supplement findings remain unchanged: quiet 0/0/96, checking 6/2/88 W/B/draws, with 84 setup-blocked draws each. Archive all manifests, exact runtime, replay bundles and final report/rates/progress with verified SHA-256 parts. Preserve the prior archive and supplement.

## 2026-10-25 — Four-slot one-turn cooldown across all named AI levels

Question: does the screening candidate remain decisive and color-balanced at different named
AI levels, and do mixed levels show the expected strength separation? User authorized a full
all-level test. Freeze the completed balance screen's rules and bot byte for byte; expand only
the tournament schedule to all nine ordered Learning v1 / Steady v1 / Sharp v2 pairings.
Use six fresh seeds 20261501–20261506 and all 16 king placements: 864 games, 96 per pairing,
200 total plies, eight local workers. Do not mix production Sharp v3 or numeric strength 100
into this follow-up: that would change the engine as well as the pairing. Initial reserves
are ready, captured copies wait one owner turn, overflow returns to the captured side, quiet
drops only. No new rule tuning or automatic adoption.

Schedule tests verify all nine pairings and 16 starts per seed; byte equality checks preserve
the screened rules/search/profiles; report tests keep equal and mixed levels separate and
retain draw reasons. Run source/manifest is committed before completion. On completion, verify
all frozen sources and replays, archive full replay bundles and readable reports/checksums,
and publish to the same follow-up branch. Only equal-level games assess color balance; repeated
starts and finite depth remain limitations. Next measurement is this completed batch, not an
automatic expansion.

## 2026-10-25 — Completed all-level four-slot cooldown test

All 864 authorized games completed. After confirming the original runner exited, frozen
runtime --resume verified the SHA-256 source fingerprint and all checkpoint/replay legality,
position keys and final outcomes. The full compressed manifest/runtime/replay bundles and
readable reports/rates/progress are archived with verified part and whole hashes.

Equal-level results (White/Black/draws, 96 each): Sharp v2 45/39/12, 87.5% decisive,
White 53.6% of wins; Steady v1 59/37/0, 100% decisive, White 61.5% of wins;
Learning v1 42/30/24, 75% decisive, White 58.3% of wins. Only Sharp meets the
screening target. Sharp draws: nine repetitions, three stalemates; Learning draws:
24 repetitions. Steady has no draws. This is fresh-seed replication of the candidate
at the same Sharp depth, not proof of stronger-search balance or all-skill balance.

Mixed pairings (White AI first, W/B/D): Sharp-Steady 75/16/5;
Steady-Sharp 10/83/3; Sharp-Learning 79/3/14; Learning-Sharp 2/85/9;
Steady-Learning 84/12/0; Learning-Steady 3/93/0. All mixed draws are repetitions.
Across reversed-color pairings, Sharp wins 158/192 against Steady (82.3%, eight draws)
and 164/192 against Learning (85.4%, 23 draws); Steady wins 177/192 against Learning
(92.2%, no draws). These are strength comparisons, not color-balance estimates.

Keep this 200-ply fixed-depth frozen Sharp v2 dataset separate from the earlier screen,
numeric strength profiles and production Sharp v3. Six seeds repeat 16 king starts;
sample size, correlated starts, evaluator assumptions and search horizon limit inference.
Do not adopt an official variant or launch a new experiment automatically. Next useful
measurement would be a separately authorized deeper-search or multi-engine confirmation.

## 2026-10-25 — Nine proposed variant options launched

Question: can small reserve timing changes or new movement/objective constraints improve the
four-slot one-turn cooldown candidate? User authorized testing every proposed direction.
Run nine recipes: control 1/1 capture/return delay, 1/0 (also the stolen-only cooldown proposal),
1/2, two-square rook/bishop move-and-attack range, three-check, five-check, center hold,
mandatory king-safe captures, and own-half drops. Avoid duplicating the equivalent 1/0 ideas
and avoid combining several unmeasured changes at once. All inherit the candidate's quiet
drops and capture-bank semantics. Center hold means the same central square through one
opponent reply, safe at the end; a checking reply cancels the claim. One checking action
counts once even if double check. Objectives and timer/overflow rights are replay/hash state.

Research Sharp uses a new explicit variant-objective-search-v1 identity for every recipe,
including control: full repetition-history transposition keys, check progress 120 per count,
center distance 60 and active claim 250. Reject blindly using an objective-unaware evaluator
or presenting uncalibrated weights as optimal play. Keep this dataset separate from Sharp v2,
production v3 and numeric strength. No mid-run tuning or automatic adoption.

Six fresh seeds 20261601–20261606 × 16 starts × nine recipes = 864 Sharp-only depth-4 games,
200 total plies, eight local workers. All 290 unit tests passed, including delay boundaries,
range on moves/attacks/drop legality, check counters/double check/terminal search, center
claim cancellation/search defense, pinned mandatory captures, schedule coverage, baseline
rule identity and full replay/material conservation for each recipe. No app changes; no
production browser acceptance claim. Preserve runtime/manifest before completion and append
full replay archive/report/checksums on completion. Next measurement is the complete batch,
with W/B/draws, draw reasons and checkmate versus objective victories; screening hits need
independent stronger-search/human confirmation.

## 2026-10-25 — Completed nine-option research screen

All 864 authorized games completed; after confirming PID 89823 had exited, frozen runtime
--resume verified source fingerprint 81aead8505cb836f29765f39cc86dac44c61cde5d7f04033145357810dbc595b
and every checkpoint's legal replay, resulting keys, final state and result. Full replay
bundles, manifest, exact runtime, readable report/rates/progress and verified SHA-256 archive
parts are committed. No new experiments, changed frozen source or merge.

Per recipe, 96 games (White/Black/draws; decisive%; White share of decisive games):
- Control 1/1: 40/41/15; 84.4%; 49.4%.
- Capture/return delay 1/0: 40/41/15; 84.4%; 49.4%.
- Capture/return delay 1/2: 40/41/15; 84.4%; 49.4%.
- Two-square sliders: 49/28/19; 80.2%; 63.6%.
- Three-check: 59/35/2; 97.9%; 62.8%.
- Five-check: 57/39/0; 100%; 59.4%.
- Center hold: 96/0/0; 100%; 100%.
- Mandatory captures: 12/3/81; 15.6%; 80.0%.
- Own-half drops: 37/46/13; 86.5%; 44.6% (strictly below 45%, not a hit).

Only the delay/control group meets both prespecified screening thresholds. All three
have 11 repetition and four stalemate draws; all 81 wins are checkmate. No played overflow
capture occurs in these 288 games, so return cooldown effects are not established. Delay
1/2 matches all 96 control action sequences; 1/0 matches 94/96. Identical totals are not
independent confirmations of three distinct effective mechanisms.

Slider draws: 17 repetitions, two stalemates; 77 checkmates. Three-check: 88 check-count
wins, six checkmates and two stalemate draws. Five-check: 76 check-count wins, 20 checkmates,
no draws. Center hold: all 96 White objective wins on ply four (king placements, White
central king entry, Black's first reply); reject this opening objective as balanced in
its current form. Mandatory captures: 15 checkmates; 52 repetition, 28 stalemate and one
ply-limit draw. Own-half: 83 checkmates and 13 repetition draws.

These are the newly versioned objective-search-v1 depth-4 engine, not prior Sharp v2/v3
or numeric strength. Six seeds repeat 16 starts; uncalibrated objective weights and the
search/ply limits constrain inference. Keep separate data and matched control, do not
claim proven balance or automatic official variants. Next measurement would require a
separately specified confirmation; no automatic new experiments launched.

## 2026-10-25 — Checking/drop-mate policy crossed with cooldown

Question: does the four-slot candidate improve with checking drops, and does forbidding
immediate drop mate change that result with or without capture cooldown? User authorized
both checking policies and asked about zero delay. The older 8,640-game archive already
contains zero-delay checking (48 equal Sharp games: 72.9% White, 8.3% Black, 18.8% draws);
the 4,128-game screen contains quiet zero-delay 64/22/10. Do not compare these as a matched
factorial experiment or pool engine versions.

Launch six matched recipes: capture/return delay 0 or 1 crossed with quiet drops, unrestricted
checking drops including mate, and checking without immediate drop mate. No new movement
or victory objectives. Six fresh seeds 20261701–20261706 × 16 starts × six recipes = 576
Research Sharp-only depth-4 games, 200 total plies, eight workers. Research objective-search-v2
records the new noDropMate adapter identity; bot/evaluation code is byte-identical to v1 and
objective progress bonuses are inactive. Include quiet controls under that same runtime.

No-drop-mate checks legal replies under the same policy, including king escapes, captures,
ready reserve blocks and legal counterchecks. Recursive checking-drop replies terminate as
reserves are consumed without captures. Cooling reserves cannot delay checkmate and normal
mating board moves remain legal. Source hashes include noDropMate/cooldown; validate no
forbidden mating-drop replay on persistence/resume. Record checking and mating-drop usage.

All 297 unit tests passed; focused tests verify allowed/forbidden drop mates, legal nonmating
checks and captures, reserve blocks/readiness, normal mating moves, timing, full matrix
coverage and replay/material conservation for every recipe. No app/UI changes. Freeze
runtime/manifest before run; on completion replay-validate and commit full compressed
archives/checksums and readable reports. Next measurement is this complete matrix; no
automatic expansion, tuning, adoption or merge.

## 2026-10-25 — Rechargeable checking-drop charge banks

User authorized charge capacities 1/2/3, starting at zero, replenishing after one non-checking-
drop own turn. Cross with capture/return delays 0/1: six recipes, six fresh seeds 20261801–06,
16 starts per recipe, 576 Research Sharp-only depth-4 games, 200 total plies. Drop-mate remains
allowed when charged. King placement does not charge; a checking drop spends one with no
same-turn recharge. Other own play actions, including board checks and forced waits, restore
one to the cap. Capture readiness and checking-drop charges are independent resources.

Charge state is part of rules, immutable transitions, hashes/repetition/cache identity and
replay validation. Use distinct adapter objective-search-v3 with unchanged search/evaluation
code. No extra heuristic value for saved charges; mobility sees legal options, so tactical
correctness does not establish optimal saving strategy. Keep data separate from earlier
engines and the still-finishing drop-policy matrix. No mid-run tuning or automatic adoption.

All 303 unit tests passed, including zero first-turn charges, no king-placement recharge,
spending/no immediate recharge, normal checks regenerating, caps/identity/immutability,
charged drop-mates, matched schedule and full replay/material conservation for all recipes.
Freeze exact source and manifest; run locally and archive all replays/checksums/reports on
completion. Next measurement is this complete batch. No production UI or Tutor change is
implied; Tutor principal lines and explanations remain a separate proposed feature.


## 2026-10-25 — Completed checking-drop charge-bank screen

All 576 Research objective-search-v3 depth-4 games completed. Frozen source fingerprint 7f08da9419c99ab6235406e95a2ba73dad5a46d853dfd8350faf45499df56fc6; runner was confirmed inactive before frozen --resume verified every source hash and replay/checkpoint. Full runtime, manifest and replays are archived under research/data/check-charge-v1-2026-10-25 with verified part/whole SHA-256 df5281b8da2246cfc8dcc53dae8d5c0530a331b062f0b734659dce70898ea177.

Each recipe has 96 games. Capacity/capture-cooldown: 1/0 = 20 White, 63 Black, 13 draws (86.5% decisive; White 24.1% of wins); 2/0 = 63/19/14 (85.4%; 76.8%); 3/0 = 60/24/12 (87.5%; 71.4%); 1/1 = 29/57/10 (89.6%; 33.7%); 2/1 = 47/44/5 (94.8%; 51.6%); 3/1 = 46/46/4 (95.8%; 50.0%). Only capacities 2 and 3 with one-turn capture cooldown meet the >=80% decisive, White 45–55% screen. All wins were checkmate. All draws repetition except three stalemates each for 2/0 and 3/0. Checking/mating-drop counts respectively: 564/37,398/44,409/48,547/31,387/57,391/58.

Decision: retain 2/1 and 3/1 as provisional confirmation candidates, not official balanced variants. Capacity one strongly favors Black; higher capacities without capture cooldown favor White. Six seeds repeat the same 16 king starts, the heuristic has no stored-charge bonus, and finite-depth play is not an optimal-play proof. Do not pool with other engine identities. Next measurement, if authorized, is fresh starts/seeds and deeper matched-budget search. No new experiment started; no automatic merge.
## 2026-10-25 — Completed checking/drop-mate × capture-cooldown matrix

All 576 games finished and frozen runtime --resume verified the source fingerprint and
all checkpoint/replay validity after original PID 6412 exited. Complete replay bundles,
runtime/manifest, reports/rates/progress and SHA-256-verified compressed archive preserved.

96 games each (White/Black/draws; decisive%; White share of wins):
quiet delay 0: 57/28/11; 88.5%; 67.1%.
quiet delay 1: 43/39/14; 85.4%; 52.4% — only screening hit.
checking including mate delay 0: 68/10/18; 81.3%; 87.2%.
checking including mate delay 1: 72/8/16; 83.3%; 90.0%.
checking without drop-mate delay 0: 80/2/14; 85.4%; 97.6%.
checking without drop-mate delay 1: 74/8/14; 85.4%; 90.2%.

Draw reasons: quiet-0 has 11 repetitions; quiet-1 has 10 repetitions and four stalemates;
checking-0 has 18 repetitions; checking-1 has 14 repetitions and two stalemates;
no-drop-mate-0 and -1 each have 14 repetitions. All wins are checkmate.
Checking/mating-drop usage respectively: quiet-0 0/0, quiet-1 0/0,
checking-0 379/26, checking-1 380/24, no-drop-mate-0 366/0, no-drop-mate-1 360/0.
Prohibiting immediate drop mate did not remove the observed White advantage.

Keep this objective-search-v2 depth-4 dataset separate from earlier engines and the
separately authorized charge-bank experiment. Six seeds repeat 16 starts, finite search
and correlated samples prevent proven-balance claims. No rule tuning, new experiment or
automatic merge follows these results. Full checking-drop charge-bank tests are independently
authorized and tracked in PR #121; do not pool their results. Next measurement for this
matrix would need separately specified deeper/multi-engine confirmation.

## 2026-10-25 — Merge open PR stack and start full fixed-color engine regression

At the user's explicit request, merged every then-open PR (#108–#122) into master, in dependency
order. Resolved divergent experiment-record append conflicts while preserving both reports;
no PRs remained open afterward. Final merge 9fe678d911041af38d5c9056bc9838cc11e25cc5 has the
same validated playing-engine core as the prior optimization pass.

Started sharp-v7-v2-full-v1-2026-10-25: 6,912 fixed-depth games on all 36 shared production
presets, six fresh seeds and all 16 king starts, split into 3,456 candidate-White and 3,456
candidate-Black tasks. Both engines search exactly four individual actions with repetition
aversion and independently seeded tie selection; no time/node caps, quiescence or reductions.
Ceiling is 200 total actions. New-engine source and an original Sharp v2 runtime are frozen;
the old files' original manifest hashes and Sharp v2 metadata were checked before copying.
Source fingerprint: b964f7a4c0cde7738e449eeef1976fc3cad98176608f976483df527b236f3097.

All 338 unit tests pass, including complete color/seed/start coverage and checkpoint/resume,
active-lock and source-tampering regressions for this runner. Each actual transition is also
cross-checked against legacy rules during play. Results are pending; do not infer non-inferiority
from partial schedules or pool distinct historical research adapters into this comparison.
A completion monitor will verify all replays, archive full runtime/bundles and publish final data.

## 2026-10-25 — Full Sharp v7 versus Sharp v2 fixed-color benchmark completed

All 6,912 authorized games completed on the 36 shared production presets: six seeds and all
16 king starts, with 3,456 games in each fixed candidate color. Both use exact depth four,
seeded tie selection and repetition aversion, no time/node caps, no quiescence/reductions and
a 200-total-action ceiling. No additional experiment or frozen-runtime change was made.

After confirming original PID 6171 had exited and the run lock was absent, frozen --resume
validated every source hash and checkpoint/replay. The archived runtime's 15 source files,
all 6,912 bundled replay IDs, 72 variant/color groups of 96 games, eight archive parts and
the whole SHA-256 archive were independently checked. Fingerprint:
b964f7a4c0cde7738e449eeef1976fc3cad98176608f976483df527b236f3097.

Descriptive suite counts, kept separate by candidate color:
- v7 White: 1,409 v7 wins / 548 v2 wins / 1,499 draws; score 62.46%.
  Draws: 1,470 repetitions, 23 ply ceilings, six stalemates.
- v7 Black: 636 v7 wins / 1,357 v2 wins / 1,463 draws; score 39.57%.
  Draws: 1,430 repetitions, 27 ply ceilings, six stalemates.
- Across this fixed equally weighted preset schedule: 2,045 v7 wins / 1,905 v2 wins /
  2,962 draws; v7 score 51.01% with draws worth one half.

After both colors, raw win-minus-loss differences favor v7 in 23 presets, favor v2 in 11
and tie in two. Classic specifically is 7 v7 wins / 9 v2 wins / 176 draws (49.48%).
Reject a universal non-inferiority or Elo claim: six seeds repeat 16 starts, individual
variant samples are small, draws include artificial ceilings, and variant color biases
dominate separate-color raw rates. Mixed-engine games are not intrinsic variant balance
measurements. Historical custom-army/objective/capture-delay/charge datasets are separate
rule and engine adapters and were not pooled into this result.

Full raw per-variant and per-color counts, scores and draw reasons are in
research/data/sharp-v7-v2-full-v1-2026-10-25/report.md and rates.json. That directory also
contains complete replay/runtime archive parts, manifest, progress and verification.json.
All PRs open at the user's merge request (#108–#122) had already been merged. The completion
monitor can now be removed; future strength work should investigate specific tactical
differences rather than silently relaunching a modified benchmark.

## 2026-10-25 — Explicit per-color engine results and thinking times

At the user's request, derived readable tables for all 36 presets, showing new-engine versus
v2 wins and draws separately with each engine's colors explicit. Each pairing has 96 games.
Mean thinking times use only transcript entries with actual engine decisions; automatic king
and private-placement actions are excluded. Summed timing totals were cross-checked against
the archived rates.json for every variant/color/engine group. Eight games ran concurrently
and engines reached different positions, so these are observed wall times, not an isolated
equivalent-position speed measurement. No new games or runtime changes.

See docs/engine-comparison-by-variant-2026-10-25.md and
research/data/sharp-v7-v2-full-v1-2026-10-25/thinking-times.json for counts and timing detail.


## 2026-10-25 — Same-position depth calibration

Measured frozen Sharp v2 depth four against Sharp v7 depths four, five and six on 32 saved Classic positions, serial and warmed, three repetitions. Mean milliseconds per position (median full pass): v2 d4 70.86; v7 d4 4.58; v7 d5 24.93; v7 d6 104.10. With each position's measured v2 budget, iterative v7 completed depth five on 23 positions and depth six on nine (mean observed 71.46 ms). Prefer time budgets for comparable latency; fixed depth five is conservative and six can take longer. All selected actions and continuation lines replay-validated; source fingerprints recorded. This is timing calibration, not a strength test or a universal browser/variant budget. Full compressed raw data, summary, report and reproducible script committed under research/depth-calibration-v1 and scripts/bench-depth-calibration.js.


## 2026-10-26 — Deeper v7 matches and queued Fairy comparison

Launched two frozen, separate full schedules: v7 depth five and depth six versus frozen Sharp v2 depth four, 6,912 games each, 36 shared presets, six reused seeds, 16 starts, both fixed engine colors. Four workers per schedule; observed move wall times include parallel contention. Core engine hashes match the earlier v7 tournament; defaults unchanged. Extended the harness with explicit candidate depth and resume metadata checks, and reports with per-engine decision counts, mean times and win rates. Harness tests pass and actual opening searches completed at both requested depths.

Prepared a 192-game serial equal-time browser follow-up against Fairy-Stockfish b2e693ef, 100 ms each, six-slot capture-bank quiet-drop rules only, no NNUE. This is not Classic or an all-variant Fairy adapter. Opening adapter verification passed 32 root move-list comparisons and 64 legal searches. Queue waits for both deeper schedules and completed replay verification. Freeze fingerprints and constraints are in research/depth-matches-v1. Complete game data and reports will be archived separately on completion; no results are claimed at launch.


## 2026-10-26 — Depth-five versus Sharp v2 completed

Completed all 6,912 frozen v7 depth-five versus v2 depth-four games. Confirmed runner exit, resumed the exact frozen runtime successfully, replay-validated all games, checked every runtime source and all 14 compressed parts plus whole SHA-256. Full manifest/runtime/replay bundles and readable per-variant/color results archived in research/data/sharp-v7-d5-v2-full-v1-2026-10-26.

Across 36 presets, v7 White: 2,574 wins / 241 losses / 641 draws (74.48% raw win rate, 83.75% score); v7 Black: 1,824 / 982 / 650 (52.78% win rate, 62.18% score). Observed mean AI-decision time v7/v2: White-candidate games 78.45/159.81ms; Black-candidate games 55.48/262.27ms, under parallel contention and different evolving positions. Classic alone White:53/5/38, Black:45/2/49. Draw reasons retained: ceiling760, repetition458, stalemate73. Score counts half a draw. Descriptive mixed-variant aggregates are not intrinsic color balance, Elo or proven noninferiority; six reused seeds repeat16starts and ceiling draws are artificial. No pooling with historical depth-four or pending depth-six/Fairy data. Depth-six continues; Fairy remains queued after it. No production defaults changed.


## 2026-10-26 — Depth-six versus Sharp v2 completed; Fairy match started

Completed all6,912 frozen v7 depth-six versus v2 depth-four games. Confirmed runner exit and repeated frozen resume verification successfully. All runtime source hashes,6,912 replays,7 archive parts and whole SHA-256 verified. Full data and readable per-variant/color counts, raw win rates, scores, draw reasons and mean AI-decision times archived separately under research/data/sharp-v7-d6-v2-full-v1-2026-10-26.

Across36presets, v7 White:2,371wins/60losses/1,025draws (68.61% raw win rate,83.43% half-draw score); v7 Black:1,426/745/1,285 (41.26%,59.85%). Observed mean v7/v2 milliseconds per AI decision: White-candidate games1176.40/151.97, Black-candidate games348.32/297.31. Classic alone: White32/0/64, Black41/0/55. Draw reasons: repetition2246, ceiling51, stalemate13. Depth six did not improve aggregate score against this opponent over the separate depth-five schedule and costs substantially more observed time; this is not a direct depth-five-versus-six match or proof of relative strength. Keep datasets separate; reused seeds and16starts, mixed variants, search parity effects and changing parallel contention limit interpretation. No Elo, independent-game CI or proven noninferiority claim. Production defaults unchanged.

The existing queue verified both completed depth datasets and started the authorized192-game serial equal-time browser match against Fairy-Stockfish. Its shared capture-bank rules are not Classic. No results claimed before completion.


## 2026-10-26 — Fairy-Stockfish match complete; all authorized depth matches archived

Completed all 192 serial browser games at 100 ms requested per engine move. Fairy-Stockfish won every game by checkmate: v7 White 0 wins / 96 losses / 0 draws; v7 Black 0 / 96 / 0. V7 raw win rate and half-draw score are 0% with both colors. Observed mean v7/Fairy decision time: White-candidate games 99.52/87.41 ms; Black-candidate games 99.52/84.69 ms. Pooled medians 99.49/101.84 ms; early returns affect means, so this is not a pure throughput comparison. Mean total actions 32.76, range 17–69 including two king placements.

This tests shared six-slot capture-bank quiet-drop rules, not Classic. Fairy b2e693ef uses one thread, 16 MiB hash, NNUE disabled; v7 uses time-limited iterative deepening. Full history supplied to Fairy and legal root-move parity checked at every played position. Confirmed runner and queue inactive, resumed frozen runtime to verify all source hashes and 192 replays, verified four compressed part hashes and whole SHA-256, and preserved full UCI output plus GPL license/source in the archive. Environment and adapter checks are readable alongside it. Six candidate seeds repeat 16 starts; no seeded Fairy diversity, independent-game confidence interval or Elo claim.

All three authorized schedules now complete and published separately: depth-five and depth-six versus frozen v2 plus equal-time Fairy. See docs/engine-depth-and-fairy-results-2026-10-26.md for the combined navigation and interpretation, without pooling datasets. No production defaults or engine algorithms changed. Completion monitor can stop.


## 2026-10-26 — Competitive Schness research (ongoing)

Removed the implicit numeric-strength node cap while retaining explicit caller budgets. Added an opt-in competitive depth-20 profile with iterative tactical search, king-safety/exposed-material evaluation, count-equivalent repetition caching and stronger ordering. The exact reference profile and existing tournament presets remain unchanged. Added completed-iteration telemetry and prevented selective reductions from being presented as a mate proof. Browser worker forwards the competitive profile.

All 347 unit tests passed, including the new competitive search and frozen-match checks. First 32-game frozen screen: White 9 wins / 6 losses / 1 draw; Black 2 / 13 / 1; total 11 / 19 / 2, raw win rate 34.375%, below the >=51% target. Schness was allowed 1,000ms and pinned Fairy-Stockfish 100ms, so this is not an equal-time improvement claim. Every source/replay was validated after the runner exited; full runtime, licensed opponent sources, replays and checked archive parts are preserved under research/data/competitive-r1-fairy-screen02-2026-10-26. An earlier zero-game startup failure on browser-blocked port 4190 is also archived.

An uncapped depth-20 two-game feasibility probe remains active; no completed-depth-20 claim is made. A new frozen r3 32-game screen uses stronger ordering and 10,000ms candidate versus unchanged 100ms Fairy. The queue runs a fresh-seed 192-game frozen confirmation only if the entire screen crosses 51% raw wins. Threshold is 98/192 wins, with draw counts and candidate colors retained separately. Repeated starts, asymmetric budgets and concurrent CPU contention limit interpretation. Research remains ongoing and no success is declared. See research/competitive-engine-v1/README.md for the complete contract and launch fingerprints.


## 2026-10-26 — r3 screen complete; quiet-drop reduction r4 started

Validated and archived the entire r3 32-game screen after runner/queue exit: candidate White10 wins/5 losses/1 draw, Black4/12/0; total14/17/1, 43.75% raw wins, below51%. The sole draw reached the 200-action ceiling. Schness used10,000ms per decision (mean9,999.54ms); unchanged Fairy100ms (actual means96.19/96.24ms). Candidate median completed depth9; rangesWhite6–14, Black7–14. No confirmation was launched. No equal-time or causal feature-gain claim follows. Full runtime/GPL sources/replay bundles plus readable reports/logs and part/whole SHA256 checks are committed under research/data/competitive-r3-fairy-screen-2026-10-26.

Added explicit reduceQuietDrops option, forwarded by browser worker and frozen runner, and preserved by campaign confirmation preparation. Only late quiet drops outside check become eligible for the existing one-ply reduction; improving bounds are re-searched, checking children/captures/evasions retain safeguards. Selective fail-lows can still miss tactics; exact reference behavior is unchanged. On four selected Black-loss opening positions, fixed-depth6/quiescence2 work fell from518,677 to243,151nodes (53% fewer); all completed, but scores changed. Full inputs, hashes and legal PVs are recorded in research/competitive-engine-v1/drop-reduction-ablation.json, not a strength claim. All348 unit tests passed; focused checks passed after worker/config tests.

Frozen r4 screen now active at output/local-experiments/competitive-r4-fairy-screen-2026-10-26, fingerprint02737370b4a7b2043905f9c2bd973df2117783600bcf1507fe6d7b0107fafa19. Same32 starts/colors/seed and10s candidate vs100ms Fairy for comparison, depth20 request/q4, now including quiet-drop reductions. Queue will confirm only a complete >=51% screen in192games with fresh seeds, same source/settings. The separate original uncapped r2 probe is unchanged and still searching its first move beyond completed depth11 (493,116,169nodes). Requested20 remains unachieved there. Target remains unmet; no auto-merge or production-profile promotion.


## 2026-10-27 — r4 complete; target missed

Frozen quiet-drop reduction screen completed 32 games: candidate White 7 wins/7 losses/2 draws; Black 2/13/1. Total 9 wins/20 losses/3 draws, 28.125% raw wins, 32.8125% half-draw score. All three draws were threefold repetition. Candidate mean decision time approximately 9999.55ms versus Fairy 95.74ms (candidate White) / 96.17ms (candidate Black). Candidate median completed depth 10, ranges White 7–15 and Black 7–14; requested 20 remains unachieved. No confirmation launched. These unequal-budget results do not establish strength improvement. Compared with r3, this screen supplies no evidence to promote quiet-drop reductions.

The original processes disappeared without a recorded exception; completed game checkpoints were retained and identical frozen sources resumed on 27 October. Interruption record included. After completion and confirming runners inactive, frozen resume verified source hashes and all replays. Full runtime/GPL sources/replays and readable results archived under research/data/competitive-r4-fairy-screen-2026-10-26. Whole archive SHA256 86f5459ade0c8841a11e48e9027bfc8bbe68a26fc0848abbd875c4234eb5adb9; part hashes verified. The separate uncapped probe was likewise resumed unchanged after interruption; depth20 and the campaign target remain unmet. Further engine analysis is required; no profile promotion or merge.


## 2026-10-27 — bounded checked-horizon evasions; r5 started

Loss review covered all20 r4 losses. A checked quiescence leaf previously stopped at the ordinary q limit. New optional quiescenceEvasionDepth (0–8, default0) permits bounded all-legal evasions beyond that boundary, forbids stand-pat cutoff during extension, and respects explicit budgets. The final bound still evaluates statically; no exhaustive mate guarantee. Reference and production defaults unchanged. New forced-loss/safe-line and endless-check/cancellation tests pass. Full350 tests passed, focused13 tests passed after worker/manifest changes. A selected20-position ablation completed40 depth4/q2 searches withoutLMR:26469 baseline versus29078 extended nodes,8 changed scores/2 changed actions; diagnostics are not independent strength evidence.

R5 frozen fingerprint924de3af2687a1964338a946c006f8a0f3fa5fd36f26de6be9e4accb8842002f,32-game screen, allowance2/q4/checks/board-moveLMR, quiet-drop reductions disabled. Requested20,10000ms versus pinned unchangedFairy100ms, same16starts/seed20261801/bothcolors. Conditional192-game confirmation forwards exact flags and freshseeds only if complete screen>=51%raw wins. No success claimed; uncapped old probe still separate and CPU contention applies.


## 2026-10-27 — r5 archived; score-preserving evaluation cache tested in r6

R5 completed13W15L4D=40.625%rawwins,46.875%halfdrawscore. White10/5/1Black3/10/3,allrepetitiondraws. Mediancompleted9,rangeW6–13B6–20;requested20 remainsnotpractical/exhaustive. Candidate9999.58/9947.22ms,Fairy94.15/97.26ms. No confirmation. After inactive-runner check, frozen resume verified allsource/replays. Archiveparts,wholeSHA2566e5bfd659f0071b184bb09de5e543a5073ba6f66a48431e4f5ac01de7e5a01c7,allarchivedsourcehashesand32bundledgamesverified;fullruntime/GPL/replays/readablereports included.

New optional caches are defaultfalse. Quiescence bound caching uses separate bounded history/q/evasion-keyed table;15completed selectedlossdiagnostics retainedscores, saved~3%nodes but slowed600to895ms, so notenabledforr6. Static evaluation cache requires explicitadapter.evaluationKey; Schness completepositionkey excludesonlyhistory,terminal/repetitioncheckedfirst. Per-search boundedcache preservedall15pairsscores/nodecounts,cut106548to67689evaluationcalls and570to475ms (~17%less). SelectedtimingswithCPUcontentionarenotstrengthproof. All353unit testspassed,including exactreference/oracles/restoration/cacheequivalence.

R6 frozenfingerprintab36feae4b2a2d9ca7442fd26c35b12169eea8af128fd156438cf9adf55b0a14 screens32games withstatic-evaluationcachetrue,quiescencecachefalse,otherwise r5settings. Candidate10000msversusunchangedFairy100ms,same16starts/seed20261801/bothcolors. Queueconditionalconfirmationforwardsallflags. Allattempts retained; no promotion/merge/targetclaim. Uncapped oldprobe stillseparate.


### 2026-10-27 — Executable specification for a future Rust backend

Added a language-independent JSON-lines conformance harness: 17 hand-authored graph cases, 15 independently checked mate fixtures, and 142 frozen rule snapshots across all 36 presets (174 portable cases). Tests check semantic results rather than identical tie choices, node counts, or timings. Added independent graph oracle checks, protocol/error tests, frozen-source provenance checks, and negative tests of the checker itself. Documented depth/budget/history/cache/restoration contracts and future Rust acceptance in docs/engine-behavior-contract.md; corrected the obsolete implicit node-cap documentation. Worker coverage now includes cache option validation/forwarding. All 359 unit tests and 174 executable contract cases passed. No Rust implementation or live frozen benchmark source was changed; strength target remains unmet.


### 2026-10-27 — r6 frozen screen completed

All 32 games finished: 12 wins, 18 losses, 2 draws; raw wins 37.5%, half-draw score 40.625%. White 9/6/1 (56.25% raw,59.375% score); Black 3/12/1 (18.75% raw,21.875% score). Both draws were threefold repetition. Mean candidate decisions White9999.50ms/Black9999.52ms versus Fairy96.09ms/96.42ms. Requested20 plies, median completed9, ranges White5–16/Black6–13. Unequal-time, shared-CPU results do not show equal-time strength or intrinsic variant color balance. Threshold missed; no confirmation launched. This is not demonstrated improvement over r5. Runner/queue inactive before frozen resume verified sources and all replays. Full runtime/GPL/bundles plus readable results/logs archived; every archived file matched source and all part/whole hashes verified. Archive whole SHA256 87ae1b9ce5826d263f8fc57c4ac6aee8f65b02fa60bc3976af3f729f690da01d. Future strength comparisons must honor the user's paired-start/color-swapped, per-variant equal-time baseline priority. Rust conformance specification remains in place; no Rust implementation has started.


### 2026-10-27 — Matched color-aware comparison and reduction diagnostics

Added tested paired-outcome comparison rejecting incomplete/duplicate/unmatched starts, malformed results, and changed frozen rules/opponent/time budgets/action limits. On identical r5/r6 schedules White gained2/lost3 wins (-6.25 percentage points); Black gained1/lost1 (unchanged). These descriptive, correlated results do not prove strength change or intrinsic color bias. All18 r6 first-detected losing-mate positions were compared at depth5/q4/evasion2 with reductions off/on:36 searches completed,121503 versus101983 nodes,one score changed and one tied-score action changed. This does not identify reductions as the general cause of losses and does not justify a new strength claim. All363 unit tests passed. Existing uncapped probe process remains alive, depth20 still unestablished. No new playing profile promoted.


### 2026-10-27 — Experimental native Rust backend and equal-budget Fairy screens

Implemented a native JSON-lines Rust rules/search backend, portable contract runner, generated differential checks and CI workflow; browser production remains JavaScript. Validation: 366 JavaScript tests, 3 Rust tests, 174 portable cases, 1555 generated rule positions across36 presets,36 exact-reference score comparisons and8 invalid-request recovery cases passed locally. Native search still lacks JavaScript transposition/evaluation caches, PVS/aspiration, killer/history ordering and repetition-aversion ties; inherited tuning flags for those features are inert. This is an experimental backend, not equivalent search in a faster language or a completed production migration.

All frozen screens used16 identical starts with both colors,100ms candidate/100ms pinned Fairy,requested20 plies. Rust r1:0W31L1D; r2:0W30L2D; r3:1W29L2D (3.125% raw), versus matching JavaScript baseline2W27L3D (6.25%). R3 White0/16/0,Black1/13/2; JS White1/14/1,Black1/13/2. No demonstrated win-rate improvement, no confirmation or promotion. Full per-color timing/depth/draw reports, frozen source/binaries, GPL opponent source, replays and all four archives retained in research/rust-engine-v1/README.md and research/data. All frozen resumes validated sources/replays after runners ended; archive parts/whole/every archived file and32 games each verified. Selected fixed-depth allocation/reversible-search diagnostics preserved, not strength evidence. Some nominal20 forced-line completions do not establish practical/exhaustive20.

Stopped old uncapped probe at the user's request after excessive runtime;0/2 games completed, historical depth11,depth20 not achieved. Its stopped-by-user progress, original runtime/logs and interruption/stop records are preserved in a dedicated partial archive; do not resume or count unfinished games as losses. No experiments remain active.


### 2026-10-27 — Bounded native static evaluation cache

Ported optional cacheEvaluation (defaultfalse) using fullposition keys,per-search FIFO bounded by maxTableEntries; terminal/repetition runs before lookup. No searchbounds/gameoutcome reuse. Five Rust tests pass including cacheon/off score/node/action equality,capacityeviction,repetitionprecedence,cancellation; external1555rulepositions/36exactsearches/174portablecases pass. Eighteen selected fixeddepth5/q4/evasion2/noLMR pairs preserved all scores/actions/nodes:250026vs144210static evaluations,105816hits; single ordered elapsed1348vs1197ms. Full inputs/source/binaryhashes retained. Selected diagnostic timing is not win-rate improvement or holdout evidence. No new match launched,appremainsJS; remaining native search feature gaps remain.


### 2026-10-27 — Completed-iteration native root ordering

Ported root reorder from fully completed previousiteration,retainingallrootactionsbeforeMultiPVtruncation;rootOrderingfalse diagnostic switch. SixRusttests pass with sampled exactscore/MultiPVset equivalence,external1555positions/36exactsearches/8recovery/174portablecases pass.18selecteddepth5iterative/q4/evasion2/cacheEval/nonLMRpairs allscoresmatch:342976vs247592nodes,1701vs1069ms singleorderedrun. Fullinputs/source/binaryhashes retained in rust-root-ordering-ablation.json. Tiedactions maydiffer;selectiveorder changesrequirefreshmatches. No win-rateclaim/newmatch/appswitch.


### 2026-10-27 — Repair native search feature gaps and complete r4 retest

User challenged worse output from supposedly same algorithm; earlier Rust was incomplete. Ported same-depth repetition-safe transposition bounds/bounded hints, killer/history ordering,PVS,aspiration,root repetition-aversion full tie re-search,and missing exposed-piece ordering penalty. Native profile defaults now match JS for iterative budgets/provenwin/repetition; defaults-only change after r4 freeze does not alter its explicit settings. Quiescence cache remains off/unimplemented;native ties deterministic. EightRusttests plus366JStests,1555generatedpositions,36reference/36competitive nonreduced score comparisons,8invalidrecovery and174portable pass.18selecteddepth5 nonreduced diagnostic scores matcholdRust/newRust/JS:342976/125899/125809nodes,1690/630/544ms includingIPC/concurrent contention. Not language superiority/strength proof.

Frozenr4 full32:2W28L2D=6.25%raw,9.375%halfdraw;W2/13/1 B0/15/1,boththreefold. Candidate101.46/101.49ms,Fairy91.25/90.73ms nominal100each. Requested20,completedW3/6/11 B3/6/9. PreviousRust1/29/2=3.125%;JSbaseline2/27/3=6.25%. No demonstratedstrengthgain/confirmation/promotion. PairedJS comparisonWhitegained1oldwin,Blacklost1oldwin. Full archive/GPL/runtime/binary/source/replays/readabledata verified afterinactive+frozenresume. WholeSHA2560452bb558392243d41c935ae3ce7bae0aae7dc04bd9f540e83b21c107051deeb;allparts/everyfile/32gamesverified. Noactiveexperiment.


### 2026-10-27 — Canonical native key allocation cleanup

Cache immutable ruleJSON once perparse;reservekeys count kinds instead of clone/sort. Ruleconfiguration private,canonical keys/dynamicrights/repetitionunchanged. EightRusttests and1555rules/36reference/36competitive/8recovery/174portablepass. Selected18fixeddepth5nonreducedcases preserve125899nodes/allscore/action versusfrozenr4. ABBAnew/old/old/new558/618/621/558ms,initial561/620ms;JS535ms125809nodes. Noconcurrentmatch. Allinputs/source/binaryhashes/repeatedoutputsretained rust-key-allocation-ablation.json. Selectedallocationtiming,notwin-rateimprovement;nonewmatch.


### 2026-10-27 — Borrowed native mobility counting and r5 freeze

Share borrowed actionvisitor for both-color mobility count without cloningconfiguration/reserves or buildingsecondmovevector. NineRusttests pass (>2000bothcolorfixture/childcounts+unchangedstate);external1555rules/36reference/36competitive/8recovery/174portablepass. Combinedkey/mobilitycleanupvsfrozenr4 all18selecteddepth5scores/actions/125899nodes match;ABBAnew/old/old/new515/615/616/517ms,initial522/619JS526. Fullinputs/hashes/repeatedoutputs retained. Notstrength/languageproof.

Frozen r5 launched32games/16identicalstarts/bothcolors/seed20262001/100mscandidateandFairy/request20/q4checks/evasion2/LMRtrue/dropsfalse/staticcachetrue. Fingerprinta1988a40d346f3b80d3af02129c39709e5621fbe922dde90d67f2bfed7a77496,exactlaunchmanifestpublished. No partialstrengthclaim,do notmutatefrozenruntime/duplicates. No confirmationunlesscomplete17/32threshold;fresh192required. AppstillJS.


### 2026-10-27 — Complete r5 allocation screen, no strength gain

Full32games1W29L2D=3.125%raw,6.25%halfdraw;White1/14/1Black0/15/1,boththreefold. Candidate101.39/101.44msFairy92.60/90.49msnominal100each. Requested20completedW3/6/9B4/6/11. Previousr4 2/28/2=6.25%,JSbaseline2/27/3=6.25%. Pairedr4/r5Whitegained1lost2wins,Blackunchanged0. No demonstratedstrengthgain,no confirmation/promotion. Allocationdiagnosticgains didnottranslateintobetterresults. Inactiverunnerconfirmed beforefrozenresumesource/replayvalidation;fullruntime/source/binary/GPL/bundles/readables/logsarchived,allpartwholefilebytes32gamesverified. Whole20510a0d248c788d936f36a78dbd953880451e90506690b93320d497c170da0c. Noactiveexperiment;nextinspectearlydecisivetactical/evaluationdifferencesratherthanallocation-onlyscreens.


### 2026-10-27 — Bounded early Rust loss analysis

Analyzed all 29 frozen Rust r5 losses, selecting early observed score swings within the first 12 candidate decisions. At explicit depth-6/200,000-node/1,500-ms diagnostic limits, 15 best-versus-forced-played pairs completed; 14 incomplete pairs are excluded from fixed-depth comparisons. Full inputs, trajectories, PVs, frozen binary identity and results are retained. These finite-horizon scores are not game-theoretic proofs or strength evidence.

Matched reduction-off/on searches on all 15 completed cases finished all 30 searches: six scores and one action differed. At Black start 2, ply 7, reduction-on selected the played bishop move while the nonreduced depth-6 search preferred a king move. This identifies a selective-search discrepancy for further tested investigation, not grounds to disable reductions globally or claim improved win rate. No engine settings changed, new match launched, or production promotion occurred.


### 2026-10-27 — Experimental principal-variation reduction guard

Added opt-in reducePrincipalVariation:false: late quiet reductions are restricted to null windows; default behavior remains unchanged. A selected Black-start-2 regression now recovers the nonreduced depth-6 king defense and score. Ten Rust tests pass, plus1555 rule positions,36 exact reference/36 nonreduced competitive comparisons,8 recovery checks and174 portable cases. All15 selected early-loss positions completed both bounded depth6 variants: four scores and one action changed. Full inputs/results/source/binary hashes retained. This is finite-horizon tactical evidence, not universal equivalence or improved playing strength. No new screen launched or app/default promotion.


### 2026-10-27 — Frozen Rust r6 PV-guard screen

Benchmark now explicitly freezes and forwards reducePrincipalVariation (CLI --reduce-pv true/false); invalid values rejected. New preparation/invocation tests and all367 JS tests pass. Regression fixture is included in frozen source set. Release rebuilt. Launched32 identical starts/colors/seed20262001 at100ms candidate and100ms unchanged Fairy, requested20/q4/evasion2/LMR/staticcache with reducePrincipalVariation:false. Fingerprint b8b0b13778233412da1d9ef2f24766a5a91bf6f7b321285683acf934db109e7a. Full result pending; no partial strength claim or automatic promotion.


### 2026-10-27 — Redirect to JS100ms; five-minute improvement loop

User paused Rust and authorized all four JS research directions with a five-minute loop. Added opt-in lazy secondary move ranking with private per-node ranks; default remains unchanged. Worker/manifest/confirmation forwarding included. All368 JS tests pass, including exact traversal/node/PV agreement and cancellation/restoration. Fifteen selected depth5 cases preserve91058nodes/scores/actions across ABBA lazy/sort/sort/lazy timings395/355/340/335ms. Mixed timing and warmup do not establish benefit; no new strength screen launched. Base adapter ordering remains eager. Development generator-length/root-facts errors were caught/fixed before validation; no frozen run affected. Next optimize actual staged adapter scoring and reserve-aware exchanges, then separately reduction/evaluation improvements. All evidence retained; no strength/default promotion.


### 2026-10-27 — Staged adapter scoring and Rust r6 administrative archive

JS optional staged move groups now defer independent adapter base scoring until consumed; exact traversal/cancellation and tactical-cutoff tests pass. All369 JS tests pass. Fifteen selected depth5 cases preserve91058nodes/actions/scores across ABBA388/373/342/326ms; warmup-sensitive mixed evidence, no strength claim or new match. Nonindependent adapters retain prior path; defaults unchanged. Next reserve-aware exchange ordering, then reduction/evaluation work separately.

Completed paused-Rust r6 archive administration:2W27L3D6.25%raw10.9375%halfdraw,W1/14/1B1/13/2,allthreefold. Frozen resume/source/replay already verified after inactivecheck. Full runtime/source/binary/GPL/bundles/readables/logs archived; two parts/whole/every archived file bytes and32games verified. WholeSHA2566f284242d794a42e250020e7292d9a5d8c6e9c5ed7d9b1da338788549f00fbdf. Pairedr5/r6 White gained1lost1,Black gained1lost0; descriptive small correlated sample,not strength proof. Rust remains paused, no experiment active.


### 2026-10-27 — JS reserve-aware exchange-ordering screen

Implemented opt-in capture-only exchange estimate for ordering: reserve ownership/capacity, drop material, king-safe recaptures and declining recaptures. It excludes other drops/variant turn rights/repetition and never prunes or adjudicates. All373 JS tests pass after resolving decision-record/frozen dependency failures; service-worker cache and shell include the new module. Frozen runtime generators include the dependency. Selected15depth5 ABBAexchange/eager/eager/exchange scores match;87883/91058/91058/87883nodes,464/351/360/407ms. Lower nodes but higher cost, not strength evidence. Frozen32same starts/colors/seed20262001 at100ms each isolates exchangeOrdering:true,stagedfalse,q4/evasion2/LMR/cacheEval. Fingerprint0ba6c42beae72cd74304ff5b6bb8f212688c1d7e62effe5df2c0faab634181be. Full result pending/no partial strength claim/default promotion. Next evaluate complete paired outcomes and independently test PV/history reduction guards and reserve threat evaluation.


### 2026-10-27 — Exchange result and independently tested JS reduction safeguards

Exchangeordering screen final1W29L2D3.125%raw6.25%halfdraw,W1/14/1B0/15/1,boththreefold. JS99.56/99.50msFairy92.23/91.35ms,request20median6W3–9B3–9. Below baseline2/27/3; no promotion/confirmation. After inactivecheck frozen source/replay validation passed. Archive parts/whole/everyfilebytes32gamesverified,whole370e982fa928c9ca3b79fdd7ac4db9e433455f9af0badb433cc5c2ea3bef8090. Paired outcomes retained.

Added opt-in PV/nullwindow and killer/history reduction guards separately, preserving default true/false. All376 JS tests pass including generic fail-low trap, actual protected-reduction telemetry, cancellation and immutable input. All60 selected depth6 diagnostics complete: nonreduced/baseline/PV/history nodes237514/187247/222225/191504,ms1013/754/888/770; differences from nonreduced0/6/2/5. History protects197eligible reductions. Selected finitehorizon evidence, not strength/exactness proof. Frozen32same starts/colors/seed20262001 at100ms each now isolates PVguardfalse with exchange/staged/historyguardoff;fingerprint07abac00bf42cf62a1e8ab3f793c485062607f8ceaee5574eab146dffa4c5fe4. Full result pending. Reserve/king-threat evaluation remains next independent work; Rust stays paused.


### 2026-10-27 — PV-guard result and isolated reserve-pressure evaluation

PVguard screen complete2W29L1D6.25%raw7.8125%halfdraw,W1/14/1B1/15/0,onlydrawthreefold. JS99.51/99.48msFairy90.47/92.21ms,request20median6W3–9B3–9. Same rawrate asbaseline but fewer draws;no improvement/promotion/confirmation. Inactivecheck thenfrozenresume source/replay verified. Fullarchive2parts/whole/everyfile32gamesverified,whole9a9746d3f1b657e008ff61bd1b3aedccbbec463a0cbac7d8a0af5be0ad8ca4c1. Pairedoutcomes/fullsource/GPL/readables/logs retained.

Fourth JS direction implemented as opt-in legal reserve-pressure evaluation: best single legal deployment,added king-ring control12/check40/exposedlanding-12,capped80perside. Reuses mobility action sets. All379JS tests pass including legalchecking-drop policies/color symmetry/noreserve/duplicatepieces/state and15independentmates. Selected15depth5ABBAon/off/off/on scores change11cases,92542/91058/91058/92542nodes,445/346/350/389ms;slower heuristic,notstrength. Fresh32same starts/colors/seed20262001 at100ms each isolates reserveThreatEvaluation:true with ordering/guardsoff,otherwisebaseline. Fingerprint2122691ea504a98efc486f5e91bb27ca7f437d19e0efcc8afa349832d2c25397. Fullresultpending/no partialclaim. Allfourideasnowexperimentalimplementations;continuedstrengthtesting/evidence-led iteration remains required, Rustpaused.


### 2026-10-27 — Archive reserve screen; freeze isolated history/staged screens
Reserve evaluation completed2W30L0D (6.25% raw), White1/15/0 Black1/15/0; no strength gain or confirmation. Inactive/source/replay checks completed, full archive parts/whole/every file/32games verified; SHA256281513eb8dbb72747d7c121793af24d7cf04e03849ec003ad225c383b25b1d29. Retain paired baseline comparison. Freeze remaining history-only and staged-only32game equal100ms screens, identical starts/colors/seed; sequential operational queue, no live tuning or automatic promotion.379 correctness tests previously passed; pending games are not strength evidence. Rust remains paused.


### 2026-10-27 — Complete isolated JS history/staged screens
Both32game equal100ms screens completed and runners exited; own frozen resume validated all source hashes/replays. History3W28L1D9.375%raw, White1/15/0 Black2/13/1; baseline White unchanged, Black gained one win. Staged1W29L2D3.125%raw, White0/15/1 Black1/14/1. All draws threefold; median completed depth6 vs20requested. Small descriptive results, no established strength gain, confirmation or promotion. Full runtime/source/GPL/bundles/log archives verified part/whole/everyfile; history whole644e2f791e2bb4cb915cddf4ee648d353f983b8c0cb10a2de1060a065ee8dcf4, staged b79d6b81a4d1a258000a4648bdd9ead4906b3410ea116e5288300c1e1001da74. Preserve paired comparisons and all failed attempts. Next early JS loss/search-cost analysis, Rust remains paused.


### 2026-10-27 — Early JS loss analysis and capture-only quiescence screen
Investigated all55baseline/history losses, selecting one decision within first12candidate decisions perloss by observed score swings.40best/forced nonreduced depth6/depth5 pairs complete,15incomplete excluded at100000nodes/500ms. Three >=200 gaps involve early bishop deployments; differing played horizons prevent bug attribution. All inputs/PVs/source hashes retained. On40selected cases, q4checks/q4captures/q2checks all120queries complete:931524/787211/902026nodes,3974/3526/3912orderedms. Quiescence dominates cost; capture-only reduces15.5%nodes but changes horizon, not guaranteed strength. Retains15independent mate actions/scores/restoration;21focused tests pass. Reject budget escalation and arbitrary option combination; freeze isolated capture-only q4 baseline100ms32games against unchangedFairy100ms. No defaults changed, no production promotion; complete playing result required.


### 2026-10-27 — Capture-only quiescence screen complete
2W29L1D6.25%raw7.8125%halfdraw,White1/15/0Black1/14/1,one threefold. MeanJS99.53both,Fairy92.25/92.22ms;requested20completedmedian7(White3–10Black4–9),versusbaseline6. PairedWhiteunchangedBlackgained1/lost1. More nominal depth did not improve rawwins;reject promotion/confirmation. Inactivebeforeownfrozenresume source/replayvalidation. Archiveparts/whole/everyfilebytes32bundledgamesverifiedwhole5ae2308b33aaa795e60c71a4bcfe8ff42bdccddc4bce0162aaa63ab5427c8ac2. Allruntime/source/GPL/logs/readables retained. Next bounded matched-depth diagnostics on early bishop deployment gaps and remaining evaluation/keycost; no budget escalation or arbitrary option combination.


### 2026-10-27 — Diagnose matched deeper bishop decisions and sample CPU
Question: are three earlydeployment gaps reduction bugs or horizon effects? All36best/forcedqueries complete atdepth6/7/8 with/withoutLMR,500000nodes1500ms. HistoryBlack13 playedbishop becomes optimal nonreduceddepth7(gap0),whileBlack6 gap persists602/587/735; blanketbishoppenalties orglobalLMRdisable rejected. One depth8 selective discrepancy remains,notmateproof. Fullinputs/PVs/sourcehashes retained. CPUprofile40selecteddepth6queriesallcomplete: advancePosition15.2%,generateLegalActions14.3%,positionKey10.3%selfsamples; evaluatorpositionalScore2.1%. Retainrawprofileandhashes; sampling/GC/JITlimits,notstrength. Next exacttestedoptimization targets transition/keycost and all36variant/historysemantics; noenginechange/newstrengthscreen. Rustpaused.


## Exact JS key/transition reuse and completed 100ms screen
Reuse incremental masks for search-only checking-drop transitions; cache serialization only for normalized frozen primitive rules, retaining nested-extension mutation and historical bank-key behavior. Public transitions keep independent geometry. 380 JS tests and174 portable contract cases passed; all36 presets and >10000 reversible legal transitions compare with immutable/legacy snapshots. Selected40 depth6 ABBA: combined3924/4042/4032/3882ms, identical931524 nodes/scores/actions; timing is not strength. Frozen7907d568d228ad8c022baf5c96926a85f54494211ebca71e24235a242f68a9f7 screen complete2W28L2D (6.25% raw,9.375% half-draw), White0/14/2 Black2/14/0. Both draws threefold. JS99.56/99.49ms, Fairy93.03/89.97ms; requested20/completed3/6/9 both colors. No confirmation/promotion; target unmet. Inactive runner, own frozen source/replay validation and full archive verification32 games. Whole996e592cdddeeaa86c488dfa43b5950e84fe9924c7a3ddd5098687ed911f49cb. Rust remains paused.


## Exact direct drop-check geometry, 28 October
Avoid copying nine masks for each ordinary drop legality check; direct attack testing retains existing attacks and added occupancy blockers. Reject lazy-pin allocation as inconclusive (~0.7%).381unit/174portable cases and4desktop/mobile worker tests pass;288594random simulated-mask comparisons andall36preset legacy/reversible checks. Selected40depth6 cleanABBA3733/3959/3943/3726ms all931524nodes/scores/actions identical; initial overlapping-test timing retained separately. Timing is not strength. Frozen equal100ms32game directdrop-r1 source2033d955b79b2e36adc3f58acbdb16f4f6c13cb44e72c172e2dedd73baf7a86b launched on identical starts/colors/settings, all optional failed heuristics off. Results pending; no partial claim/promotion. Next full completion/inactive/frozen replay verification/archive and paired precedingJS analysis.


## Direct drop-check equal100ms result
Complete2W28L2D (6.25%raw9.375%halfdraw),White1/13/2 Black1/15/0,bothdrawsthreefold. JS99.56/99.52ms Fairy92.20/93.32ms;request20 completedW3/6/10 B4/6/9. Paired precedingkeytransition Whitegained1,Blackgained1/lost2;raw wins unchanged. Selected fixed-depth speedup did not yield demonstrated strength. No confirmation/promotion; goal unmet. Runner12123 inactive before own frozen source/replay validation. Fullruntime/source/GPL/bundles/readables/logs archived and allparts/whole/everyfilebytes32games verified. Whole595b7a8518150cf516cd26321dbb563bb9fec4bdb7f6766bbe880d69c24ab46b. Next assess evaluation calibration against early-loss decisions rather than repeat allocation-only screens; bounded diagnostics and exact tests before fresh matches. Rust paused.


## Bounded early-loss evaluation decomposition
Question: do the selected early bishop gaps justify arbitrary positional penalties? Decomposed55loss roots/played children and6matched-depth8PV leaves; every nonterminal component total agrees with actual competitive depth0evaluation. Persistent historyBlack6 leaves differ mainly in board+reserve material0 versus1020white-positive, with exposure108 versus-261 partially offsetting. Static totals148 versus883 reflect finite-horizon material outcomes; not independent truth or proof of miscalibration. Reject blind king-pressure/bishop/material coefficient tuning from these selected correlated cases. No engine edit/new match. Preserve full positions, component values, source/input/script hashes. Next compare actual first opponent replies to predicted continuation before selecting a tested improvement.


## Matched-horizon first opponent replies
All55selected early-loss cases complete childdepth5 best vs actualreplychilddepth4, q4checks/evasion2/nonreduced100000nodes500ms.29actual replies match predicted best and score exactly; no actual reply is stronger under these bounded searches. One actualreply is weaker by458points, five others100–198. Full input/game/source/script hashes and legalPV replay checks retained. This fails to support a missed first-opponent-reply explanation or arbitrary coefficient tuning. No engine/default/match changes. Next bounded root-iteration move-ranking telemetry on persistent large gap, distinguishing incomplete iteration fallback from finite-horizon reversal.


## Persistent gap is a completed horizon reversal
Boundeddepth8 traces for nonreduced/baselineLMR/historyLMR all complete,choose bishop2depth4(-130),rook15depth5(-26) onward. Tenforcednonreducedqueries complete:depth4bishop/rook -130/-315,depth5 -576/-26,depth8 -883/-148. This case is finite-horizon reversal rather than incomplete iteration publication or LMR-specific fault. Bishop PV starts quiet rook3/rook4/knight11 deployments before knight captures2. Reject blanket bishop penalty/LMRdisable. Next narrowly bounded tactical reserve-drop continuation diagnosis on broader early cases (actual material forks), explicit quiescence budget/correctness contracts; no defaultchange/newmatch yet. FullPV/inputs/source/script hashes preserved.


## Reject geometric reserve-fork quiescence candidate
Actual rook3 continuation attacks bishops2/7, motivating a temporary bounded q candidate including legal nonchecking drops whose dropped piece attacks>=2enemy nonkings. All40selecteddepth4queries complete baseline/candidate; persistentbishop2choice/score-130 unchanged. Nodes131052→142588(+8.8%); ordered481/504ms is not controlledABBA speed evidence. Reject adoption or match on this evidence, preserve defaults. Fullcandidatebot source/results/input/source hashes retained. No production engine change. Next candidate must target a demonstrated horizon mechanism more precisely or improve move ordering without adding an unbounded quiet-drop tree; avoid repeated speculative screens.


## Bounded fork-response danger diagnostic
Mechanism: static standpat can stop while a double material threat needs a quiet defense. Temporary same-attacker>=2geometricnonkingtargets qdanger searches all legal replies within existing q/evasion caps. Persistentdepth4choice becomes rook15(-315) instead of bishop2(-130), agreeing with deeperaction, but selected40nodes131052→182414(+39.2%),ordered483→625msnotABBA.40/40complete; agreement with previous selecteddepth6best28→30,notindependenttruth/strength. No adoption/match yet. Fullcandidatebot source/results/hashes retained. Next formalize separate optional qdanger hook to avoid temporary inDanger also changing LMR, test terminal/nonmate/budget/restoration/default contracts and100ms cost diagnostic before screen. Rustpaused.


## Optional bounded fork-response hook and100ms cost check
Formalized forkThreatEvasions:false default using separate adapter.quiescenceDanger; LMR/actual-check hook remains unchanged. Geometric same-attacker double-material threat searches all legal replies/no standpat within existing q/evasion caps, not proof or new terminal. Selective mode disables mate-proof early-stop.384unit/174portable/15mates/4desktopmobile worker checks pass. Initial test required identical immutable tie action; corrected to equal score/legal PV per contract.100ms40caseABBA on/off/off/on meancompleteddepth5.825/6.05/6.05/5.775,referenceagreements32/34/34/34,nodes1045675/1022816/1019316/1015741. No general decision benefit on correlated diagnostic, no match justified. Keep optional/offproduction. Fullinputs/results/hashes/source retained. Next investigate narrowly actionable noncapturable fork threats before any match, or reject if evidence fails; no budget escalation.


## Reject narrowed actionable-fork activation
Temporary qdanger requires noncapturable geometric attacker and two king-safe hypothetical captures. Equal100ms40caseABBA narrow/off/off/narrow agreements31/34/33/32,meancompleteddepth5.975/6.075/6.1/6.025,nodes1016338/1034307/1038654/1029946. No benefit; reject adoption/match and stop refining this family absent new evidence. Fullcandidate source/results/input/source hashes retained. Broadoptional fork mode remains false. Next distinct exact-efficiency candidate: root full-window child calls versus existing internalPVS; verify scores,root equality/ties/bounds/restoration/oracles before any claim or match. ExistingPVS is not a new feature.


## Existing PVS extended experimentally to root probes
Temporary rootnullwindow after selectedfirstaction,fullre-search for improvements and unchanged fail-low-equality/tie resolution;MultiPV/fullwindow andscoreStep gating preserved. All384unit tests pass through selective ESM loader (only current search redirected).40selecteddepth6nonreducedABBA3513/3576/3562/3478ms,902154/931524/931524/902154nodes;all scores/actions/inputrestoration/legalPVs match. Modest selectedtiming/nodebenefit,notstrength. Fullcandidate searchsource/results/hashes/loghash preserved. No adoption/match yet. Next formaloptional rootPVS defaultfalse and scoreStep/MultiPV/tie/cache/aspiration tests plus100msdiagnostic; existing internalPVS is not new.


## 2026-10-28 — Optional root PVS, bounded validation
Question: can root probes extend existing internal PVS without changing defaults? Added validated rootPrincipalVariation:false, discrete score/single-PV gating, full re-search of improving bounds and unchanged equality tie resolution. Worker, frozen runner and confirmation retain the flag. SWv130. All385unit/174portable/15independent mate and4desktop/mobile worker checks pass. Initial browser local-server bind restriction was resolved by authorized rerun. Fixed-depth40case ABBA on/off/off/on3498/3554/3559/3463ms, nodes902154/931524/931524/902154; all scores/actions/restoration/legalPVs identical. Equal100ms mean completeddepth6.175/6.075/6.075/6.175 but correlated reference agreement30/34/33/30. Reject match launch on timing/depth alone, keep option off. Full inputs/results/source/script hashes retained losslessly in js-root-pvs-ablation.json.gz; decompressed1170828bytes SHA256 a022ba828e66ef00e0d1a8bdb056d9e0e05e00d7b69fd165cc0ffd54f6260cc7. Next choose distinct evidence-led improvement; no new match or strength claim.


## 2026-10-28 — Rejected noisy-action drop-check reuse
Temporary bot reused masksCheckAfterDrop in quiescence check filtering for legal drops, preserving simulated geometry for other actions. Selected40nonreduceddepth6 ABBA3583/3566/3565/3549ms, all931524nodes/scores/actions/legalPVs/restoration identical. No compelling benefit, reject adoption or match. Full candidate source/results/input/source/script hashes and run log retained losslessly in js-noisy-drop-diagnostic.json.gz; decompressed692918bytes SHA256009dc8794fa031ef2d83316845edfe70a02b2395ee761817893403dc9292f51d. Original captured trial rootPrincipalVariation field names candidate selection only; actual option false for both, clarified in retained purpose. Script uses directDropChecks labels. No production source change. Next prioritize substantive evidence over small allocation-only timing screens.


## 2026-10-28 — Later directdrop loss decisions
Distinct corpus: examine all28 completed directdrop losses after first12 candidate decisions, selecting at most one decision preceding an observed score crossing/drop;21 losses qualify,7 do not. All21 nonreduced depth6 best versus forced depth5-child pairs complete within100000nodes/500ms each, with restored inputs/legalPV replay. Four gaps>=200: Black13ply27 knight1to6 gap308 vsrookdrop0; Black4ply43 bishopdrop2 gap296 vsrookdrop12; White2ply26 knightdrop13 gap474 vs knightdrop2; White3ply32 rook9to13 gap424 vsrook9to12. Played depths4/5/4/5 differ from diagnostic6; finite-horizon correlation is not bug/valuation/strength proof. Fullpositions/results/source/script/game hashes retained in js-directdrop-late-swings.json.gz. Game-hash metadata appended after queries without algorithm change. No engine change/match. Next distinguish movement/capture tactical continuations from horizon effects for these four at matched played horizons before selecting a tested mechanism; avoid blanket piece penalties or repeating prior55earlypositions.


## 2026-10-28 — Matched later horizons
All16 best/forced pairs across four later cases, played depth versusdepth6, LMRoff/on complete under100000nodes/500ms. All four played actions are nonreduced optimal at their played depth (gap0); depth6 gaps308/296/474/424. This supports finite-horizon reversal, not publication failure. Three played-depth scores already -750/-1184/-1166; later alternatives are less losing, not demonstrated winning saves. Black4 playeddepth5score-144 is less-lost; atdepth6 nonreduced prefersrook12(-376), LMR prefersbishop2 with root/forced selective score inconsistency. No genericLMRdisable/heuristic tuning justified. Correction to preceding prose: Black13move1to6 is bishop and White3move9to13 is king; structured positions/actions were correct. Fullinputs/results/legalPVs/restoration/source/script hashes/log retained js-late-horizons.json.gz. Noenginechange/match. Next examine the near-balanced Black4 case's reduction/re-search ordering telemetry, rather than optimizing hopeless late losses or broad option combinations.


## 2026-10-28 — King-defense reduction trace and two rejected safeguards
A diagnostic-only callback in a frozen temporary search traces reductions landing on exact Black4 depth6 PV positions. Two events complete. At remainingdepth3 a quiet Whiteking10to9 returns reduced -42 versusbeta-82 (Black-root perspective), causing a minimizing fail-high skip; full-depth nonreduced value is-672. This isolates a genuine selective horizon miss, not publication failure. Fullsource/positions/window values/results/hash evidence retained js-late-reductions.json.gz.

Temporary safeguard1 never reduces quiet king moves; safeguard2 protects them only at remainingdepth3. Both recover exactrookdrop12 instead ofbishop2 at the selectedBlack4depth6/100ms position. Across61correlated cases (40old early plus21new later), all fixeddepth6queries complete: broad nodes1194489vs1112222 and referenceagreements60vs59; shallow1148237vs1112222 and60vs59. Equal100msABBA broad on/off/off/on agreements50/51/51/50, meanDepth6.033/6.082/6.082/6.033; shallow49/51/51/49, meanDepth6.066/6.066/6.049/6.033. Deeper reference is not independenttruth/strength, and neither guard demonstrates broader benefit. Reject both engine adoption and match; do not refine this family without new evidence. Production/reference/default source unchanged, SWv130. Fulltemporarycandidate sources/scripts/inputs/hashes/results/logs losslessly published in js-king-reductions-ablation.json.gz and js-shallow-king-reductions-ablation.json.gz. Scripts require materializing their retained candidate snapshots under documented /tmp paths. Input restoration/legalPVs asserted in every query. No new match or established strength gain. Next seek a distinct substantive search-efficiency or valuation mechanism on broadly sampled positions; avoid endlessly optimizing these selected losses.


## 2026-10-28 — Rejected directional aspiration retry prototype
Existing search already has aspiration windows; roughly225 retry searches across61equal100ms decisions motivated a bounded prototype widening only the failed bound from its returned score, retaining factor4 and full-window fallback after3retries. Selected61fixeddepth6LMR pair allcomplete, nodes1092926vs1112222, referenceagreements59both. Equal100msABBA on/off/off/on agreements50/50/51/50 and meanDepth6.098/6.066/6.082/6.082. No demonstrated decision benefit; reject adoption or match. Fulltemporarybot/search sources, scripts, inputs, source hashes, results and log retained js-directional-aspiration-ablation.json.gz. No fullcandidateunit/portabletestclaim because candidate was rejected before adoption; no exact-equivalence claim from selective outputs. Production unchanged, noactiveexperiment. Stop refining retry/king/fork variants on this correlated61case corpus absent new evidence; next broaden independent tactical/mechanism coverage rather than tuning selected-loss reference agreement.


## 2026-10-28 — Independent bounded terminal-loss oracle
All28directdrop losses end in checkmate. At each second-last candidate decision, frozenv5 rules and independent AND/OR mate oracle test every legal action for opponent forcedmate within3 further plies,50000nodes500ms perposition. All28full action sets complete; every played action permits mate.27positions have no alternative avoiding that horizon. Black1ply63bishopdrop0(depth4) has bishopdrops4/7/10 avoiding matewithin3; this is delay, not proven permanent escape. Followupdepth5 query reaches nodecap with8completedactions, allmateincluding those3; remainingaction incomplete, no whole-positiondepth5proof. Original counter reports50001 while expanding atmost50000, clarified in metadata/retainedscript. Frozen source, scripts, inputs/gamehashes/full answers retained js-terminal-escapes.json.gz. This does not establish a missed winning save or justify new heuristic. No productionchange/match. Next seek first onset of independently forced short mate earlier in games under boundedqueries, not optimize mate delay in already-lost terminal samples.


## 2026-10-28 — Earlier bounded mate onset
Frozen independent oracle tests112positions (sixth-to-third last decisions in28losses), alllegalactions, opponentmatewithin3 afteraction: all112complete, noneplayedpermitthatshortmate. At third-last decisions withdepth5afteraction, all28actionsets complete;27playedactions permitmate. Two have alternatives avoiding onlythat horizon: White15ply22knight3(depth6) alternativesknight1/5; White3ply36bishop7(depth4) alternativebishop8to5. Production comparisons atplayeddepth,LMRoff/on,q0/q4 allcomplete/legalPV: White15exactq0knight5score-1858,LMRq0knight3-1750; bothq4knight5score-1000000. White3allconfigschoosebishop13,q0-1764/q4-1000000. Thus no demonstrated winning save; qextensions already find latermates, and horizon-limited alternatives mustnotbe called escapes indefinitely. Full frozen/source/game/script hashes/options/results/logs retained js-mate-onset.json.gz/js-mate-onset-depth5.json.gz/js-mate-onset-search-comparison.json.gz. No enginechange/newmatch. Stopbackwardmate-delaydrillingthiscorpus; next build a bounded deterministic broader tactical corpus (including wins/draws, notloss-only scorecrossingselection) with independent exactanswers before choosing another mechanism.


## 2026-10-28 — Outcome-inclusive bounded tactical corpus
Sample all32directdrop games at fixed25/50/75/90percent plies,128positions acrossbothsides, including8fromcandidatewins and8fromdraws. Frozenv5 independent matewithin3 oracle20000nodes200ms perposition completesall128actionsets. Fourpositions have provedwinningactions; currentcompetitive100ms findsone inall4. No missedshortmate demonstrated. Fullpositions/game/source/script hashes/results/logs retained js-broad-tactical-corpus.json.gz. These are correlated match snapshots, not fresh strengthholdout; no matewithin3 is not actualdraw/permanentsafety. Added four individually independently rechecked mate fixtures with reference/immutable/competitive legalPV/restoration tests; all389unit tests pass. No engine/SWchange, no newmatch/strengthclaim. Next inspect a specific geometric evaluation mechanism on this outcome-inclusive corpus (e.g. whether current king-escape scoring counts rays hidden by the king's origin), verify exact geometry before any tuning or candidate.


## 2026-10-28 — King escape geometry discrepancy
On128outcome-inclusive snapshots (256kings), compare current-occupancy adjacent non-ownoccupied king squares against masksAfter and independent board rebuild. Three kings overcount one safe square each; all are currently incheck, with a slider ray hidden behind origin square. Cases Black0ply20Whiteking9→12,Black10ply35Blackking1→0,White0ply24Whiteking13→12. No undercounts. Fullpositions/alladjacentcomparisons/hashes retained js-king-escape-geometry.json.gz. This is a specific geometric approximation, not proof of strength or dominant loss cause; existing coefficient14unchanged. Noenginechange/newmatch. Next bounded temporary resulting-occupancy safe-count correction for checked singleking only, preserve current pressure term and malformed/publicpolicies, assess cost/decision effect and independentmate/restoration tests before adoption; avoid broad king-pressure retuning.


## 2026-10-28 — Temporary corrected king-escape scoring
Temporary competitive evaluator checks resulting occupancy for previously-safe adjacent non-ownoccupied king destinations only when singleking is checked. Pressure/coefficient unchanged; multiple-ownking falls back. On all128snapshots, actual depth0 evaluator deltas equal independently measured count correction times14: only3changes (-14/+14/-14), input restored. Equal100ms128caseABBA corrected/base/base/corrected nodes3441344/3595473/3600148/3412767, meancompleteddepth6.250/6.289/6.281/6.242; all4 independently provedmates found eachtrial. Fullcandidate source/results/hashes/log and staticvalidation retained js-king-escape-ablation.json.gz/js-king-escape-static-validation.json. Geometry correction is demonstrated, strengthbenefit is not; prototype has avoidable perking filter/scratch overhead. No adoption/match yet. Next formal optionalfalse implementation with singleking bit-test/conditional scratch, explicit staticgeometry/default/malformed/immutable/19mate tests, fullunit/contract/browser checks and retained cost validation before deciding screen. Avoid coefficientretuning or calling smallsamplegeometry strengthproof.


## 2026-10-28 — Optional resulting king-escape geometry
Formal kingEscapeGeometry:false corrects competitive checked-singleking safe-square occupancy without retuning pressure/coefficient. Bit-test replaces prototype kingfilter and scratch is conditional. Missing/multipleking policy and reference/default behavior preserved. Worker/frozenrunner --king-escape-geometry/confirmation forwarding retained,SWv131.392unit tests pass (plus focused3tests after gzip fixture access adjustment),174portablecases/19independentmates/4desktopmobileworker checks pass. Static128deltas/immutable/default/malformed/restoration verified. Formal100ms128ABBA corrected/base/base/corrected nodes3555615/3565501/3537178/3505346, meanDepth6.273/6.289/6.273/6.258, all4knownmates foundeach. Fullscript/results/inputs/hashes/logs js-king-escape-formal-ablation.json.gz. Geometry correction is demonstrated, cost modest, playing benefit unproven. A single isolated frozen32game100ms screen is warranted to measure this semantic correction against unchanged Fairy; noautomaticpromotion/confirmation, allothernewflags off and fullschedule/settings preserved.


### 2026-10-28 — King escape geometry isolated screen completed

The optional resulting-occupancy king escape correction completed all 32 equal-100ms games: 2 wins, 29 losses, 1 threefold draw (6.25% raw wins; 7.8125% half-draw score). White 0/15/1, Black 2/14/0. JS mean ms White/Black 99.50/99.56; Fairy 92.17/92.88. Requested depth 20, completed min/median/max White 3/6/9, Black 4/6/9. Compared with directdrop, White lost one win; Black gained two and lost one; total wins unchanged. No established strength improvement, promotion, or confirmation; keep kingEscapeGeometry false by default.

Runner 27653 was confirmed inactive before its own frozen resume validated sources and all replays. Full frozen runtime, source/GPL, game bundles, readable reports, both paired comparisons, environment, and lossless logs are preserved under research/data/js-kingescape-r1-fairy-screen-2026-10-28. Both archive parts, whole SHA256 4b725c5058aacc7d4ca1ecfdfff0a9e65a648a5c3d4e1be377599d4cfe233b32, every extracted file's bytes (27), and all 32 bundled games were verified. No experiment remains active. Next seek a distinct demonstrated search mechanism using outcome-inclusive evidence; do not repeat failed option screens or tune correlated agreement counts.


### 2026-10-28 — Defer unused checked-node static evaluation prototype

Inspection found quiescence evaluates checked positions before discarding stand-pat whenever an existing evasion allowance is searched. A temporary search-only copy defers that evaluation, retaining it at exhausted horizons. On all128 outcome-inclusive snapshots, nonreduced depth5 ABBA candidate/base/base/candidate completed with identical scores/actions/1209728 nodes, legal PVs and exact input restoration. Evaluations fell595119 to470958 (20.9%); elapsed4015/4127/4107/3947ms (~3.3% selected timing). This is exact-efficiency evidence, not strength or an excuse for another timing-only match. Full candidate search source, inputs/source/script hashes, results and log retained losslessly in js-defer-checked-eval-diagnostic.json.gz with diagnose-js-defer-checked-eval.js. No repository engine adoption, default change, SW change, or game screen. Next focused generic tests must verify skipped evaluations only when unused, exact exhausted-horizon behavior, cache/budget/restoration and oracle equivalence before considering adoption. Reject any strength claim from timing alone.


### 2026-10-28 — Checked-node evaluation deferral correctness validation

The unchanged temporary search prototype passes all392 repository unit tests through a loader redirecting only src/search.js, including exact graph/tic-tac-toe/reversible/history/rule-policy and19independentmate coverage. Two additional focused generic tests pass: checked stand-pat is skipped only when existing q/evasion allowances search replies; exhausted allowances still evaluate; ordinary nodes evaluate unchanged; evaluation/quiescence cache options, node caps, mutable/immutable restoration and baseline scores/actions/PVs match. Full focused test source, import loader, candidate search source, logs and hashes retained in js-defer-checked-eval-validation.json.gz. This validates the demonstrated unused-evaluation mechanism but does not establish strength. Repository engine still unchanged; no match, promotion or SW change. Next adopt the exact deferral only after current source review, add retained focused coverage to repository, and run portable/browser checks with SW bump; do not launch another timing-only strength screen.


### 2026-10-28 — Adopt exact checked-node static evaluation deferral

Quiescence now computes danger first and skips static evaluation only when the checked/threatened node searches replies within an existing allowance. Exhausted horizons still evaluate normally; terminal handling, legal actions, q/evasion budgets, scores and public options are unchanged. This avoids 124161 unused evaluations (20.9%) in the retained128position depth5 diagnostic, whose scores/actions/nodes/PVs matched. It is an efficiency improvement, not established playing strength; no match is justified on timing alone. Two focused retained tests cover evaluated exhausted horizons, skipped unused values, ordinary evaluations, cache options, node budgets and mutable/immutable restoration. All394 unit tests,174 portable cases,19 independent mate fixtures and4desktop/mobile real-worker checks pass. SWv132. Full validation logs retained in js-defer-checked-eval-adoption-validation.json.gz. No active experiment. Next seek substantive outcome-inclusive decision evidence rather than repeating failed screens.


### 2026-10-28 — Outcome-inclusive independent mate-within-five audit

Extended the deterministic128-position all-outcome corpus from matewithin3 to matewithin5 without increasing its20000-node/200ms per-position oracle caps. Frozen independent rules completed every action set in128/128 positions;11 positions have proved winning actions. Current100ms search chose a matewithin5 action in10. The remaining Black13ply38 selected bishopdrop5 rather than the unique matewithin5 knight8to6, but its selected bishopdrop is independently proved matewithin7 (19389nodes, samecaps). Thus this audit demonstrates no missed winning choice and does not justify mate-distance tuning or another strength screen. Full positions, game/source/script hashes, every answer, production results and follow-up source/log retained losslessly in js-broad-mate-five.json.gz with diagnose-js-broad-mate-five.js. No engine change, match or strength claim. Next use a distinct tactical criterion (e.g. independent bounded material outcomes with explicit reserve ownership) rather than continuing mate-delay probes or refitting failed heuristic families.


### 2026-10-28 — Independent bounded board/reserve material audit

All128 outcome-inclusive snapshots received independent frozen-rule exhaustive3ply material minimax with unchanged20000nodes/200ms caps perposition. Board and actual reserve ownership use R500/B320/N300, deployment-neutral; capture-bank transfers/overflow follow frozen rules, without mobility/exposure/deployment bonuses.126 complete actionsets,2 incomplete retained/excluded from gap claims.29 complete positions have >=300 finite material-only gaps between the100ms production choice and shallow material best. Several such choices already lead to proved/production mate scores: this is a diagnostic objective/horizon mismatch, not evidence for raising material coefficients, forcing captures, or a tactical bug. Full positions/all answers/legalPVrestorationchecks/productionsearches/sourcegameinputscript hashes/log retained in js-broad-material.json.gz with diagnose-js-broad-material.js. No engine change, match or strength claim. Next at most three neutral-score cases White1ply9,White14ply13,White9ply15 can receive matched independent material horizon comparisons under the same caps to test whether these are temporary sacrifices; retain incompletes and stop if no actionable mechanism. Do not promote the shallow material objective to a strength oracle.


### 2026-10-28 — Material horizon follow-up stopped at caps

The three preselected neutral-score cases White1ply9,White14ply13,White9ply15 were examined by the same frozen independent material objective at5plies, unchanged20000-node/200ms caps. All three reached the node cap before completing their action sets; best/chosen material gaps remain null. No deeper conclusion, cap increase, evaluator change or strength screen is justified. Full partial answers/positions/hashes/log retained in js-material-horizon-five.json.gz with diagnose-js-material-horizon-five.js. Stop this material-horizon family. Next build a small preregistered deterministic random-legal-position tactical set on the shared rules, with seeds outside screen/confirmation schedules and fixed independent-oracle caps, to seek a fresh reproducible mechanism rather than refitting completed-game losses. No engine change or active experiment.


### 2026-10-28 — Preregistered random-legal tactical audit

Generated exactly32 uniform-random legal paths on shared quiet6slotcapturebank rules, initial seed20263001 and fixed8/16/24/32ply targets repeated8times, without score/outcome selection or replacing terminal attempts. No path terminated early. Independent frozen matewithin5 oracle completed all32 actionsets within20000nodes/200ms each;3positions have proved winning actions and current100ms search finds all3. Full initial/finalPRNG state, transcript/positions/options/sourceinputscript hashes/answers/searches/logs retained in js-random-tactics.json.gz with build-js-random-tactics.js. This synthetic sample reveals no missed win and is not playing strength evidence; no new tests or heuristic justified. No engine change/match. Stop expanding mate-only audits without a demonstrated failure. Next inspect exact quiescence transposition reuse (existing cacheQuiescence option, currently off), since quiescence dominates expanded nodes; bounded outcome-inclusive fixed-depth score/legalPV/cost comparisons before any adoption or screen, not a new heuristic combination.


### 2026-10-28 — Existing quiescence cache rejected on measured cost

Bounded128-outcome-inclusive nonreduced depth5 ABBA cacheQuiescence on/off/off/on completed every query; all scores/actions/nodes perconfiguration/legalPVs/inputrestoration verified. Q-cache nodes1182342 versus1209728 (2.26% fewer), but elapsed7218/3985/3971/7143ms (~80% slower). Total cachehits38004vs16828 and tablecutoffs21793vs11318 do not offset history-sensitive key/storage costs. Summed process heap deltas are GC-sensitive observations, not retained/peak memory claims. Full inputs/results/source/script hashes/log in js-quiescence-cache-ablation.json.gz with ablate-js-quiescence-cache.js. Reject enabling this existing option; defaultfalse unchanged, no new match. Next inspect whether history-independent best-action hints at q nodes could reuse transpositions purely for legal move ordering, with no score-bound reuse/pruning and bounded storage; prototype only if opportunity/correctness/cost justify it. Do not repeat q-cache screens or weaken history keys.


### 2026-10-28 — Quiescence ordering-only hints rejected

Temporary bounded q-node best-action hints use history-independent position keys only to promote an action already present in the legal tactical/evasion list; no bound reuse/pruning/history weakening.128outcomeinclusive fixeddepth5/nonreduced ABBA all complete, scores/actions/legalPVs/inputrestoration identical. Candidate/base/base/candidate4031/4006/4000/3967ms; nodes1182369/1209728/1209728/1182369,157383legal hint hits and max10093stored hints in a single query.2.26%fewer nodes gives no clear elapsed benefit. Reject adoption or screen; stop this q-cache/hint family rather than repeatedly optimizing small correlated timing differences. Full candidate search source/results/inputsourcehashes/logs retained in js-quiescence-hints-diagnostic.json.gz with ablate-js-quiescence-hints.js (purpose metadata clarified after run, algorithm unchanged). No engine/default/SW change or active experiment. Next inspect concrete nonking material-defense reductions on the fresh32synthetic positions using bounded exact-versus-selective matched horizons before choosing any guard; do not repeat broad king guards or infer defects from differing horizons.


### 2026-10-28 — Matched reductions audit on fresh synthetic positions

All32 preregistered random-legal positions were searched at matcheddepth6 q4checks/evasion2 with LMRoff/on,100000nodes/500ms perquery.60/64 queries completed, giving30complete pairs. Every complete pair chose the same action; only case11 differs in score by14 (-1180 exact versus-1166 selective). LegalPVreplays/inputrestoration pass and incomplete queries are retained/excluded. This gives no demonstrated nonking material-defense reduction failure and justifies no new guard, disabled LMR or strengthscreen. Full positions/results/sourceinputscript hashes/log in js-random-reductions.json.gz with diagnose-js-random-reductions.js. Stop this reduction-guard path absent new concrete evidence. No engine change/match. Next inspect bounded pinned-opponent continuations on preregistered fresh positions with fullhistory/legalparity, seeking a concrete tactical refutation rather than more self-referential heuristic agreement; equal budgets and all attempts retained, not a win-rate screen.


### 2026-10-28 — Pinned opponent continuations on fresh positions

All32 preregistered synthetic positions received JS100ms root analysis, pinned unchanged Fairy100ms root analysis and Fairy100ms after the JS choice. Full UCI history, legal parity at both queried positions, legal PV replay and root restoration verified.26root actions agree. Four of six differences preserve winning continuations/mate choices; case11 JS-1185 versus Fairyroot-1684 and opponent mate9 afterJS is already materially lost, not a proved save; case29 near-balanced JS-296 versus Fairyroot-384/afterJS opponent+529 has the same first reply king7to6 already predicted by JS. These root/child queries differ in horizon and are not refutation proofs, matched-depth evaluations, games or strength evidence. No demonstrated tactical correction/candidate justified. Exact runtime/source/GPL/harness/input/results/allUCI/environment/logs retained in research/data/js-random-opponent-diagnostic-2026-10-28; archive wholeSHA25678d4976b26010322c911071e353de77f208f92af0b4930cb630647d51b2ff7eb, every18filebytes and32diagnosticpositions verified (0games). Script diagnose-js-random-opponent.js retained. No active experiment or source change. Next inspect whether conservative exact static bounds can avoid expensive mobility evaluation at stand-pat cutoffs; first measure opportunity without changing decisions and prove bounds under all policies before any candidate. Avoid more loss/synthetic-case horizon drilling without a concrete failure.


### 2026-10-28 — Conservative lazy-mobility bound opportunity

Instrumentation only, no evaluation skipping or decision changes: bound the unknown opposite-turn legal count by sum of per-piece king8/knight8/bishop6/rook6 destination maxima plus emptySquares*distinctvalidreserveTypes. Actual turn legal count is already cached in node facts. Policies only remove actions. Material/check/positional terms are exact; nonplay/unknownpieces/reserve-threat mode fall back.440 nonterminal static player checks across the128corpus plus all142portable rule snapshots satisfy bounds;84nonplay fallbacks retained. During128nonreduced depth5 searches all1209728nodes remain unchanged; every402112measured new safe-q static value lies within bounds, and274019(68.1%) already imply the stand-pat cutoff. Instrumented elapsed time is deliberately not performance evidence. Full temporary bot/search source, positions/staticchecks/results/hashes/log retained in js-evaluation-bounds-opportunity.json.gz with diagnose-js-evaluation-bounds.js. No engine adoption, pruning option, match or strength claim. Next prototype optional generic adapter evaluationBounds at safe stand-pat nodes only, returning correct one-sided bounds and never caching as exact; reuse exact base work on fallthrough. Require independent graph/bound/cache/history/malformed/all36policy tests and fixed-depth score/PV/cost comparison before adoption. This is exact lazy evaluation, not heuristic futility pruning.


### 2026-10-28 — Lazy static bound prototype rejected on cost

Temporary generic adapter bounds cut safe-q stand-pat only with a valid one-sided bound, never write those values to the exact static cache, and reuse exact base evaluation on fallthrough.128outcomeinclusive depth5 nonreduced ABBA all complete and preserve every score/action/legalPV/inputrestoration. Candidate/base/base/candidate3936/3954/3938/3878ms, nodes1219742/1209728/1209728/1219742. Evaluation calls200705vs470958,430988boundcutoffs, but0.83%more nodes and no compelling elapsed benefit (~1%selected). Reject adoption or strengthscreen; generic hook adoption tests are not claimed for a rejected prototype. Full temporary bot/search source/results/hashes/logs in js-lazy-evaluation-diagnostic.json.gz and ablate-js-lazy-evaluation.js. No engine/default/SW change. Stop lazy-bound family absent new evidence. Next inspect whether history move ordering aliases different moving piece types under the current color/from/to key in capture-bank games; measure conflicting learned history hits without changing decisions before considering an adapter-specific history key. This is ordering research, not a rule/cache-identity bug.


### 2026-10-28 — Moving-piece history alias diagnostic (rejected)

Instrumented 128 outcome-inclusive positions at nonreduced depth 5 without changing decisions: 1,209,728 nodes, 39,302 history learns and 544,279 learned-history uses. Of these, 4,646 used a key learned only by other moving piece types, across 70 positions; 5,135 had mixed-type learning. This concerns ordering heuristics, not rule or transposition identity.

A temporary adapter-specific moving-piece history key retained existing action/TT/killer identity. On/off/off/on ABBA completed all 128 positions per pass: 4001/3929/3904/3944 ms and 1,210,451/1,209,728/1,209,728/1,210,451 nodes. Scores, legal PVs and input restoration were preserved. The added distinction did not improve measured cost; rejected without adoption or a strength screen. Full candidate sources, inputs, hashes, results and logs are retained losslessly in js-history-alias.json.gz and js-typed-history-ablation.json.gz with their scripts. Production remains SWv132. Stop this history-key family absent new evidence.


### 2026-10-28 — Cutoff ordering rank instrumentation

Measured all128 outcome-inclusive positions at nonreduced depth5 with unchanged scores/actions and1,209,728nodes. Normal-node nonchecking captures cut off first in97.9% of46,607 capture cutoffs; checking captures98.8% of14,727. Nonchecking drops75.5% of20,983 (mean rank1.76), quiet checks68.8% of5,455 (mean1.68), ordinary quiet moves80.1% of12,864 (mean1.54). At ordinary q-nodes quiet checks cut off first43.4% of6,661 (mean1.84); capture cutoffs were89.0% nonchecking and98.0% checking. Q-evasion nonchecking drop cutoffs first72.2% of3,760 (mean1.52).

These are conditional distributions among action cutoffs, excluding standpat/table cutoffs, roots and noncutoff nodes. They do not measure move failure rates, missed tactics or strength. Check classification uses extra public transitions; times are not performance. No candidate is justified by aggregate ranks alone. Full inputs, source/script hashes, temporary search source, results and log are losslessly retained in js-cutoff-ranks.json.gz and diagnose-js-cutoff-ranks.js. Production unchanged. Next measure bounded per-category tried moves and child-node cost before cutoff, so apparent late-drop/check opportunities have a denominator and cost rather than tuning from conditional ranks.


### 2026-10-28 — Tried-action denominators and inclusive child cost

All128 outcome-inclusive depth5 nonreduced queries again preserve scores/actions/legal PV/restoration and1,209,728nodes. Normal nonchecking drops:262,387 tried,20,983 cutoffs(8.0%),6.54 mean inclusive child nodes. Ordinary quiet moves177,467/12,864(7.2%),5.70nodes; quiet checks29,199/5,455(18.7%),9.16nodes. Normal captures cut off66.6% nonchecking and66.0% checking. Ordinary q quiet checks146,324/6,661(4.6%),3.53nodes versus nonchecking captures120,128/29,539(24.6%),1.91nodes. These are observed conditional searches, not interchangeable moves or permission to omit checks/drops. Inclusive child counts overlap ancestor edges and must not be summed as a partition of total work. Extra classification transitions make instrumented timing unsuitable for performance claims.

No ordering candidate is justified by these aggregate rates; preserve existing ordering and tactical policy. Full temporary search source, inputs, hashes, results and log published in js-cutoff-costs.json.gz with diagnose-js-cutoff-costs.js. Stop aggregate category tuning. Next inspect exact root equality tie-resolution re-search cost without removing equality verification, full history or tie semantics; instrument bounded workload before proposing reuse.


### 2026-10-28 — Root equality-resolution cost and necessity

Unchanged bounded128-position depth5 nonreduced instrumentation compared no-random tie selection with deterministic random selection(seed20263002 reset per root). No-random completes128/128 at1,209,728nodes:9 equality re-searches,28,788nodes, all9 original equality bounds resolve lower. Random completes126/128, retaining2 depth4 results stopped at unchanged100,000nodecap:1,669,322 totalnodes,582 equality re-searches/496,589nodes;238 remain equal and344 resolve lower. Thus skipping equality verification would admit many false ties. No proof that the necessary work can be removed; preserve repetition and randomized tie semantics. These modes are not strength comparisons or production match results.

Every instrumented query independently matches current source baseline score/action/nodes/completedDepth/PV, including incomplete cases. Initial harness assertion assuming all queries complete failed; full failure log retained, assertion removed rather than raising budgets. Full temporary source, all inputs/results/baseline comparisons/hashes/logs are losslessly retained in js-root-tie-cost.json.gz and diagnose-js-root-tie-cost.js. No engine change/screen. Stop equality shortcut proposals without a bound proof. Next consolidate the recent rejected mechanisms into a bounded research decision before launching further probes, to avoid endless category/horizon refinements without independent decision evidence.


### 2026-10-28 — Research consolidation before further probes

Consolidated recent rejected families, unchanged strength results, conditional-ordering limitations and required tie verification in research/competitive-engine-v1/research-decision-2026-10-28.md. No new engine change, diagnostic run or match. Next selected measurement concerns nonking geometric defenders that cannot legally recapture, not king-escape geometry or coefficient tuning. Use both existing128 outcome-inclusive and32 preregistered random snapshots, 20,000transitions/200ms per snapshot; retain all incomplete/malformed/terminal attempts and actual capture-bank policies. Establish a concrete discrepancy before any optional candidate. The12%/45% exposure heuristic is an approximation, not a proven bug. No strength claim or confirmation justified.


### 2026-10-28 — Independent legal-recapture geometry audit

Preregistered128 outcome-inclusive plus32 random snapshots all160 complete under20,000applied-transition/200ms caps, no skipped terminal/malformed roots. Among228 attacked geometrically defended nonking targets,78 have no legal enemy capture. Frozen rules generate183 legal capture branches,4 terminal;32 nonterminal branches across24 distinct targets have no legal same-square recapture,11 branches with enemy actually to move. Other branches use an explicitly hypothetical enemy turn and are not immediate threats. Current/frozen legal sets agree at every queried root/child; caller inputs restored.

This demonstrates that geometric defense and legal recapture differ, not that the existing12%/45% exposure heuristic is a rule bug or that increasing penalties improves play. Full positions, actions, answers, input/source/script hashes and log published in js-legal-recaptures.json.gz with diagnose-js-legal-recaptures.js. No evaluator or engine changes, match or strength claim. Next classify the32 branches by original/resulting geometric defenders and independent king-safety legality, distinguishing pinned nonking defenders from unsafe king recaptures or changed occupancy. Establish mechanism before any optional evaluator candidate.


### 2026-10-28 — Why geometric defenders cannot recapture

All32 retained discrepancy branches complete under unchanged20,000transition/200ms caps. Frozen scanning attacker origins agree with current masks; independent board simulations agree on king safety and legal lists exclude every purported recapture.30 branches have only an unsafe king defender; one has both an unsafe king and a pinned bishop, one has a bishop unable to resolve the capture's check. No branch loses all geometric defenders through occupancy changes. Actual enemy-turn subset:10king-only and1mixed.

Concrete mixed case black__20262001__3:42: Black bishop6 geometrically defended by bishop1/king3. White10to6 is legal; bishop1to6 exposes its king and king3to6 is unsafe. The other nonking-only case white__20262001__6:30 is hypothetical enemy turn, bishop14to4 fails to resolve check after0to4. This narrows the mechanism and does not show a winning save or justify changing coefficients. Full sources/positions/actions/reasons/hashes/log retained in js-recapture-mechanisms.json.gz and diagnose-js-recapture-mechanisms.js. No engine change or match. Next, only a bounded temporary static legal-defense evaluator comparison on the existing160 snapshots is justified: retain12%/45% values, compare hypothetical legal capture/recapture classification with independent frozen rules, count work and static deltas before considering search/adoption. Preserve malformed/public policies and reject on excessive cost.


### 2026-10-28 — Temporary static legal-defense exposure comparison

A temporary evaluator changes only whether an attacked geometrically defended nonking qualifies for the existing12% rather than45% exposure discount. The geometric defended bonus and other terms remain unchanged. It uses current legal enemy captures and legal recaptures, with terminal/nonplay/malformed/other-experiment fallback; no engine adoption. All160 static queries complete within20,000transition/200ms caps and preserve caller inputs.24 static values change, and every delta exactly matches the independent frozen audit's classification and unchanged coefficients.

Static-only ABBA corrected/base/base/corrected:5.14/1.82/1.51/3.37ms for160 calls; corrected passes apply174 transitions and generate346 legal lists. These tiny timings include JIT/GC effects and are not a search/strength benchmark; they warn of substantial per-evaluation overhead. Full temporary bot source, inputs, source/script hashes, values/work counters and log retained in js-legal-defense-static.json.gz and diagnose-js-legal-defense-static.js. Next at most one bounded fixed-depth search-cost comparison, retaining incomplete attempts and legal PV/restoration; reject costly direct simulation before any adoption or match. No strength screen is justified by static geometry alone.


### 2026-10-28 — Legal-defense search-cost prototype rejected

The single preregistered160-case fixed-depth4 nonreduced ABBA completes every query under100,000nodes/200ms plus20,000defense-transition/200ms helper caps, no cap errors. Corrected/base/base/corrected:2711/1625/1483/2620ms, nodes519,697/514,676/514,676/519,697. Candidate performs129,236 extra defense transitions and289,792 legal generations per pass; roughly71% greater elapsed cost for this bounded workload. Seven root actions differ, as expected for a changed evaluator; neither these differences nor independent static classification establish better decisions. Legal PV/input restoration pass throughout.

Reject direct legal-simulation exposure evaluator adoption and any strength screen. Full candidate source, inputs/results/counters/source and script hashes/log retained losslessly in js-legal-defense-ablation.json.gz and ablate-js-legal-defense.js. Production remains unchanged SWv132. Stop this direct-simulation family; do not blindly substitute a cheaper approximation or retune12%/45% coefficients. A distinct candidate needs a demonstrated decision/search mechanism and bounded independent evidence before another option screen. No active experiment or pending adoption.


### 2026-10-28 — Distinct root tie-priority proof of mechanism

The earlier audit forbids blindly skipping equal fail-low bounds. A different policy can prove an action irrelevant: fix a strict random priority over root actions independently of scores, prefer score then repetition then priority, and full-window verify equality only if that action could replace the selected one. An equal upper bound with worse repetition/priority cannot win even if exact. A uniform permutation selects uniformly among the true best minimum-repetition subset. This preserves random tie distribution under ideal uniform shuffling, but changes legacy reservoir seeded trajectories and RNG consumption; it would require an explicit optional policy and newly frozen settings, never silent replacement.

Temporary explicit-priority generic prototype exhausts720 permutations of a six-action graph with3 true equal optima and2 false equality traps:2,880 exact queries across cache/PVS/iterative-aspiration configurations plus720 repetition-preference queries pass. Uniform counts240/240/240. One illustrative priority order uses8nodes/0equality re-searches versus legacy18/4; this tiny graph is a correctness mechanism, not a performance or strength benchmark. Every potential tie winner remains verified. Full prototype search source, proof, all results/hashes/logs and initial harness identity-mismatch failure retained in js-root-tie-priority-proof.json.gz and prove-js-root-tie-priority.js. Harness added explicit graph actionKey identity; algorithm unchanged. Production validation/RNG generation/worker/cancellation coverage not implemented, no adoption or match.

Next bounded generic randomized-DAG exhaustive score/priority/repetition oracle, mutable restoration/budget/default/MultiPV checks on the temporary policy before any Schness cost diagnostic. Distinguish proved fixed-priority exclusion from the rejected unconditional equality shortcut. No production changes.


### 2026-10-28 — Root fixed-priority independent DAG validation

Temporary explicit-priority policy passes3,360 independent exhaustive score/action comparisons on48 deterministic random DAGs(seed20263003), depth1–5, immutable/reversible adapters, extra turns, transpositions and depth/path-sensitive terminal scores. Seven cache/PVS/aspiration/history configurations compare exact minimax then minimum repetition then fixed priority.288 default-option and96 MultiPV results match baseline structurally;384 node-cap checks and96 injected-evaluation exception checks preserve legal results/input restoration. All tested potential winners remain verified. This is bounded generic evidence, not exhaustive support for every adapter/policy.

Full graphs/results/candidate source/source and script hashes/log retained in js-root-tie-priority-validation.json.gz and validate-js-root-tie-priority.js. No production changes or RNG policy validation/worker integration. Next one bounded160-position fixed-depth5 nonreduced ABBA cost comparison using a complete independently shuffled priority per root and seeded legacy random mode; all incomplete attempts retained. Scores must match at jointly completed horizons, legal PV/restoration exact; seeded tie choices may differ by design. A uniform-priority policy would require an explicit optional setting and newly frozen manifest before any playing screen. No strength claim.


### 2026-10-28 — Fixed root tie-priority bounded Schness cost

Single preregistered160-position depth5 nonreduced ABBA priority/base/base/priority:5268/5923/5891/5183ms, nodes1,640,177/1,881,650/1,882,810/1,642,341, root equality re-searches209/710/710/209.156/160 complete in every pass under unchanged100,000nodes/200ms; all incomplete results retained. All156 jointly completed depth5 scores agree;14 selected tied root actions differ intentionally. Legal PV/input restoration pass. Roughly11.5% lower elapsed work on this workload is not a playing-strength result. Priority generated once per root by Fisher–Yates(seed20263004 reset), fixed across iterations/retries; legacy reservoir separately starts the same seed but consumes it differently.

Full temporary source, priority lists/positions/settings/results/hash/log retained in js-root-tie-priority-ablation.json.gz and ablate-js-root-tie-priority.js. No adoption or game screen. Next bounded equal100ms160-position ABBA with production selective settings and retained independent tactical answers, reporting all attempts/depth/mate findings without treating correlated score/action agreement as truth. Only then decide whether a formal optional random-priority policy is worth integrating; defaults and existing seed trajectories remain unchanged.


### 2026-10-28 — Fixed root tie-priority equal100ms diagnostic

All160 positions per ABBA pass use requested20, LMRtrue/q4checks/evasion2/cacheEvaltrue/cacheQfalse/dropsfalse/reducePVtrue, fixed root priority versus seeded legacy reservoir. Mean completed depths6.250/6.125/6.100/6.24375; nodes4,688,225/4,739,763/4,763,293/4,679,119; equality re-searches270/824/828/270. All legal PV/input restoration checks pass. Of14 positions with previously independently proved mate5 choices, selected-action membership is13/11/11/13. Every nonmember selected action also has a selective mate score; nonmembership does not establish a missed win, and no additional mate-delay drilling is justified. These measurements establish neither strength nor winning saves.

Full temporary source/settings/priorities/positions/hashes/results/log retained in js-root-tie-priority-timed.json.gz and ablate-js-root-tie-priority-timed.js. Fixed-depth exact-cost and generic-oracle evidence justify formalizing only an optional default-off tie policy for reproducible research; no game screen or production promotion is justified by this diagnostic. Next formal rootTiePriority:false, once-per-root Fisher–Yates priority using provided RNG(or Math.random only for explicitly enabled unseeded policy), validate samples/boolean, preserve default/MultiPV/root-bound/repetition/cancellation semantics. Keep new seeded trajectories explicit in worker/frozen settings/confirmation and test them before any screen decision.


### 2026-10-28 — Formal optional fixed root tie priority

Implemented validated rootTiePriority:false with once-per-root Fisher–Yates priorities, potential-winner full verification, unchanged score/repetition preference and default reservoir trajectories. Explicitly enabled unseeded callers use Math.random; seeded research uses its recorded RNG. MultiPV stays on legacy policy. Worker, --root-tie-priority frozen manifest and confirmation forwarding retain the flag. SWv133.397unit tests including all19independentmates with the option enabled,174portable cases and4desktop/mobile worker checks pass. Focused tests exhaust720uniform permutations, false-bound traps, repetition, defaults/MultiPV, invalid RNG/unseeded operation, caps and mutable exception restoration; benchmark tests verify the recorded flag.

Full curated source/hash and validation logs are in js-root-tie-priority-adoption-validation.json.gz. No match or strength promotion. Formal shuffle starts from the engine's ordered root actions, so a fixed seed may differ from the prototype's externally supplied legal-list shuffle even though both are uniform policies. Formal runtime needs its own bounded fixed-depth/equal100ms retained diagnostics before any screen decision; do not attribute prototype results to this source. Remote SW change is version-only, preserving its existing shell/UI entries. No active experiment.


### 2026-10-28 — Formal root tie-priority diagnostics; no screen justified

One formal160-case fixed-depth5 nonreduced ABBA:5341/5885/5947/5286ms, nodes1,686,308/1,882,023/1,881,461/1,687,488, equality re-searches261/710/710/261.157/156/156/158 complete under100,000nodes/200ms; all156 jointly completed exact scores agree,14 tie actions differ, all incomplete results retained. About10% elapsed saving is workload-specific.

Formal equal100ms160-case ABBA, requested20/LMRtrue/q4checks/evasion2/cacheEvaltrue/cacheQfalse/dropsfalse/reducePVtrue: completed-depth means6.2125/6.10625/6.10625/6.2125; nodes4,739,039/4,762,625/4,723,275/4,673,770; re-searches327/825/824/329. Known independently proved mate5-set membership9/11/11/9. Nonmembers all have selective mate scores, so this is not proof of missed wins or inferior play; it provides no positive independent decision evidence for a screen. Formal and external-priority prototype seeded trajectories differ as documented. Do not tune shuffle order or seed on this corpus to recover a favorable count.

Keep rootTiePriority off by default; no game screen/promotion/strength claim. Stop this family absent distinct independent evidence, including further mate-delay/correlated-set drilling. Full formal source/settings/positions/hashes/results/logs are losslessly retained in js-root-tie-priority-formal.json.gz and js-root-tie-priority-formal-timed.json.gz with both scripts. Legal PV/input restoration pass throughout.397unit/174portable/19mate/4browser prior checks remain valid; no engine changes this diagnostic. Next inspect a distinct demonstrated mechanism before launching another probe, not another seed or ordering variation.


### 2026-10-28 — Distinct compulsory quiet-move stand-pat mechanism

Current qsearch may stand pat at a nonchecked node with positive remaining q budget even when exactly one legal action exists and that action is excluded from captures/checks. A pass is not a legal alternative. A tiny independent generic graph demonstrates the horizon mechanism: q1 chooses safe0 while exhaustive depth2 finds forced100 through the opponent's sole quiet reply. This is a known stand-pat heuristic limitation, not a rule/identity bug or an actual Schness missed-win proof.

Unchanged160-position depth4 nonreduced instrumentation completes all queries at514,676nodes, with every score/action/node count matching the preceding baseline. It sees1,415 such q-node occurrences across109roots; retains the first12 unique full positions in deterministic traversal order without score/outcome selection. Legal PV/input restoration pass. Full temporary search source/inputs/counters/graph/hashes/log published in js-forced-quiet-audit.json.gz with diagnose-js-forced-quiet.js. No production changes or game screen.

Next bounded temporary policy: with positive remainingQ and exactly one legal action, search that compulsory action without stand-pat, consuming existing q budget. Apply the principle to sole noisy actions too, not a tuned quiet-only subset; classify cost separately. At zero q budget preserve existing evaluation/evasion behavior, no extra extension/pruning/budget. Generic forced-move/exhausted-boundary/cache/budget/restoration/oracle tests and bounded160-case cost required before any formal optional candidate or match. Stop if no useful decision evidence/cost case emerges.


### 2026-10-28 — Temporary compulsory-action quiescence policy; no adoption

A temporary search treats every positive-Q sole legal action as compulsory: bypass stand-pat, search that action, consume existing Q. This includes noisy actions, not a selected quiet subset. Zero-Q evaluation/evasion behavior stays unchanged; no extra extension or budget. Generic forced-move/exhausted-boundary/noisy/quiet/cache/immutable/reversible/cap checks pass96 queries;160 deterministic forced-chain exhaustive score queries and160 leaf-exception restoration checks pass. This is a tactical heuristic policy change, not an exact optimization or a rule fix.

One160-case depth4 nonreduced ABBA,100000nodes/200ms:1706/1651/1543/1517ms; nodes524647/514676/514676/524647; all640 queries complete, legal PV/input restoration pass. Six root actions and six scores differ; these are not independent strength findings. Roughly1.9% more nodes and mixed elapsed results provide no clear cost benefit. No production change, formal option, or game screen. Full candidate source, generic validation source/logs, inputs, settings, hashes and all results retained in js-compulsory-q-ablation.json.gz with ablate-js-compulsory-q.js.

Next at most one bounded independent classification of the six changed root decisions using the already frozen mate5 oracle and unchanged20000node/200ms caps; retain incomplete/nonwinning answers. This can reject an apparent tactical gain; membership in a short-mate set is not a playing-strength oracle or a reason to tune Q on this corpus. Stop if no actionable independently proved difference; no repeated horizon escalation or timing-only screen. Production remains SWv133 with all experimental policies off by default and prior397unit/174portable/19mate/4browser checks.


### 2026-10-28 — Compulsory-Q independent classification; stop family

All six changed depth4 decisions match identical positions with already complete frozen-rule mate5 answers under original20000node/200ms caps. Reused those answers instead of launching redundant searches: two candidate-only short-mate memberships, one both, three neither. Black13baseline bishop5 was already independently proved mate7; short-mate absence does not prove a lost game or missed win. Thus no demonstrated winning save, no strength conclusion and no justification to formalize or screen this temporary policy from this evidence. The prior cost test added1.9% nodes with mixed timings.

Full exact positions, both decisions/PVs, complete independent answers and input/script hashes retained in js-compulsory-q-classification.json.gz with classify-js-compulsory-q.js. Zero new search queries; no cap/horizon escalation. Stop compulsory-Q/mate-delay refinement on this corpus. Production SWv133 unchanged, optional policies off. No active experiment/pending engine adoption. Next inspect a distinct falsifiable mechanism in current code and record a bounded preregistered question before another probe; do not recycle rejected policy families or start a timing-only screen.


### 2026-10-28 — Research reset: preregister finite-subgame outcomes

Reviewed current bot evaluation/search and exhausted-family decisions. No new candidate or probe is justified by that inspection. Preregistered a different independent diagnostic in three-piece-retrograde-plan-2026-10-28.md: closed two-kings/one-rook board-plus-bank graph, at most14400 enumerated candidates, hard20000state/200000edge/10second construction caps. No construction or search comparison run yet. Retain exclusions/closure failures/caps. Complete graph and checked win/loss certificates plus a verified nonlosing repetition strategy are required before any outcome claim; earlier-history roots are explicitly outside scope and no production cache reuse is allowed. This targets outcome-changing mistakes rather than short-mate delay or correlated score agreement. Later sample/comparison requires separate preregistration; no automatic screen/adoption. Production remains unchanged.


### 2026-10-28 — Complete finite three-piece graph and certificates

Preregistered construction completes14,400 candidate attempts:6,784 excluded for adjacent kings or previous-side check;7,616 retained states,37,776 legal edges,124ms construction, all within unchanged20000state/200000edge/10second caps. Closed two-kings/one-rook board/bank graph has80 terminal checkmates and72 terminal stalemates. Retrograde certificates classify3,772 white wins,3,772 black wins and72 draws; all draws are terminal, no residual nonterminal cycle classification needed. Winner moves have a decreasing-rank successor and every loser response decreases the same winning rank. Fresh current-key-once histories therefore cannot repeat along a winning certificate; earlier histories remain excluded.

Separate verifier rebuilds current legal transitions and checks all7,616 certificates/37,776 edges, terminal agreement and7,616 explicit threefold controls. No search or game comparison yet. An initial evidence writer used the wrong frozen mask filename after computation; retained error log, corrected filename only and repeated unchanged construction/caps. Full graph/exclusions/certificates/positions/frozen+current sources/verification/logs retained in three-piece-retrograde-bundle.json.gz, decompressed9,885,203bytes SHA2566b7e13803b8deaf53def7b01bb584fa39a044703a8b3ede2b86640b8f2aa0a5b.

Next separately preregistered32 deterministic stratified nonterminal100ms comparisons plus8 terminal controls are specified in three-piece-search-plan-2026-10-28.md. Selection uses graph indices and solved outcome/board-bank/side strata before any search, never score tuning. A fully preserving comparison ends this subgame family; outcome-changing errors require diagnosis. No production tablebase/cache use, arbitrary-history claim, strength claim, candidate adoption or match. Production unchanged; no active runner.


### 2026-10-28 — Preregistered finite-subgame search preserves every winning outcome

Completed the fixed32-root stratified comparison exactly once at100ms/request20/LMRtrue/q4checks/evasion2, all experimental flags off/no RNG, plus8 no-search terminal stalemate controls. All16 solved-winning roots choose a successor with the same certified winner; all16 losing roots have no certified save. Zero outcome-changing errors.1,391,143nodes, mean completed depth9.4375. Every PV replays under frozen/current rules and every input is restored. These synthetic fresh-history outcomes are not game wins or a strength estimate. No candidate, engine change or screen is justified. As preregistered, stop this subgame family without expanding material, samples, horizons or seeds.

Full selected indices/strata/positions/options/answers/source snapshots/hashes/log preserved in three-piece-search-comparison.json.gz with compare-three-piece-search.js, decompressed193457bytes SHA256e62f5d7c82301c5c1146105b7b3d71d5324f3aff0936734158c977b672378186. Runner exit0 confirmed. No active experiment or pending adoption; production SWv133 unchanged with prior397unit/174portable/19mate/4browser validation. Next research requires a distinct concrete mechanism before any probe; do not turn a successful negative diagnostic into another tuning corpus.


### 2026-10-28 — Preregister normal hint depth-overwrite measurement

Code review identifies an unmeasured ordering mechanism: existing normal-search board hints store an action but no depth, so a shallow completed visit can replace a deeper hint. This is ordering, not score-cache/history invalidity; it is distinct from rejected added q hints. No candidate or claim that a deeper hint is better. Published normal-hint-depth-plan-2026-10-28.md fixes160 existing snapshots/depth5 nonreduced/100000nodes200ms, instrumentation-only shadow metadata/FIFO eviction and current-source comparison, first12 deterministic examples, all incomplete/PV/restoration retention. No probe started yet. Measure differing overwrites and later uses before deciding whether a separate policy is worth testing; no timing-only strength screen or rejected-family restart.


### 2026-10-28 — Normal hint depth overwrite: insufficient opportunity, no candidate

Preregistered unchanged160-case depth5 nonreduced instrumentation/baseline passes both complete158 roots, retain2 capped/incomplete each. All158 jointly complete score/action/node/depth/PV results agree; all PV/input restoration checks pass. Total nodes1,523,123/1,521,360 differ only in incomplete time-capped work and are not a performance comparison.

Of160,156 normal hint updates,62 overwrite deeper entries,23 also change action, and20 subsequent ordering reads consume those directly overwritten entries (all20 legally present). First12 examples retained in traversal order. This sparse opportunity and absence of evidence that deeper hints are better do not justify a new ordering policy. Stop normal-hint-depth family before a prototype; no q hint revival, depth-preference tuning, strength screen or engine adoption. Full temporary instrumentation source/settings/inputs/results/hashes/log retained in js-normal-hint-depth.json.gz with diagnose-js-normal-hint-depth.js, decompressed2,139,894bytes SHA2568c25f5500ca6950cc3999433a45185efe9adedcbf0a12fc6e82177b9e79805f0. Runner exit0 confirmed. Production unchanged/no active experiment/pending publication. Next inspect a distinct concrete mechanism before any probe; no automatic candidate follows these negative diagnostics.


### 2026-10-28 — Return to evaluation calibration with a fixed teacher dataset

Search/root/order/exchange review supplies no supported new guard or ordering candidate. Preregistered evaluation-calibration-plan-2026-10-28.md:64 actual-game outcome-inclusive snapshots at fixed even indices of the128 corpus, unchanged pinned Fairy100ms/full original UCI history, raw cp/mate/missing categories and exact current evaluation term reconstruction. No queries or fitting started. No continuation probes, score-selected replacements, coefficient changes, or interpretation of different-depth teacher residuals as bugs/strength. Group both colors of each start together for later analysis; any later model needs a separate grouped-validation plan and full cost/correctness/match gates. Retain all runtime/source/GPL/UCI/logs and verify bytes. This changes the evidence question from repeated self-reference search refinements to describing the current evaluator against an independent finite-time teacher; it is not a playing-strength claim or permission to promote. Production unchanged/no active runner.


### 2026-10-28 — Fixed actual-game teacher dataset complete; no fitting

All64 even-index snapshots replay exactly from original hashed game transcripts under frozen/current rules, with grouped start parity fixed before analysis. Pinned Fairy1.1.12/b2e693ef100ms/one-thread/16MiB/NNUEoff queried once per root with full UCI history and root legal parity:45 raw cp scores,19 raw mate scores, no replacement/continuation queries. Actual query times42.86–105.61ms,mean102.56ms. Current material/mobility/check/combined-positional contributions sum exactly to production static evaluation at every root, with opposite-player antisymmetry and input restoration. The combined positional term retains current king/nonking contributions without coefficient changes.

For45 cp records only, white-perspective teacher-minus-static residual median63cp, mean112.87cp, mean absolute473.04cp/median absolute276cp. Even-start group has22cp records, residual mean28.45cp; odd-start group23cp,mean193.61cp. This heterogeneity and finite-depth teacher target do not prove an evaluation bug or justify coefficients.19 mate scores remain categorical; no mate-to-cp conversion, fitted model or strength claim.

Full runtime/source/GPL/input/UCI/results/analysis/environment/initial-browser-failure/logs published under research/data/js-evaluation-calibration-2026-10-28. Whole archive1,199,784bytes SHA2567c646cb4f0c9ba12224c6fc6264e788f1eb7f75025620a40aec9dbadc4697316, two parts/all30 archived file bytes verified. Own-frozen offline replay verifies64 roots/598 PV actions, source-manifest hashes and static sums without opponent requery. Initial restricted browser launch failed before queries; authorized unchanged browser rerun completed once. Teacher/perft command recording starts after configuration readiness; all query traffic captured, preceding exact setup commands retained in frozen collector source and initial UCI/options/responses in environment/traffic. This boundary is documented rather than claiming a recorded setup request trace.

No production change, active experiment or pending publication. Next design a separately preregistered small grouped calibration test before any fit: keep colors of each start together, fix model/regularization/acceptance beforehand, retain all mate/missing categories and avoid tuning on the held-out group. Teacher prediction accuracy alone is not strength or promotion evidence. No repeat search-family screens follow from this dataset.


### 2026-10-28 — Preregister one grouped calibration fit before computing weights

Published evaluation-ridge-plan-2026-10-28.md. Fixed four current contribution multipliers/no intercept, cp/500 units, ridge0.1 toward current all-one weights; train only22 even-start cp labels, reserve23 odd-start cp labels for model validation, all19 mate records remain categorical. Exactly one4×4 solve, no model/lambda/split/outlier search. Reject nonfinite/out-of-[0,4] multipliers or numerical residual>1e-8. Fixed exploratory acceptance: training MAE improves, reserved MAE at least10% lower and at least half labeled validation starts improve. Failure stops this four-term fit family without retuning. Success permits only a separately planned fresh disjoint teacher validation, not source adoption or a match. Existing dataset summaries were observed, so reserved group explicitly is not an untouched independent holdout. No fit, new query, engine change or active experiment yet.


### 2026-10-28 — Preregistered evaluation ridge rejected
Exactly one four-term ridge fit after preregistration ca2782150a522eb5d3dc3866ae85a53adcfc97aa. Training MAE 533.636 -> 565.100 cp; grouped validation MAE 415.087 -> 424.749 cp, failing required training improvement and 10% validation improvement. Four of eight validation starts improved; multipliers [0.6244026444,1.0036964895,0.8237304332,1.0289727171]. Stop this dataset/model family without split, lambda, feature, outlier or coefficient retuning. Teacher labels remain finite-horizon observations, not strength evidence. No engine change, new queries, game screen or promotion. Full script, raw records, plan, numerical system, results and log retained in js-evaluation-ridge.json.gz (uncompressed 973329 bytes SHA256 1bae86e2c29d1c43e6dd899e86ae37b33e741ff4b0509a36fb44285def9ed57f). Next research requires a distinct concrete falsifiable mechanism before any probe.

## 2026-11-04 — Previous-action quiet cutoff reply did not qualify

A temporary JavaScript candidate remembered the latest quiet cutoff reply for each side and previous action. It preferred a legal matching reply within its existing normal move-ordering class. Rules, evaluation, and production files were untouched. The 57 targeted preflight tests passed. The paired ABBA diagnostic used the same 16 standard opening layouts for both scheduled seats; seed 20262002 controlled tie choices, not the layouts. All 128 fixed-depth calls reached the 100,000-node cap at depth 4; the required depth-5 efficiency comparison was inconclusive. Across 64 calls per arm at 100 ms, both averaged depth 3.125. The candidate did not qualify under the frozen gate. Stop without tuning or a match. This is not a strength result.

Archive: `research/competitive-engine-v1/js-cutoff-reply.tar.gz`, 241374 bytes, SHA-256 `8e574edcd113e206ed53f52f4c1badd6e2d0c3c2a1ba8f3732f1098524697ded`, 256 diagnostic rows. Includes sources, raw inputs and outputs, plan, scripts and logs.

## 2026-11-04 — Deferring continuation allocation failed the speed gate

A temporary candidate kept the best score, action and child line in locals, building the continuation only at return. All 57 targeted tests and 174 portable checks passed. Across 16 opening layouts in ABBA, all 64 fixed-depth calls completed at depth 3, with identical scores, actions, PVs and nodes. Candidate/control time was 438.194/421.668 ms (candidate 3.9% slower; gate required 3% faster). At 100 ms, mean completed depth was 3.15625/3.125. The fixed-depth gate failed, so the candidate is closed without tuning, a match, or production changes. This is efficiency evidence only.

Archive: `research/competitive-engine-v1/js-continuation-allocation.tar.gz`, 232178 bytes, SHA-256 `1c6fdcc4ad214e3e0c2d576b0a96911c3240d29fc618240efcc45d4527c07c84`, 128 diagnostic rows. Includes sources, raw inputs and outputs, plan, scripts and logs.


## 2026-11-05 — Normal-cache bound retention did not qualify

An instrumentation-only audit tracked complementary bounds for each existing history-sensitive normal-cache key and remaining depth. The nonreduced depth-4 arm recorded 113 opposite-type replacements and 22 potential cutoffs across 13 of 32 roots, below the planned 32-cutoff gate. All 32 pairs completed depth 4 with identical action, score, PV and node count; no shadow intervals were inverted. The 100 ms LMR arm recorded 714 replacements and 136 potential cutoffs across 29 roots, plus one inverted interval. Selective bounds are not exact and opportunities are not measured savings. All 128 queries passed PV legality and input restoration. Stop this family without a prototype, retuning, opponent query or match. Production unchanged.

Archive: `research/competitive-engine-v1/js-normal-bound-retention.tar.gz`, 77991 bytes, SHA-256 `31bac13f020a71a5e9386f5124e4c2a3cf141c4c6e7e0c5477fad7ce8c88aa89`. Includes plan, script, the five runtime modules per arm, inputs, all 128 results and the runner log.

## 2026-11-05 — Static evaluation reflection reuse did not qualify

The left–right reflection audit found 43 potential hits in 46,015 genuine static cache misses (0.0935%) across five of 32 roots. All 43 values agreed. All 32 paired depth-4 searches completed with identical action, score, PV and node count; all 64 searches passed PV legality and input restoration. The opportunity missed both planned thresholds (5% and eight roots). Stop without a prototype, other symmetry probes, opponent queries or a match. No production change.

Archive: `research/competitive-engine-v1/js-static-reflection.tar.gz`, 64079 bytes, SHA-256 `9f344e537523d50587ced9f34e7f0423f0fec0f80025afad99538dc55561c0f5`. Includes the plan, script, five runtime modules per arm, inputs, all 64 results, runner log and wrapper note.

## 2026-11-05 — Quiet immediate threefolds did not qualify for a search change

An instrumentation-only pass checked quiet moves omitted by the positive-budget quiescence filter, using the exact history and public rules. There were 14 audited nodes with an immediate threefold, including two completed nodes in one root whose returned score favored the opponent. Narrow-window scores may be bounds; this does not establish a missed root win. The audit made 33,280 auxiliary transitions and skipped further work at 14,736 node visits under the per-root cap, so the counts are not exhaustive. All 128 paired searches completed depth 4 with identical scores, actions, PVs and node counts; all 256 searches passed legality and input restoration. The planned gate of 16 contradictions across eight roots failed. Stop without a prototype, larger probe, match, or engine change.

Archive: `research/competitive-engine-v1/js-quiet-threefold.tar.gz`, 115258 bytes, SHA-256 `366c0f25cd34b767060b7b5e6e753430c2006a447245fbc900fa85a77bde6486`. Includes plan, script, five invoked engine modules per arm, exact inputs, all 256 records and the runner log.

## 2026-11-05 — Terminal legal-existence audit passed its opportunity gate

All 32 instrumented and control pairs completed depth four with identical action, score, PV and node count, with legal PVs and input restoration throughout. At 16,398 completed internal nodes across all 32 roots, terminal adjudication was the only consumer of a full count or list with more than one legal action. There were 313,201 accepted actions after the first legal action, out of 1,584,094 accepted actions in the denominator (19.77%); this exceeds the 10% and eight-root opportunity gate. Nonterminal quiescence accounts for 273,392 of the potentially avoidable accepted actions, and 11 repetition terminals were observed. This is an upper bound on accepted actions, not a time saving: a separate existence probe could duplicate work when a later consumer needs the full list or count.

Next plan a separate default-preserving prototype and measure all-36-preset exact parity and total cost, including duplicated generation. No production change, opponent query, match, or strength result.

Archive: `research/competitive-engine-v1/js-terminal-existence.tar.gz`, 67585 bytes, SHA-256 `3ca7c34a43f5401e834490ce4a535f836ca0c6c26fe7e565e16b7cbc7883ec60`. Includes plan, script, five invoked engine modules per arm, exact inputs, 64 records and the runner log.

### 2026-11-05 — First legal action prototype stops at the efficiency gate

The temporary JavaScript prototype exits the exact legal generator after its first accepted action for internal terminal checks. Preflight passed 174 portable cases, existence parity on 142 rule snapshots and 2,044 successors, and 55 targeted tests. All 32 fixed-depth roots completed in both ABBA passes per arm with identical decisions, scores, nodes, PVs, and depths. Aggregate fixed-depth time was 757.647 ms control versus 765.852 ms prototype (1.08% slower; required 5% faster). Both reached mean completed depth 6.3125 at 100 ms. Stop this prototype without retuning or a match. No production change.

Frozen source, fixtures, harnesses, inputs, all 256 timed query records, separate counters, and logs are in [the reproducibility archive](research/competitive-engine-v1/js-first-legal-terminal.tar.gz), SHA-256 `d7c48bcdf27609569143fca9eb93eb999da61823fac95028780e4d55e069586c`.

### 2026-11-06 — Board positional subtotal reuse clears the opportunity gate

One observation-only audit used 32 fresh uniform legal paths under the shared quiet six-slot capture-bank rules (seed 20263217). All paired searches completed or adjudicated at the root (three terminal roots) and preserved actions, scores, PVs, nodes, and caller state. Of 26,108 competitive positional subtotal calls, 2,758 repeated an exact board within the same root (10.56%, across 29 roots). Every repeated subtotal agreed. The result clears the 10% and eight-root opportunity gate. It allows one isolated prototype; lookup and storage costs remain unmeasured. No production change, match, or strength claim.

[Audit archive](research/competitive-engine-v1/js-board-positional-reuse.tar.gz), SHA-256: eb5279136c9bea561e9114cca8c2a9bd8ddc0c2ea4a460c9bcf224c982972244. Includes both frozen runtimes, plan, harness, raw transcripts and observations, and logs.

### 2026-11-06 — Positional subtotal cache fails both timing gates

The isolated prototype reused the exact positional subtotal in a bounded per-root map. It passed 174 portable cases and 55 targeted tests. Untimed preflight checked 90,078 cache observations (24,916 hits) against direct board encoding and subtotal recomputation. All 32 fixed-depth roots completed or adjudicated in all four arms with identical actions, scores, PVs, nodes, depths and variations. Aggregate elapsed fell from 442.661 to 426.839 ms (3.57%; required 5%). At 100 ms, mean completed depth fell from 5.796875 to 5.78125. Both gates failed. Stop without another cache variant, a match or a production change.

[Prototype archive](research/competitive-engine-v1/js-board-positional-prototype.tar.gz), SHA-256: 7760110f667aa818d94feb8ba0ffa75b99020d0a17b4c0f6751fea081e31b0ef. Includes frozen runtimes, plan, preflight, fixtures, inputs, all 256 timing records, separate counters, and logs.

### 2026-11-06 — Interior mate extremum opportunity is too concentrated

An observation-only audit counted actual descendant visits in interior sibling subtrees after the incumbent reached the best possible mate-band score. Across 32 fresh uniformly sampled legal paths (seed 20263319), all paired searches completed or adjudicated (four terminal roots), decisions, scores, PVs and nodes agreed, and no bound violations occurred. 14,902 of 77,634 visits (19.20%) fell in those tails, but all were in three roots. The 5% visit threshold passed; the eight-root threshold failed. Stop without a prototype, an alternate workload, or a match. The visit share is an opportunity count, not measured time savings or strength evidence. Production unchanged.

[Audit archive](research/competitive-engine-v1/js-interior-mate-extremum.tar.gz), SHA-256: f5e618e3743586527bb149dde1f13df9e756570becf3cd1f73e396c69d2eb90a. Includes both frozen runtimes, plan, harness, all 64 query records, paths and logs.

### 2026-11-06 — Same-visit check fact reuse clears the opportunity gate

A frozen observation-only JavaScript audit used 32 fresh uniform legal paths (seed 20263421). All paired searches completed or adjudicated at the root (two terminal roots), with identical actions, scores, PVs, depths and node counts. In 30 roots, 19,516 of 83,314 check calls at the measured sites (23.42%) repeated the same side-to-move check fact within the same quiescence visit. Every paired boolean agreed. This passes the 15% and eight-root gate and permits one isolated timing prototype. These counts are not measured speed or strength; production is unchanged.

[Audit archive](research/competitive-engine-v1/js-q-check-facts-audit.tar.gz), SHA-256: b609b3f79af27d0fbda27fabdca1f8fc494a994a68a05c1c16845eb246e02a66. Includes frozen sources, plan, harness, 64 queries, transcripts, counts and logs.

### 2026-11-06 — Same-visit check reuse fails the timing gates

The isolated prototype passed 174 portable cases and 55 targeted tests. All 32 fixed-depth roots completed or adjudicated with identical decisions, scores, PVs, nodes, depths and variations. Aggregate fixed-depth time fell from 352.747 to 336.776 ms (4.53%; required 5%). At 100 ms, mean completed depth fell from 6.53125 to 6.3125. Both gates failed. Stop without tuning, a rerun, a match, or production changes.

[Prototype archive](research/competitive-engine-v1/js-q-check-facts-prototype.tar.gz), SHA-256: fd787f0e9f4a9af3d91c988d631d9969424f773d7544bba8a28a754fa40637b3. Includes frozen sources, plan, inputs, fixtures, preflight, all 256 timed queries, separate counters, and logs.

### 2026-11-06 — Fairy self-play and full Schness move replay

Pinned Fairy played both sides across 16 layouts at 100 ms, one thread, 16 MiB, NNUE off, cold hash per move, with full history and exact legal parity. All games finished before Schness analysis. Across 964 engine decisions the preserved 100 ms Schness benchmark matched Fairy 643 times. Agreement was 170/355 on drops, 211/308 on quiet moves, and 262/301 on captures. The clock-free, nonselective full-root replay reached depth six on 807 positions (157 capped at depth four or five) and retained 85,234 finished root branch records across depths. On the 321 disagreements, deeper Schness preferred Fairy 65 times, its own timed choice 227 times, and tied 29 times. These are correlated finite-horizon outputs; no strength, model fit, promotion or rule change follows. Reserve drops are the strongest observed disagreement category; distinguish evaluation differences from search effects before training.

[Report](research/data/fairy-selfplay-2026-11-06/report.md), [summary](research/data/fairy-selfplay-2026-11-06/comparison-summary.json), and [archive hashes](research/data/fairy-selfplay-2026-11-06/SHA256SUMS). Concatenate the nine parts in lexical order to recover the 11,331,727-byte archive. The archive includes games, transcripts, GPL/source, all runtimes, the 100 ms and deep traces, scripts, and logs.


### Fairy self-play: archived drop continuations

Of 66 drop disagreements where the full-root replay favored the timed Schness choice at matching depth and completed a deeper horizon, 27 favored Fairy at the final horizon. Twenty-six first reversed one ply later; one took two. Immediate reply changes did not clearly separate reversals from other cases. This was an archive-only analysis: no new engine queries, match, or engine change. See the [reproducible diagnostic](research/data/fairy-selfplay-2026-11-06/drop-diagnostic/README.md).


### Fairy self-play: interrupted-pass shadow rule fails gate

Archived traces suggested the last incomplete pass already preferred the Fairy drop in 12 of 27 deeper reversal cases versus 1 of 39 comparison cases. The frozen teacher-blind rule changed 60 of 964 archived decisions across all 16 games, gaining 22 Fairy matches and losing 16. It missed the required two-to-one ratio. Deep full-root Schness preferred the challenger in 47 and the incumbent in 13, a separate finite-horizon diagnostic. Stop this rule without retuning or fresh runs; the 100 ms benchmark remains unchanged. [Plan and gate](research/data/fairy-selfplay-2026-11-06/drop-diagnostic/interrupted-pass-plan.md), [shadow results](research/data/fairy-selfplay-2026-11-06/drop-diagnostic/shadow.json).


### 2026-11-06 — Interior move ordering headroom gate fails

All 32 fresh control/observation pairs completed or adjudicated identically. Of 30 sampled interior states, 19 had the same strict best action at depths 3 and 4, and only 2 ranked fourth or later in the recorded actual order. The preset gate required 20 stable and at least 8 late. Stop without training a ranker, expanding the workload or running matches. Search and 100 ms benchmark unchanged. [Plan](research/competitive-engine-v1/interior-ordering-headroom-plan-2026-11-06.md) and [frozen audit archive](research/competitive-engine-v1/js-interior-ordering-headroom.tar.gz), SHA-256 7f98b5e82d1711f552b77e5e123d0fbcd5d9c6b05bc3f2d8775eeb0477c90a9f.


### 2026-11-06 — Ordered child mask reuse fails timing gates

All 174 portable cases and 177 preflight pairs passed. All 293,163 reused masks matched recomputation, with 129 fallbacks. The 32 fixed-depth roots matched across all four passes; aggregate candidate time was 0.25% slower. At 100 ms, mean completed depth was 6.078 versus 6.125 control. Both preset performance gates failed. Stop without tuning, promotion or a match. No production or benchmark changes. [Plan](research/competitive-engine-v1/ordered-child-masks-plan-2026-11-06.md) and [archive](research/competitive-engine-v1/js-ordered-child-masks.tar.gz), SHA-256 f00b06b4c3bca8e4dc432cfb7eada624d17e2eb3cb72c1cd78b558ef8c2860a1.


### 2026-11-06 — Knight bitset mobility count fails timing gate

All 4382 count comparisons across 36 presets, successors and directed cases passed. The isolated prototype passed 174 portable cases and eight targeted tests covering the mate fixtures. The 32 fixed-depth roots matched in all four passes, but the candidate was 12.3% slower in aggregate. At 100 ms, mean completed depth was 6.250 versus 6.172 control. The fixed-depth gate failed; stop without tuning, extending to other pieces, or a match. No production or benchmark changes. [Plan](research/competitive-engine-v1/knight-mobility-count-plan-2026-11-06.md) and [archive](research/competitive-engine-v1/js-knight-mobility-count.tar.gz), SHA-256 be107197f3d2c63d36e73c0fb49e8340d9aeca383d977ccc61011ebabb583b07.


### 2026-11-06 - Reserve duplicate comparison misses gate

The archive-only comparison joined all 964 decisions across 16 games and retained all 321 disagreements. Only seven comparable pairs across five games differed on net duplicate reserves: Fairy chose fewer in four and more in three. This missed the preset gate of 24 pairs, eight games, and two-to-one preference. Stop without fitting weights or new searches. See the [plan](research/data/fairy-selfplay-2026-11-06/drop-diagnostic/reserve-duplicates-plan.md) and [raw rows](research/data/fairy-selfplay-2026-11-06/drop-diagnostic/reserve-duplicates.json).

### 2026-11-06 — Split occupancy slider lookup misses timing gate

The isolated boolean attack prototype passed 1,048,576 geometric comparisons, 174 portable cases, and eight targeted tests covering the 19 mates. All 32 fresh paths and 256 query records were verified; fixed-depth search results matched exactly. Fixed-depth aggregate time fell 4.23% (required 5%), and mean depth at 100 ms was 6.296875 for both arms. Stop without tuning, a rerun, or a match. No production or benchmark changes. [Plan](research/competitive-engine-v1/split-slider-visibility-plan-2026-11-06.md), [report](research/competitive-engine-v1/split-slider-visibility-report-2026-11-06.md), [archive](research/competitive-engine-v1/js-split-slider-visibility.tar.gz) SHA-256 `15225e5defddef0e11f1eda9e4a43d95b21810e45c458df86da7e9bb19ebad0e`.

### 2026-11-06 — Deployment history copy-on-write misses the timing gate

The isolated undo prototype preserved immutable transition parity and full restoration for 2,044 legal successors across 142 rule snapshots and a directed nested deployment stack. It passed 174 portable cases and eight targeted tests covering 19 mates. All 32 paths and 256 queries verified with identical fixed-depth search results. Aggregate time saved 4.59% (5% required); at 100 ms mean completed depth was 6.453125 control and 6.5 candidate. Stop without tuning, reruns or matches. No production or benchmark change. [Plan](research/competitive-engine-v1/deployment-undo-cow-plan-2026-11-06.md), [report](research/competitive-engine-v1/deployment-undo-cow-report-2026-11-06.md), [archive](research/competitive-engine-v1/js-deployment-undo-cow.tar.gz) SHA-256 `6c682159f352b79f40960e6cf22f296fd01163cda8aec468a7f9992e7932ab4b`.

### 2026-11-06 — Final continuation allocation misses the timing gate

Allocating only the final continuation per search node passed 174 portable cases and eight tactical tests covering 19 mates. All 32 paths and 256 queries verified with identical fixed-depth search results. Aggregate time saved 4.05% (5% required); at 100 ms mean completed depth was 6.734375 control and 6.75 candidate. Stop without tuning, reruns or matches. No production or benchmark change. [Plan](research/competitive-engine-v1/final-continuation-link-plan-2026-11-06.md), [report](research/competitive-engine-v1/final-continuation-link-report-2026-11-06.md), [archive](research/competitive-engine-v1/js-final-continuation-link.tar.gz) SHA-256 `bcf88d22ac6e96692ffaf81ca4a2d7608fe0ea9b355eeb8c749858e8eeac1973`.

### Continuation allocation: correction to the November 6 entry

The November 6 probe repeated the mechanism already closed in the November 4 entry “Deferring continuation allocation failed the speed gate”: retain the best score, action and child link in locals, then build the continuation at return. The later probe used a different position set and gate, but was not a distinct hypothesis. Keep both results as separate records, do not pool them, and keep this family closed. Check the full remote DEVLOG for prior mechanisms before preregistering another probe.


## 2026-11-07 — Claude handoff and pending workspace publication

Publish the Claude engine handoff, remaining local research readables, Fairy browser distribution and scripts, design/reference outputs and Classic mobile/refused-drop UI work. Most engine sources already match this branch. Preserve the newer remote log and frozen staged-move diagnostic; older divergent local logs, README and diagnostic are retained in research/workspace-handoff-2026-11-07.tar.gz. No probes, matches, Rust work, merge or engine promotion. Shell CACHE advances to v134. The project unit suite passed 397 tests. The broad npm test command also discovered archived local prototype tests with missing historical imports; those are outside the project test directory. The full desktop/mobile browser suite reported UI failures; see the retained validation log. This checkpoint is not a claim of passing browser validation.

Validation completion: desktop/mobile Playwright finished with 97 passed, 18 failed and 5 skipped (120 total). The full final browser log and counts are retained in research/workspace-publication-2026-11-07/. The source checkpoint is published with these failures disclosed; no merge or promotion.

## 2026-11-07 — Preregister a compact board-and-reserve value model

Question: can a small learned correction to the competitive static evaluator, adding piece-square values, reserve composition and check flags on top of the unchanged current evaluation, predict real game outcomes better on unseen games and move 100 ms decisions toward Fairy's? This is the remaining "second choice" in high-upside-directions-2026-11-06.md; the first choice (interior ranker) closed at its headroom gate on 11-06.

Rejected alternatives: refitting the four-term ridge or its dataset (closed at L1972); fitting on the archived 964-decision self-play (reserve duplicates and the shadow rule are closed); hand-written reserve-pressure or exposure features (closed families); neural networks or policy-guided search before a usable signal exists. A full-history overlap check against every closed family is in the plan's §2.

Plan: [value-model-plan-2026-11-07.md](research/competitive-engine-v1/value-model-plan-2026-11-07.md). Data: 1,024 fresh Fairy-versus-Fairy games at the unchanged benchmark settings from the 16 king layouts with fixed 4–12-ply random legal prefixes, seeds 20265001–20265064; outcome labels only. Model: 143-weight logistic regression, λ ∈ {0.01, 0.1, 1} chosen on validation, whole-game train/validation/test split with test read once. Gates G0 data integrity, G1 test log-loss ≥3% better in ≥6/8 mirror-pair groups, G2 correctness and cost (≤15% evaluation cost, ≤0.10-ply depth loss at 100 ms), G3 ≥2:1 Fairy-match gain:loss with ≥+4 pp on 256 unseen positions; only then one unchanged 32-game screen (17/32 → 98/192). Any failure stops the family without retuning.

No data generated, no queries, fits, matches or engine changes. Strength goal remains unmet; no candidate approved; Rust paused. Each stage starts only on the user's go-ahead.

## 2026-11-08 — Refused drops explained in every quiet-drop preset

**Question.** The 2026-11-07 publication shipped `watch-ui.js` importing `refusedDrops` and `DROP_REFUSAL`
without the `interaction.js`, `lobby-board.js` and `main.js` changes that define and use them, so the
Bot arena failed to load. The designer's re-run of the UI audit then found that, once restored, the
explanation appeared only in Classic: Capture bank 4 · quiet refused 0 squares against Classic's 6,
with identical drop rules and identical legal targets.

**Cause.** The guard returned nothing whenever `rules.experiment` was set. That flag marks capture
policy, setup and check restrictions alike, so it hid correct refusals in eight presets whose drop
legality is exactly Classic's.

**Alternatives rejected.** Dropping the experiment check entirely: correct for today's presets only
because every check-restricting preset also sets `allowCheckingDrops`, and it would silently apply
the Classic message to any future preset that breaks that pattern. Writing per-policy reasons for all
36 now: nine presets never refuse a drop for giving check, and the eighteen restriction policies need
new legality comparisons, not just copy — that belongs to the design pass's implementation handoff.

**Decision.** Allow-list `permanent-loss`, `capture-bank` and `setup`. Restore the local unit test,
and add one that enumerates the eight quiet presets from `variants.js` and asserts the five checking
presets sampled still return nothing.

**Evidence.** 396 of 398 unit tests pass; the two failures are engine-benchmark tests that need
`npm install` and are unrelated. In Chromium, Capture bank 4 · quiet now marks six refused squares,
announces `DROP_REFUSAL` and keeps the reserve selection. The Playwright suite was not rerun.

**Next.** Per-policy refusal reasons for the eighteen restriction presets, and refusals during the
setup phase (all four full-setup presets require quiet setup drops, but the guard exits outside
`play`). Both are listed for the design pass's implementation handoff.

## 2026-12-23 — Does Bun's native compiler speed up the search?

**Question.** Would `bun build --compile --aot` (Bun 1.5.0, experimental) make Schness faster?

**Scope.** Not the game: AOT produces a native executable, and players run `src/` in their browser's
own engine. It could only help offline work such as tournaments and research scripts.

**Method.** `scripts/bench-js-runtimes.js` runs the unchanged search over the 32 retained positions at
depth 4. Every runtime returned identical node counts and score sums. Apple silicon, 8 cores.

**Provisional result.** Fastest pass in milliseconds, reference / competitive profile: Node 24.16
235 / 963; Bun 1.3.13 222 / 1133; Bun 1.5.0 JIT 196 / 801; Bun 1.5.0 AOT 236 / 1048. AOT showed no gain
over Node and was slower than the same Bun's JIT. The machine was heavily loaded (load average 15-27
on 8 cores), so medians were unusable and these minimums are indicative only.

**Rejected.** Bundling or minifying the shipped site with Bun: it would add a build step, and nothing
here measured a benefit from it.

**Re-measured the same day**, 12 rotating rounds: AOT 0.90x and 0.77x the nodes per ms of Bun's own JIT. Full
report: `docs/bun-compiler-vs-jit-2026-12-23.md`. Confirming it on an idle machine is still open.

## 2026-12-23 — Why Black could not click, and why endings changed after the fact

**Question.** An audit reproduced six faults in play. Fix each where it shows, or fix what they share?

**Finding.** Black's clicks used the square a cell was created with, but the board is turned by
renumbering cells in place. No test had ever made a Black move. The other five shared one cause: each
way to end a match set its own flag and stopped a different subset of clock, bot and offers.

**Alternatives rejected.** Guarding each handler with `matchOver()`: it had been done for two of them
and forgotten for the rest. Rebuilding the board on every turn: it would drop focus and animation
state. For a reload, trusting the opponent's copy of the game: it lets a peer choose the position.
Restoring from local storage alone: it desynchronises when a move was in flight.

**Decision.** `endMatch` owns endings, `src/match.js` owns records of interrupted matches, cells read
their square at event time. See DECISIONS.md.

**Evidence.** The browser tests failed for the stated reasons before the change and pass after. Online
play was exercised between two tabs of one browser only.

**Next.** A reload by each side between two real devices on different networks.

## 2026-12-23 — Is a WebAssembly bot faster for players?

**Question.** Bun's compiler cannot reach the browser. Can WebAssembly, and is it faster there?

**Method.** Chromium 153, 32 retained positions, each engine's fastest pass, alternating JavaScript and
WebAssembly on a loaded laptop (load average about 15). Milliseconds per move.

**First attempt, rejected.** Compiling `engine-rust` to WebAssembly unchanged was 1.35 to 1.9 times
*slower* than JavaScript: string keys, hash maps and JSON rule lookups at every node.

**Second attempt.** A bitboard engine for the shipped rules only, `engine-wasm/`:

| level | JavaScript | WebAssembly | faster by |
|---|---|---|---|
| Learning (depth 2) | 0.20 | 0.07 | 3.1x |
| Steady (depth 3) | 1.34 | 0.14 | 9.5x |
| Sharp (depth 4) | 5.16 | 0.42 | 12.3x |
| depth 5 | 28.53 | 1.80 | 15.8x |

Move and score matched in all 3,262 compared positions, depths 1 to 4. Node counts are within 3%, so
the gain is speed per node, not a smaller search. First use costs about 23 ms of setup.

**Decision.** Ship it, with JavaScript as the fallback. On a computer nobody will feel 5 ms become 0.4;
the use of it is headroom. Depth 6 averaged 8.6 ms and depth 7 averaged 39 ms (worst 62 ms, 12 positions).

**Next.** Measure on a phone, then decide whether a level above Sharp is worth adding.

## 2026-12-23 — Which rules from other chess variants make a good 4x4 game?

**Question.** Same board and pieces, a different game. Wanted: short, decisive, one new idea to learn.

**Sources.** Benedict chess (attacked pieces change sides, nothing is captured), Tic Tac Chec (four in a
line on 4x4), Dynamo and push chess (pieces pushed off the board), Go's no-repeat rule.

**Method.** Bot self-play in JavaScript, six random opening plies, then 3% random moves, 200-ply cap,
loaded laptop. "None" is draws plus capped games. Bots, not people: this measures length and
decisiveness, not fun.

| rules | depth | games | White | Black | none | median plies |
|---|---|---|---|---|---|---|
| Classic | 3 | 50 | 26 | 19 | 5 | 79 |
| Turncoat | 3 | 168 | 99 | 56 | 13 | 25 |
| Turncoat | 2 | 1922 | 813 | 400 | 709 | 19 |
| Four in line | 3 | 81 | 48 | 32 | 1 | 39 |
| Four in line | 2 | 1387 | 537 | 427 | 423 | 31 |
| Over the edge | 3 | 334 | 160 | 81 | 93 | 32 |
| Over the edge | 2 | 1241 | 429 | 266 | 546 | 31 |
| Shove, off-board pieces return | 3 | 19 | 7 | 10 | 2 | 98 |
| No repeats | 3 | 4 | 2 | 0 | 2 | 200 |

**Decision.** Add Turncoat, Four in line and Over the edge to the Bot Arena.

**Rejected.** *No repeats*: two of four games hit the cap, and refusing a move because of a position
many turns ago is hard to follow. It was the audit's first recommendation, and it was wrong. *Shove with
off-board pieces returning*: as long as Classic. Losing them for good is what ends the game.

**Known weakness.** White wins about twice as often as Black in Turncoat and Over the edge at both
depths. Not fixed.

**Next.** People play them; then try giving Black compensation (a first drop, or choosing sides).

## 2026-12-23 — How strong can our engine get, and against Fairy-Stockfish?

**Question.** The October engines won about 2 of 32 games against Fairy at equal time. Is the limit the
language or the design?

**Finding.** The design. `engine-rust/` copies the JavaScript engine (text keys, cloned positions, rules as
JSON) and is barely faster than it. `engine-deep/` holds the board in bitmasks: 3,344 nodes per ms against 125
for JavaScript and 135 for `engine-rust/`, median depth 12 against 6 in 100 ms.

**Evidence.** Six-slot capture bank, quiet drops, one thread, Fairy at 100 ms. At 90 ms: 89 wins, 59 losses,
12 draws. At 9 ms: 69, 80, 11. White scored 78% and Black 41% at 90 ms, so colours must stay balanced. The first 32 games
read 24-5-3; the next 32 read 18-12-2. Do not judge a change on 32 games.

**Tuning.** Self-play hill climbing on the evaluation kept three steps; the result beat the starting weights
57.7% to 42.3% over 1,800 fresh games. Tuned for this ruleset only.

**Alternatives rejected.** Tuning the JavaScript engine further: a month of it moved the Fairy result by a game
or two. Replacing `engine-wasm/`: the existing levels must keep playing the same moves.

**Decision.** Ship it as the arena's Deep level, one second per action.

**Next.** Black's losses against Fairy; then the online bot game, which still stops at Sharp.

## 2026-12-23 — Is there a variant with an even split and few draws?

**Question.** Turncoat and Over the edge favour White about 2:1. Find rules near 1:1 with few draws when both
sides play well.

**Method.** `engine-deep` self-play. With strong play Classic drew 94 of 100 games, Capture bank gave White 84% of
decided games, Turncoat 74%, Over the edge 79% with 53% drawn, Permanent loss 87% with 62% drawn.

**Decision.** *Double time*: two actions a turn, White's first turn has one, a check ends the turn, captures join
the capturer, no checking drops, a third repetition loses. 4,360 games: White 2,142, Black 2,209, 9 draws.

| Search depth | White, random first actions | White, own openings |
|---|---|---|
| 3 | 378 of 800 | 395 of 794 |
| 4 | 338 of 700 | 314 of 700 |
| 5 | 149 of 300 | 164 of 299 |
| 6 | 77 of 150 | 226 of 398 |
| 7 | 26 of 60 | 75 of 150 |

**Rejected.** The same with checking drops: White's share swung from 32% to 58% with depth. Black opening with
two actions and then one each: checking drops gave Black 85%; quiet drops were as even (99-100) but in only one
200-game run. Third repetition drawn: up to 9% draws.

**Known limits.** Bots only; nobody has judged whether it is fun. At depth 6 with free openings White won 57%, so
balance under much stronger play is not proven. A side-choice rule (one player opens, the other picks a side)
would settle it for any variant and was not built.

**Next.** People play it.

## 2026-12-23 — One engine for any ruleset, and Deep in the bot game

**Question.** Can the engine only search and choose, with the ruleset handed to it before the game?

**Alternatives.** (1) Rules as data interpreted at every node: what `engine-rust/` does, and why it is slow.
(2) One engine per ruleset: fast, but every fix is made many times. (3) Independent switches read by one move
generator. Chose 3.

**Evidence.** All 39 presets give the same legal actions, positions and repetition keys as `src/rules.js` over 25
random games each. Speed stayed at about 27 times the JavaScript engine's nodes per ms.

**Deep on Classic.** It was tuned on the capture bank, so it was measured before replacing the bot game's level.
Four random opening actions, colours swapped; games over 200 actions count as draws. Against Steady at 50 ms: 54
wins, 6 draws. Against Sharp: 71 wins, 49 draws at 50 ms; 11 wins, 5 draws at 200 ms; 4 wins in 4
at the shipped 1000 ms. No losses in 200 games.

**Correction.** The bot game did not stop at Sharp, as first reported. It had no level control and played Steady.

**Decision.** Deep by default, one second per action. The level select is in the next entry.

**Next.** Rules as switches in `src/rules.js` too, so that a page can offer any combination; weights tuned per ruleset.

## 2026-12-23 — Bot levels are search depths

**Question.** Can a level say what it is, so that a ladder is easy to run and remember? Level 5 looks 5 actions ahead.

**Evidence.** Each level against the one below, four random opening actions, colours swapped, level 1 upwards.
Score counts a draw as half. `lab ladder <rules> <level> <pairs> 4 9`.

| Level | Classic W-L-D | Score | Double time W-L-D | Score | Classic nodes, median / most |
| --- | --- | --- | --- | --- | --- |
| 2 | 147-6-47 | 85% | 160-27-13 | 83% | 189 / 1,136 |
| 3 | 171-3-26 | 92% | 154-46-0 | 77% | 872 / 3,934 |
| 4 | 146-7-47 | 85% | 141-59-0 | 71% | 2,315 / 11,324 |
| 5 | 110-5-85 | 76% | 131-69-0 | 66% | 6,236 / 35,410 |
| 6 | 77-4-119 | 68% | 114-86-0 | 57% | 15,827 / 91,176 |
| 7 | 40-4-156 | 59% | 65-35-0 | 65% | 37,887 / 234,150 |
| 8 | 14-6-100 | 53% | 23-17-0 | 58% | 81,487 / 637,461 |
| 9 | 4-4-52 | 50% | 9-7-0 | 56% | 174,750 / 1,343,915 |
| 10 | 0-0-12 | 50% | not run | | 373,801 / 2,720,320 |

On Classic the ladder flattens: from level 8 most games are drawn. Double time still separates levels where
Classic does not, though levels 8 and 9 there rest on 40 and 16 games. A turn there is two actions, so level 6
sees three turns.

**Alternatives.** Keeping the search table between actions is faster, but then a level sees past its number and
its moves depend on the game so far. Time-limited levels depend on the device. Both rejected for levels.

**Decision.** Levels 1 to 10, and Deep. They replace Learning, Steady and Sharp in the two selects.

**Next.** More Double time games from level 8 up, on an idle machine. Measure levels against Fairy-Stockfish.

## 2026-12-24 — Where does a player choose a game?

**Question.** The site has forty rulesets and its owner could not find the newest one, Double time. What makes
starting a match, choosing a variant and studying obvious?

**Evidence.** Before: Double time was one option in a flat menu of 41 on a page called Bot arena, and home offered
only Random variant. At 1280×800 the arena board ended at 1118px with Double time's rules above it, so the player's
own reserve was below the fold; at 390×812 it ended at 1088px. After: Double time is one click from home and two
from any page showing the nav, and the board with both reserves ends at 785px and 803px.
CI then failed on Linux, whose wider font wrapped the turn line and pushed the reserve out of the window. Longer
turn messages did the same in any font, so the line now always holds two.

**Alternatives.** A picker dialog inside the arena, as the unmerged design handoff drew it: still hidden behind the
arena, and a second control beside the menu. A search field: helps only someone who knows the name. Variants for
online matches: a matchmaking and protocol change, not navigation. Rejected for now.

**Decision.** A Variants page in the nav, new games first and research presets folded by what they change. Every card
is a link that starts the game. The arena keeps its native menu, now grouped in the same order. Home puts Start a
match and Study beside the board.

**Cost.** The arena board is smaller: 424px instead of 592px at 1280×800, and 308px instead of 366px at 390×812.

**Next.** Watch someone new look for Double time without help, on a real phone. Then decide whether the library
should open on short decisive games instead of recording order, and whether online matches should offer variants.

## 2026-12-24 — Is Double time the best game here, and can every variant be played with a friend?

**Question.** Players see forty rulesets and no reason to pick one. How often does each side win, and which rulesets
make decisive games that favour neither side?

**Evidence.** `scripts/measure-variant-results.js`: 400 games per ruleset, level 5 against itself, four random opening
actions, stopped at 200 actions and then counted as a draw. Full counts in `research/variant-results-l5.json`.

| ruleset | White | draw | Black |
|---|---|---|---|
| Double time | 207 | 0 | 193 |
| Four in line | 156 | 147 | 97 |
| Turncoat | 246 | 87 | 67 |
| Over the edge | 167 | 181 | 52 |
| Classic | 47 | 318 | 35 |

Double time is the only ruleset with fewer than half its games drawn and White's score within five points of 50%.
Every other ruleset drawn less than a quarter of the time gives one side at least 69%. Of Classic's draws, 140 are
games stopped at 200 actions, not repetitions. The capture-bank presets with 4, 5 and 6 slots and quiet drops gave
identical counts, so this test cannot tell them apart.
This is one bot at one depth. An earlier run of Double time at depth 6 with free openings gave White 57%.
It says nothing about which game people enjoy.

**Alternatives.** Reusing the rates in `docs/`: they come from different bots, depths and openings, so they cannot be
compared with each other. Hiding variants from online play until they are tuned: it would keep the best measured game
away from the people who could judge it. Agreeing on rules inside a match: a new message to negotiate, where the
invitation link already reaches both players.

**Decision.** Show the measured results wherever a variant is chosen, with how they were measured. Every variant can be
played online, named in the link. Classic stayed the default until the next entry.
A player reported a missing rook in Double time: their opponent had captured and kept it, which is the rule, but
nothing on screen said so. The turn line now does. Moves can be copied or downloaded, one turn per cell.

**Next.** Ten Double time games between people, asking after each whether they want another. Then decide whether it
should replace Classic as the default, and whether the duplicate capture-bank presets should go.

## 2026-12-24 — Double time becomes the default

**Question.** Can Double time be the game a new player meets first, with its own games and puzzles to study?

**Evidence.** A deeper check of its balance: level 7 against itself, 200 games, four random opening actions. White won 99,
Black 101, none drawn. The 57% for White in an earlier depth 6 run, with openings the bot chose, did not repeat here; the
two runs differ in openings as well as depth, so a first-move edge in the bot's favourite openings is still possible.
The new library: 640 games, 40 for each ordered pair of levels 3 to 6, 638 unique. White won 317, Black 321, 40 actions
on average. The last ten positions of each game gave 754 puzzles: 99 in one action, 520 in two, 135 in three.

**Alternatives.** Making Double time the engine's default too: every saved game and shared link without a variant would
change rules. Converting the Classic library: those games are not legal in Double time. Waiting for the ten games between
people that the previous entry asked for: the owner chose to switch first, so that evidence is still missing.

**Decision.** Double time everywhere a player has not chosen; Classic stays one click away on every page. The rules
lessons teach Double time.

**Next.** The same ten games between people. If most do not want another, reconsider the default.

## 2026-12-24 — The front page stops naming Classic

**Question.** Double time is the default. Should the front page still offer Classic beside it?

**Alternatives.** (1) Keep the card: one click for people who know the original, one more rule set to
compare for everyone else. (2) Hide Classic everywhere: breaks its puzzles, library and old links.
(3) Classic becomes one card among the variants. Chose 3.

**Evidence.** Product judgement, not a measurement. In 400 level 5 bot games Double time split
52/0/48, and Classic drew 79%. At level 7, Double time split 99 to 101 (previous entry). Bot games
only: no newcomer has been watched on either page.

**Decision.** The front page names no other rule set. Variant menus, puzzles, library and existing
Classic links are unchanged. This replaces "one click away on every page" in the previous entry.

**Next measurement.** Watch a few newcomers: can they say how many actions they have on turn two?
