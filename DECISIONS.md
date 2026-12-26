# Decisions

How Schness is built, and the choices that are load-bearing. Read this before changing anything —
several of the rules below look like arbitrary style and are not. Each one names why it exists and
what guards it, so you can tell the difference between a convention you may break and an invariant
you may not.

**This file is part of the work, not a report about it.** Anything that changes an entry here
changes this file in the same commit. See `CLAUDE.md`.

---

## The shape of the app

Static site, no build step, no server. Browser-native ES modules loaded directly by two HTML pages.
`npm test` runs `node --test`. The shipped site needs nothing compiled, but the research benchmark tests
do: they import `@playwright/test` and start the native engine, so run `npm ci` and
`cargo build --release --locked --manifest-path engine-rust/Cargo.toml` first. CI's `unit` job does both.

All five pages use pinned, locally bundled Basecoat 1.0.2 Nova for control primitives.
`ui.css` maps its semantic tokens to Schness's existing light/dark palette and owns
shared control/surface styling; `styles.css` retains responsive game layout and
board/piece states. Native selects and dialogs keep existing behavior; no Basecoat
JavaScript runtime. Never apply `.btn` to board squares or reserve glyph buttons.
The audit and rollback scope are in `docs/ui-migration-audit-2026-09-13.md`.
Surface cards own their internal padding; do not rely on a parent panel's inset
when responsive layout can turn that parent into `display:contents`.

Four documents, deliberately separate:

- **`index.html` + `src/lobby.js`** — the lobby. Chooses a mode and a setup, then navigates away.
- **`game.html` + `src/main.js`** — one match. Everything about playing lives here.
- **`watch.html` + `src/watch-ui.js`** — an AI-vs-AI spectator. It keeps at most ten worker-computed
  moves ahead of the displayed position; advancing consumes one and triggers one replacement.
- **`variants.html` + `src/variants-ui.js`** — the lab, linked from nowhere: every ruleset with its rules and
  measured results, each with a link into the arena and a link to an online invitation. `variant-archive` lists
  rules the app cannot play, results only; `scripts/write-variant-archive.js` writes it. `mix-ui.js` is the
  board of switches at its top: any combination `mixClash` allows is a ruleset with its own id.

`src/` splits into three layers, and the split is the main thing to preserve:

| layer | modules | property |
|---|---|---|
| **Pure core** | `rules` `bot` `search` `exchange` `history` `notation` `game-message` `turn-line` `lessons` `interaction` `keyboard` `clock` `matchmaking` `navigation` `chat` `settings` `communication` `drag` `theme` `watch` `arena` `puzzle` `training` `puzzle-settings` `puzzle-view` `saved-games` `tournament` `library` `qr` `variants` `variant-catalog` `variant-results` `variant-archive` `mix-results` `match` `wasm-bot` `deep-engine` | No DOM, no network. Directly unit-tested. |
| **Transport** | `net` (+ vendored `p2p-core`, which carries `trystero`) | WebRTC over public Nostr relays; also another tab of the same browser, and a local `p2p-core serve`. |
| **DOM glue** | `update` `main` `lobby` `lobby-board` `tutorial` `table-ui` `pace` `board-ui` `pictures` `carry` `motion` `sound` `bot-worker` `analysis-worker` `puzzle-worker` `analysis-ui` `watch-ui` `variants-ui` `mix-ui` `variant-picker` `library-ui` `puzzle-ui` `i18n` | Touches the document. Thin by intention. |

The piece under the pointer has one owner too: `carry.js` drags it, and lets a chosen piece or an
unplaced king follow the mouse. Boards call its `refresh()` at the end of every render.

Board squares, piece images, and reserve trays have one owner: `board-ui.js`. Game,
arena, tutorial, puzzle, and library callers supply their positions and interaction
callbacks but must not duplicate the board markup or SVG mapping. Search strengths
have one source of truth in `settings.js` (`AI_DEPTHS`); the arena and tournament use
the same depths as live bot play. Keep move-search and analysis worker entry points
separate so long mate proofs never block moves; both reuse the same `bot.js` search.

A puzzle is shown from one of 16 sides (`puzzle-view.js`): four quarter turns, mirrored or not, in either
colour. The board and the rules are the same from every side, so the recorded solution turns with it and
nothing is searched again. Only quarter turns exist: at 45 degrees a square board does not land on itself.
**Try again** keeps the side; the next puzzle draws a new one. Checking a move that is not in the recorded
line is `puzzle-worker`'s job, with the prover in `assets/deep.wasm`: under 0.1 s in the browser, where
JavaScript took up to 4. JavaScript still answers if the engine cannot load, and a test compares the two.

Hints look three full turns ahead where a turn is two actions (`deepestSearch`: 6 actions, otherwise 4),
within the same five seconds. The sixth action rarely fits, and the line says how far it got.

Training hints and replay advantage are opt-in and never shown in P2P games. The worker computes
exact forced mate against every legal reply using `puzzle` and `training` separately from a depth-three White-positive
`bot` heuristic. A timeout is *inconclusive*, never a proof that no mate exists. Every new position
terminates the previous analysis worker so stale results cannot overwrite the current board.
The proof runs for *both* sides from the actual side to move: an opponent threat means **all**
defender replies fail. On a human turn, candidate moves allowing an opponent mate in one or two
are also identified and displayed early; they are not mislabeled as an unavoidable forced threat.
The homepage launches `watch.html` for all standard bot play, so the controls must appear there,
not solely in the older `game.html?mode=bot` route. The online clock selector appears only during
online invitation creation; choosing a timed online match cannot silently time a subsequent bot match.
The B/W advantage rail uses one clipped outer radius and a square-edged inner fill:
rounding both exposes background seams on narrow screens. Its labels overlay the
ends rather than consuming track height; numeric estimates remain in the panel.

`bot` and `puzzle` are trusted search modules: both consume positions produced by the rules engine
and may use its unchecked move-generation/apply entry points inside their trees. Network, saved,
edited, and UI positions still enter through validating APIs; neither search module is an input boundary.

`main.js` is the exception at ~1500 lines and is the one place worth being careful in. It renders by
rebuilding: `render()` reruns on every state change and calls `replaceChildren()` on all sixteen
squares. **Anything that must survive a render cannot live inside a square.** That is not a style
preference — see the motion invariant below.

The bot runs in a Web Worker (`bot-worker.js`). Keep it there; a chess bot on the UI thread is how a
game starts dropping frames on camera. Measured at the hardest setting **with the CPU throttled 4×**,
which is the honest number for a mid-range phone: two long tasks during boot (~52ms each, before
first paint, nothing interactive yet) and none at all during play. First paint 148ms, DOM ready
225ms, 174KB over 37 requests, all throttled. Unthrottled there are none anywhere — that alone is
the figure this file used to quote, and it flattered the app.

Research tournaments are intentionally an Actions-only batch process. A complete set is 80 games:
all 16 king placements for Sharp–Sharp and for Sharp against each lower level in both colors. The
default 13 sets produce 1,040 games. Workers parallelize inside one job so the run exposes exactly
one final artifact instead of a collection of implementation-detail shard archives.
Every artifact records the played rules and exact AI profiles in its manifest, per-game records,
and analysis guide. Sharp v2 changes only equal-score tie-breaking: it prefers the least-repeated
immediate result, preserving a draw whenever every non-repeating alternative has a worse score.

The spectator buffer is deliberately rolling and bounded. It starts only after the user requests a
move, stays ten plies ahead when possible, and stops at a terminal result or when the page closes.
This hides normal search latency without turning every casual visit into a full background match.

---

## The rule people get wrong

**A captured piece goes to the reserve of the player who owned it — not the capturer's.**

```js
if (captured) next.banks[captured.owner].push(captured.piece);
```

Capturing hands material back to your opponent. That is the whole game: the board keeps refilling,
nothing is ever removed. It is also counter-intuitive enough that the rules dialog stated it
backwards for a long time while the lobby stated it correctly, on the same site.

`test/rules-copy.test.js` now plays a real capture through `applyAction`, asserts the victim's bank
grew and the capturer's did not, and only then checks the pages agree. If the engine ever changes,
that test tells you the prose needs rewriting too.

The capture animation states the same rule: the taken piece flies to whichever reserve gained it, so
a player sees who holds it now.

---

## Invariants

Each is guarded. If you are about to break one, the test will tell you, and the reason is here.

### The service worker must let a deploy through

One cache is one release. `sw.js` stores every file in `SHELL` as deployed together and answers with
those files only, pages included. Nothing is added to a cache after it is installed.

- **Bump `CACHE` in the same commit as any change to a file listed in `SHELL`.** Its last eight letters
  are a hash of those files; `test/shell.test.js` fails and prints the line to write. Six deploys once
  shipped to production and reached nobody, because `CACHE` sat unchanged.
- **Pages must not come from the network while scripts come from the cache.** They did until v153: a
  returning player got the new page with the old scripts, and home showed an empty board. Refilling the
  cache through the browser's own ten-minute copies then kept it broken on later visits, so the install
  fetches with `cache: 'reload'`.
- **`src/update.js` is a classic script, first in every head, and imports nothing.** It reloads the page
  once a new release is installed, unless the visitor has started something; a match is reloaded only if
  it is broken. When modules do not link, it is the only code still running. `e2e/update.spec.js` deploys
  over v152 and over the current worker.
- Locally the same worker serves you the old files until `CACHE` changes: tick "Bypass for network" in
  the browser's developer tools.
- **`CACHE` is the only cache-busting number.** There used to be 31 more: `styles.css?v=74` against
  `ui.css?v=84` against `rules-modal.js?v=84`, every file on its own hand-maintained count. Bumping
  one and forgetting another shipped a returning visitor new CSS against an old module — a bug that
  reproduces for nobody. They also quietly defeated the precache they sat beside: `SHELL` lists
  `./src/main.js`, the page asked for `./src/main.js?v=71`, and `caches.match` does not ignore the
  search string, so every module was fetched and stored a second time under its query string.
  **Do not reintroduce a `?v=`.** Guarded by `test/i18n.test.js`, and `test/shell.test.js` now also
  checks that every script and stylesheet a page loads is a path `SHELL` actually precaches.
- The fetch handler **revalidates in the background**, so a forgotten bump is late by one visit
  rather than invisible forever. Do not return it to plain `cached || fetch(...)`.
- **Only the lobby reloads itself** when a new worker takes over. The match page must never: a
  reload there throws away a game in progress.

Guarded by `test/shell.test.js`. Offline must keep working after any change here — the whole shell
is cached and a full bot game plays with no network.

### Networking comes from p2p-core, and is not edited here

`vendor/p2p-core/` is a pinned copy of [p2p-core](https://github.com/KakkoiDev/p2p-core) 0.2.0 (commit 7ef4941, untagged),
the library extracted from this app's `net.js` and kakkoi-online's. Do not edit it; upgrade it:

```sh
npx --yes github:KakkoiDev/p2p-core#vX.Y.Z vendor vendor/p2p-core
npx --yes github:KakkoiDev/p2p-core#vX.Y.Z files ./vendor/p2p-core/   # then refresh sw.js SHELL
```

and bump `CACHE`. `sw.js` precaches only the files `net.js` reaches (the room, its transports,
`extras/matchmaking.js` and trystero); the rest of the copy is there for the day it is needed.

What moved: the pairing handshake (hello / offer / accept / decline / start, lost-hello recovery,
the room-full rule) is p2p-core's `matchmake`, and `chooseHostCandidate` / `roomIsFull` are
re-exported from it by `src/matchmaking.js`. What stayed: colours, the waiting-card schedule, the
four match channels, `connectionReport()`. **The wire is unchanged** — same app id, same room names,
same action names and `v` field, same trystero 0.21.5 — so a cached pre-p2p-core build and a new
one still pair. That was checked in Chromium, old↔new both ways, through a local nostr relay.

What it adds: a second tab of the same browser pairs over a BroadcastChannel, with no relay
(`e2e/online-tabs.spec.js`, the one online path this sandbox can run end to end), and a page served
by `npx p2p-core serve` on a laptop pairs through it, so a classroom with no internet can play.
`connect-src 'self'` already covers that server's same-origin WebSocket.

### The relay list is append-only

`RELAYS` in `src/net.js`, spread from p2p-core's shared list (`vendor/p2p-core/src/relays.js`),
which every app built on p2p-core dials and which p2p-core keeps under the same rule. It dropped one
of our ten, `relay.nostromo.social`: it refuses our notes ("blocked: not on white-list", recorded in
kakkoi-online's FAILURES.md), so it was never a meeting place and leaving it strands nobody. Two players meet only on a relay they both dial, and trystero dials every
url in the list rather than a sample. Removing one strands anyone still running a cached older
build — and the service worker keeps old builds alive for a visit or two after a deploy.

Add freely; the pool is volunteer infrastructure and matchmaking survives until the last one stops
answering. Never cut. Guarded by `test/net.test.js`.

Relay failure is reported to the player: `relayReach()` counts open sockets, and the waiting card
says so after six seconds of grace. Trystero never surfaces a transport failure on its own, so
without that a dead pool looks exactly like a friend who has not clicked the link yet.

**The waiting card is one status line that rewrites itself in place.** `searchMessage(waited,
stalled)` in `src/matchmaking.js` is the whole schedule, pure and unit-tested: 0:00 listening, 0:20
nobody has opened it, 1:30 the link check and what cannot be ruled out — and a dead relay pool
outranks all three, at any point, because saying "nothing here can tell" over a stalled card
contradicts it. The card reserves the height of the longest message (measured at 390px, where the
line box is narrowest), so escalating never moves anything. It used to be a status row plus two
paragraphs that appeared underneath on failure, each carrying its own "Play the bot instead" button:
three buttons for one job, on a card that grew taller the worse things got. **The bot escape is now
in one fixed place from the first second** — a player who has to wait should never have to fail
first to find something to do.

**Networks that block every direct link** (mobile carriers, plenty of offices) go through `FALLBACK_RELAY`, the owner's
Cloudflare Worker ([p2p-core-cloudflare](https://github.com/KakkoiDev/p2p-core-cloudflare)). p2p-core treats it as one
more route to the same opponent and takes the direct link whenever there is one. Three things to know:

- **The Worker answers only the origins in its `ALLOWED_ORIGINS`**, so `https://schness.com` has to be listed there and
  the Worker redeployed. Until then it answers 403 and matches run on direct links alone. Only schness.com dials it.
- The Worker can read the moves and chat it forwards. The talk panel says "Relayed, not direct" then.
- It carries text, not media, so the voice and video buttons say they need a direct link (`network.direct`).

The waiting card still names a blocked connection after 90 seconds: the relay can be down too.

### Motion is opt-out, and animates outside the rebuilt subtree

Everything that **moves** sits behind `prefers-reduced-motion: no-preference`. That includes
transforms added later — three have slipped past now: two hover transforms, and the puzzle shake,
which translated on a wrong answer with nothing gating it at all. Nothing in the `reduce` block
translates, scales or rotates, and `test/shell.test.js` now checks that as a rule over the whole
block rather than by naming the two it knew about. It also reads that block by balancing braces:
slicing to the end of the file made it quietly assert against rules that are not in the block.

The waiting dots animate, in that gated block. In a match nothing pulses: the turn line and the marks
beside a name say whose move it is.
The waiting dots bounce — `translateY(-5px) scale(1.15)` on 6px dots. They were reported as static
three separate times while the rule was present and correct, because a 5px dot rising 1.4px reads as
nothing at a glance; the amplitude is the feature, not a detail to tune down.

Under `reduce` those dots keep animating, but **only their opacity** — a cross-fade carries no
vestibular risk and is the substitution Apple's own guidance names. Reduced motion means no
movement, not a dead indicator on the one card whose entire job is to say "still listening". They
are hidden outright once no relay answers, so nothing implies progress on a search that has stalled.

Verified in Chromium under both settings by sampling computed `opacity` and `transform` over ~1.1s:
nine distinct transforms under `no-preference`, exactly one under `reduce`. A rule in the sheet is
not proof the indicator moves.

The turn dot hangs off **`is-pending`, not `is-waiting`** — `is-waiting` is also true at checkmate,
at a draw and after a resignation, and a finished game must not sit there pulsing as though a move
is coming. For the same reason `matchOver()` decides `active-player`: checking only `getResult` left
the on-move marker lit after a resignation or a lost opponent, which was invisible while the marker
was a still dot and wrong the moment it started to pulse.

`pace.js` holds a bot's answer until 0.8 seconds after it was asked, on the home board, the match and
the arena, so each of its actions can be followed. Thinking time counts towards it. The player can
turn it off beside the bot level; the browser remembers. Every bot request on a board a person
watches goes through it, and nothing else may add a delay of its own.

`motion.js` shows an action on every playable board. Where captures shove, the piece is pushed one step on, or fades past the edge, and the turn line says where it went. A captured piece flies, solid, for 0.7 seconds to
the reserve that takes it in, and its slot stays empty until it lands. The first version took 0.3
seconds, faded as it went and existed only on the match page, so the flight ran and nobody saw it.
`e2e/motion.spec.js` measures opacity and path on every frame. A piece the player carried by hand
does not slide again.

What flies is **a copy** on the page; the real piece is hidden with a class on its **square**, or a
mark on its **reserve**. Animating the piece element itself does not work: renders come thick and
fast, and the next one throws the element away mid-flight.

### Both pages carry a Content-Security-Policy

GitHub Pages cannot set headers, so it is a `<meta http-equiv>` on `index.html` and `game.html`, and
the two must agree. `default-src 'self'` with `connect-src 'self' wss:` for the relays (a scheme, not
hostnames — the relay list is append-only), `worker-src 'self'` for the bot, `media-src` for peer
streams, no `unsafe-inline` anywhere. The one inline thing is home's first-paint style, allowed by its hash on that
page only. There is no `innerHTML`,
no inline `<script>`, no inline handler, and `test/security.test.js` fails the moment one appears.

Verified in Chromium: a bot game plays under it with the service worker active and the module worker
answering, the lobby and the waiting card render, and the console reports no violation. **The online
path is verified by the spec, not by a match** — WebSockets are governed by `connect-src`, WebRTC by
nothing in CSP — because this sandbox cannot reach a relay. If online play ever fails with a CSP
message in the console, that is the first place to look.

### The board is bounded by the window, not just its width

`.board` is a square sized by width. On a short window that made it taller than the screen — a phone
in landscape showed a rank and a half and hid the player's own king. The frame caps by `100svh` too,
and landscape below 620px tall puts the board in its own column with the panels beside it.

**Do not add `orientation` to the manifest.** Landscape is a supported layout. Guarded by
`test/shell.test.js`.

### Contrast and tap targets are measured, not eyeballed

`test/contrast.test.js` reads the tokens out of the stylesheet and checks every ink against every
surface in both themes, with a floor at **4.6** rather than 4.5. The floor is deliberate: `--muted`
once sat at 4.4954:1, printed as "4.50" in any two-decimal report, and failed while looking like it
passed.

`--accent` is the fill for dots, rings and selection; **`--accent-text` is the one for text**,
because a fill colour bright enough to read as a dot rarely clears 4.5:1 as type. The accent is ember
(`#B23E18` light, `#F0794C` dark) and it clears 4.5:1 as type in both themes, so `--accent-text` is
currently the same value. **The split stays** — the next accent may not clear it, and the tests read
the two separately. The plum before it was chosen to sit opposite the sage board and did, but it
appeared on four pixels of the whole product: a logo dot and one "Try it" link.

**`--focus` is `var(--accent)`, not a colour of its own.** It was `#2563eb`, which related to nothing
else in the file and disappeared against a moss square — and keyboard play is a first-class path in a
board game. `--danger` moved to crimson (`#9E2233` / `#FF8D9B`) so it stays tellable apart from an
ember that is now also the focus ring; `--warn` stays amber.

**Never hardcode the accent.** Tints go through `color-mix(in srgb, var(--accent) N%, transparent)`.
Six `rgb(228 91 53 / …)` literals were baked into rings and shadows, so dark mode drew the light
theme's colour and nobody noticed while both themes were orange — the moment the hue changed it
would have been glaring. Guarded by `test/contrast.test.js`.

### The stylesheet did not get a third smaller, and that is the answer

The design pass expected Stage 1's deletions to take about a third off `styles.css`. **They did not.**
Measured:

| | before | after |
|---|---|---|
| `styles.css` | 79,494 | 77,704 |
| `ui.css` | 10,291 | 12,554 |
| **total** | **89,785** | **90,258** |

Roughly 4,300 bytes of genuinely dead rules came out, and the pass put more back: a playable lobby
board, a footer, four rebuilt connection states, the arena's transport and transcript, the library
card, and the comments this repo asks for on anything load-bearing. The file is smaller in the way
that matters — a browser-measured sweep across five pages, two widths, two themes and every dialog
finds 454 of 539 selectors matching, and the 85 that do not are runtime states (`.square.selected`,
`.chat-bubble`, `.puzzle-feedback[data-state]`) that no static load can reach.

**So: do not split it.** Both sheets load on every page already, they are one HTTP/2 response each,
and the only thing a split would buy is another place for a rule to be switched off from. `ui.css`
keeps its own file because it is the Basecoat integration layer with a documented rollback scope,
not because the weight argues for it.

### Accessibility is audited, not asserted

`e2e/accessibility.spec.js` runs **axe-core** over all five pages in both themes, and over every
dialog opened the way a person opens it — a dialog reached by calling `showModal()` from a test is
not the dialog anyone sees, and the position editor in particular has no accessible names until its
opener renders it. `axe-core` is a devDependency; `@playwright/test` already was one, and the "no
dependencies" rule is about what ships.

The audit runs with `bypassCSP: true`. `addScriptTag` is subject to the page's own policy, which has
no `unsafe-inline` — and keeping it that way is the point of `test/security.test.js`, so the policy
is never relaxed for a test.

Lighthouse agrees: **accessibility 100 on all five pages**, run against the real served files.

Three things axe cannot see, checked separately in the same file:

- **Every tab stop shows the focus ring.** The board is the exception by design: it is one tab stop
  with the cursor tracked in JS, and its indicator is the inset ring on the cursor square.
  Verified in Chromium that the keyboard path still places a king and gets a reply after the Stage 3
  restyle.
- **A dialog takes focus, gives it back, and closes on Escape.**
- **The theme toggle says it is a switch, on every page.** `library.html` and `puzzles.html`
  announced only the word "Dark".

Two real violations came out of the first sweep, both on `puzzles.html`: an `aria-label` on a bare
`<div>`, which is prohibited without a role, and an `h3` that followed an `h1`.

### The two languages are one product

- **The board's own words are data, not CSS.** `content: "CHECK"` and `content: "CHECKMATE"` sat in
  the stylesheet, where `i18n.js` cannot reach them, so the two most important words in the game were
  English on the Japanese site. The squares carry `data-state` and `data-label`, the CSS reads
  `content: attr(data-label)`, and the observer translates `data-label` alongside `aria-label`.
- **The switch says 日本語, not 日本.** 日本 is "Japan". It was chosen for being one character
  shorter, and it is the first Japanese a Japanese speaker reads here. Measured with the extra
  character: the header still fits, and the wordmark still survives, down to 320px.
- One font stack with the Japanese faces appended — see the scale section above.
- Measured at 390px in both languages: every plain control label is one line.

### Four button roles, and nothing else draws a rectangle

`primary`, `secondary` (the default), `ghost`, `icon`. There were seven near-identical rectangles —
`.card-primary`, `.card-secondary`, `.rail-button`, `.step`, `.rules-confirm`, `.library-more`,
`.watch-controls button`, `.puzzle-actions button`, and more — each restating a border, a background
and a radius. **Most of them were already having no effect**, because `body .btn` in `ui.css` beats a
bare class on specificity, which is the hard kind of duplication to notice: the sheet reads as if it
is styling something.

`data-variant="outline"` is gone; it meant "secondary", which is the default.

**Disabled is drawn, not dimmed** — except a ghost button, which keeps its transparency. Filling one
in makes the disabled item the loudest thing in a quiet list.

**Two orphaned declaration blocks came out of this.** Both were bodies whose selectors a deletion
pass had removed. A browser recovers from one by swallowing the *next* rule, so `.segmented` silently
stopped being a grid and the online time control had been rendering as four stacked rows. Every
assertion about it was a regex over the source, and the source still said what it always had.
`test/design-tokens.test.js` now parses both sheets: braces must balance, and a declaration may not
appear outside a rule.

### A library card leads with a colour and a shape

Above the cards, the Standard and Double time collections each offer three games by id (`PICKS` in `library-ui.js`). For
Standard: 81 is one of three shortest, 1074 the longest, and 2494 is won by crossing with only the king left. For Double time, the
claims beside them were measured from `data/double-time-games.json`: no game is shorter than 1402 or longer
than 620, and 232 is the shortest win from four pieces down. **Check them again when that file is rebuilt.**

1,099 cards that all said "Threefold draw" in the same size and weight are text, not information.
Each card now leads with a **result swatch** and the **final position**, drawn with the shared board
at about 13px a square — the size at which you read the *shape* of a position rather than identify
the pieces, which is the right thing to optimise. The check and checkmate chips are suppressed at
that size; the tinted square still carries it.

`sortGames` is stable, so "as recorded" keeps the order the archive gives it. Filters already
existed; sort did not, so the whole archive could only be read in the order it happened to be
recorded.

The final position is replayed once per game through `applyAction` and remembered, because filtering
and sorting redraw the same cards. Measured in Chromium: re-sorting and redrawing 60 cards takes
~53ms, and adding 60 more ~75ms.

Matchups wrap rather than truncating: "Sharp v2 vs Learni…" is not a matchup.

### The arena asks one question per decision

- **One seat control.** "You play: White / Black / Neither" — and a strength select for each side that
  actually has a bot on it. There used to be three controls answering the same question: a "Play as"
  select plus a White seat select plus a Black seat select.
- **It is the same table as a match**: turn line, strip, board, strip, with a rail or a dock. The board
  turns round when you play Black. The turn line holds the buttons that change the game on screen:
  Pause, Resume, Try again, New game, and Live and Branch while you look back.
- **Editing happens on that table**, not in a dialog. The two strips become palettes, the turn line gives
  the reason a board cannot be played ("Black needs one king.") beside Discard and Start, and Start stays
  off until there is none. Discard returns to the game as it was.
- **The transcript is the match's move list**, one row per turn, both actions of a turn together.

### The connection states say what is happening and offer a way out

These are the only screens in Schness where nothing is happening and the player cannot do anything
about it, which makes them the ones most worth getting right.

- **Waiting** — the link is the hero, and Copy is the only primary on the card. A **QR code** of the
  invite sits under it: peer-to-peer usually means the other player is in the same room on a phone,
  and copying a URL from a laptop to a phone is the worst step in this flow. `src/qr.js` is a
  dependency-free encoder (byte mode, level M, versions 1–10) whose output was checked
  module-for-module against an independent implementation; `test/qr.test.js` carries two golden
  matrices from that comparison. The code is **always dark on light**, in both themes — a themed
  code is one that does not scan. **No camera has read one**; nothing in this sandbox has one.
- **Expired** — gained a primary action. It was a dead end with nothing to do but go back.

Once two players have met there is no card. A lost connection, the countdown and the claim are in the
turn line, over a board that stays in sight. **"Claim the win" is drawn disabled until 0:00**: the
opponent gets the countdown, and a live button that silently refuses, or one that lets you claim
early, both misstate it. A player who comes back to a saved match sees their own board, dimmed, with
"Rejoining your match", never an invitation.

**Disabled is drawn, not dimmed.** `opacity: .45` on a coloured button produces a different colour on
every background it happens to sit on.

### The rules are eight exercises against the bot

`LESSONS` in `src/lessons.js` holds eight small games of the default ruleset, each adding one rule: place the king, cross the
board, drop, capture and keep, two actions, check, checkmate, win a game. `tutorial.js` shows them. The dialog is the
same markup on all six pages, so a change to one is a change to six; a test compares them.

- **The engine decides, and the bot plays Black.** `goal` reads the game played so far; the exercise ends after the bot has
  answered, so its reply is seen. The bot is the real worker at Level 1, created when the rules first open.
- **Exercises 2 to 4 use `mix-kcx`, the same game with one action a turn**, so the second action can be taught on its own.
  Every action the rules allow is allowed: nothing is refused because the exercise wanted something else.
- **A changed position, rule or engine can break an exercise.** `test/lessons.test.js` plays each one against the real engine:
  the plain way through must finish it, and a learner who looks two actions ahead must usually pass.
- **An exercise that can no longer teach its point ends** (`turns`), says what to try, and offers Try again. A turn cut
  short by check in "Take two actions" is explained, because check is only taught in the next one.
- Finished exercises are kept in `schness-lessons` by id, and the rules reopen at the first unfinished one. Skipping does not finish.
- **Board, both reserves, instruction and buttons fit the window together** at 1280x720, 390x844, 360x640
  and 844x390. `e2e/happy-paths.spec.js` checks every exercise.
- "Every rule" folds under the instruction, for whoever wants the list and not the lesson.
- Focus moves to the exercise's heading, and the instruction is a live region.
- Laying out the first exercise must not call `showModal()`: see "Nothing opens the rules for you".

### Japanese parity is checked by sweeping the page, not by naming strings

Three separate parity bugs have shipped: `CHECK`/`CHECKMATE` living in CSS `content`, the old
rules stepper's own chrome ("Rule 1 of 4", "Back", "Next rule"), and a library count whose pattern
`/^(\d+) unique games?$/` could never match its own output, because the number is written with
`toLocaleString()` and carries a thousands separator past 999.

Each was invisible to a test that checks one string at a time, and each shipped behind a green
suite. The guard is now a sweep: load every page with `lang="ja"` and assert that **no** visible
text node is pure Latin script, excluding numbers, separators, the AI names (proper nouns) and the
language toggle, which names the language it switches *to*. It was confirmed to fail against the
two library strings before being trusted.

### The nav holds destinations, including Online

The header used to carry brand · theme · Install · Rules — not one destination — and the nav that
was added in the design pass carried three: Bot arena, Library, Puzzles. Starting a game against a
person was reachable from the lobby and nowhere else, which made a primary thing a side door.

Ship: **Play online · Bot arena · Puzzles · Library**, as links, on all six pages, with
`aria-current="page"` on the one you are on.

- **There is no bare "Play".** It shipped for one release and earned nothing: from the lobby it
  pointed at the page you were already on, and the wordmark is already the way home. What people
  want from a nav is the thing that starts a game, so that entry says what it does — Play online,
  and the invite dialog opens.
- Play online is a destination whose target is a dialog that lives on the lobby. From another page
  the link navigates to `./index.html#online` and `lobby.js` opens the dialog from the hash; on the
  lobby it opens in place, with no navigation. Closing it takes the hash back off, so a refresh
  does not reopen a dialog nobody asked for.
- **Variants is not a destination.** Players see one game, Standard (`mix-dkcx`), and no page names it. `variants.html` is the
  lab: nothing links to it, and it asks search engines not to list it. Variant menus, names and results carry
  `data-lab hidden`; `openLab()` shows them only when the link names another variant (`labVariant()` in
  `variant-catalog.js`), so every old match link and `?variant=` link still works. Do not add an ungated one:
  `test/variant-catalog.test.js` and `e2e/find-your-way.spec.js` look for them.
- Measured at 390, 360 and 320px in both languages: the document never scrolls sideways. Five
  destinations fitted on one row at 390px and a sixth did not; the nav itself scrolls, which is what
  `overflow-x: auto` on it is for. Japanese uses the short パズル here for that reason.
- **The game page is the exception on a phone.** Its nav is clipped to 1px — present for a screen
  reader and the keyboard, invisible on screen — because during a match the board keeps the screen.
  So Online is reachable from all six pages, but on one of them, on a phone, not by tapping. The
  e2e test asserts that contract rather than skipping the page.

### The home page is a board, not a picture of one

Landing on schness.com means you are already playing: place your king on rank 1 and the game runs.
A 4×4 game has no setup worth a click, and the lobby's job is to start one, not to describe one.

`src/lobby-board.js` owns no rules and no search. Legality comes from `rules.js` through the same
`interaction.js` helpers every other surface uses, and Black is the same `bot-worker.js` the match
page runs — **do not write a second rules or bot implementation for the home page**; that is how two
surfaces quietly start playing different games.

**Open in the arena** inherits whatever is on that board, through the same
`sessionStorage['schness-arena-position']` handoff the library replay uses. Without JavaScript it is
still a plain link to the arena.

Home uses the game table (`table.css`), like the match and the puzzles: turn line, strip, board, strip,
whole in the window at every width. Beside it, or below it on a phone, stand three pictures of the rules,
**Play a friend**, and quiet links to the rules, puzzles, recorded games and arena.
There is no "play the bot" button, because the board is that game.

### What crosses on the wire

Two players act at once, so both screens must settle every crossing alone and alike:

- **The time is in the link** (`&clock=5%2B0`). It used to be White's last choice, and the guest is White half the time.
- **Two undo requests:** White's stands and Black's is dropped. Allowing both undid twice and stopped the match.
- **A move sent before a draw or resignation arrived** is still played on the other board. If it is mate, it is mate on both.
- **A draw accepted before a resignation arrived** is a draw on both. So are **two resignations**: neither player won.
- **A turn that never arrived** is up to two actions. `reconcileActions` takes both, if both are by the player who holds them.
- **A match that ended** is marked in its tab (`closeMatch`), so a reload does not wait for an opponent on a dead link.
- **Rematch** works out the next match id from this one (`rematchId`), so two presses meet in one room.

`e2e/online-match.spec.js` holds these. Random pairs of players found them; run such pairs after changing the protocol.

### Waiting for a friend happens on the table

An invitation used to be a card on an empty page. It now lies on the board (`.invite` in `table.css`), between both
strips: the code, the link and what the search is doing. The turn line says what to do, and the rail offers the bot and
the rules. When the friend comes, the board under it starts, and nothing moves. An expired link uses the same place.
`e2e/happy-paths.spec.js` holds the code, link and longest status inside the board at seven sizes.

### Small dialogs are one component

Play a friend, Sound and the keyboard list are `<dialog class="panel">` with a `.dialog-head`: name, cross, 28rem wide,
centred at every width. The name has `autofocus`, so no button is lit on opening. The replay has the same header; the
rules lesson keeps its own shape on the same surface. Style them in "Dialogs" in `table.css`, never by id.

### A picture of a game is played, not drawn

`src/pictures.js` makes the small still boards with arrows. The before and after on the Variants page
come from `applyAction` under that variant's own rules, so a picture cannot promise what a game does not
do; an example the rules refuse throws. `test/pictures.test.js` checks that each shows its own rule. A new
game in the first family needs an entry in `EXAMPLES`. The three pictures on the home page are still
drawings: change them by hand if the default game's rules change.

### Which way is forward matters to a puzzle

`viewsFor` in `src/puzzle-view.js` shows a puzzle from sixteen sides, but only four where a king wins by crossing: turning the
board a quarter would change which row wins. The generator (`engine-deep/src/bin/mates.rs`) also leaves out a mate when
crossing wins as fast, because the page asks for mate and would refuse the winning move. `test/collections.test.js` checks both sets.

### What a player may not do is said on the board

Where a drop may check but not mate, `refusedDrops` stripes only the mating squares. Where the two actions need different
pieces, choosing the one that acted says so (`isResting`). A new rule that forbids an action needs words of its own there.

### The arena board gives way to the window

The turn line, both reserves and the board are one thing to look at, so they are on screen together.
`table.css` sizes them as it does for a match; `e2e/find-your-way.spec.js` fails if either reserve leaves
the window at 1280×720 or 412×839, or if a longer message moves the board. Setup and rules sit in the
rail, which follows the table on a phone.

### Destinations are links, and the header is one row in one order

**Every page-to-page destination is an `<a href>`.** The only one on the whole site used to be
`./watch.html`; `library.html`, `puzzles.html` and `game.html` were reached through
`window.location.assign()` in `src/lobby.js`, so there was no cmd-click, no middle-click, no
copy-link-address, no hover preview, screen readers announced "button" where a link belonged, and
nothing crawled past the lobby. `#play-online` stays a `<button>`: it opens a dialog, and it is the
one control that has to go dead when the browser goes offline.

One `<nav>`, the same destinations, on all six pages. Land on the library and there is a way
onward that is not the back button.

**Header order is brand · page controls · rule · language, everywhere.** It was language · theme ·
Rules on the lobby and Rules · language · theme on the arena and the library, so muscle memory broke
on every navigation. The language switch sits after a hairline rule because it is a different kind of
decision from the two page controls. `src/i18n.js` appends its button rather than inserting it before
the theme toggle, which is what produced the second order.

**The wordmark never shrinks.** `header` was a nowrap flex row where `.brand` was `flex: 0 1 auto`
and `.header-actions` was `flex: 0 0 auto`, so at 390px the nav won the row and the brand collapsed
to **zero width** — it did not truncate, it disappeared, and a phone rule then deleted it outright
below 480px. The brand is `flex: 0 0 auto` now; below 760px the nav takes a row of its own instead.
Measured in Chromium at 1440, 390, 360 and 320px in both languages, because the sheet said
`flex: 0 1 auto` and that reads as fine.

On the match page at phone width the nav is **clipped, not removed** — same mechanism as the reserve
labels and the toast beside it. A match is the one screen where leaving is not the job, and every row
above the board costs it the axis that is already scarce.

**The page title is the `h1`; the brand is a link.** Every page's `h1` was "Schness", with the real
title as an `h2`, so heading navigation announced the site name five times and never the page. The
match page's `h1` is read but not shown: the board is the page, and a visible title would cost it a
row on a phone.

### The board is one object, drawn one way

A 6px `--ink` frame, a `--radius-card` corner, and no shadow — on the game page, in the arena, in a
replay, in a puzzle and inside the rules dialog. It was drawn two ways: an 8px frame, `.65rem` and a
two-layer shadow on `.board`, against a 1px hairline, `.3rem` and none on the match board. It is
the most identifying object on the site, so the board in the dialog that teaches the game and the
board you play on cannot look like they come from different products.

`--board-light` / `--board-dark` are the board, full stop. Five page classes used to override them to
a grey `#dde2de` / `#7f9286` pair 2.5:1 apart, so the token in `:root` described a board that never
shipped and the one that did read as a placeholder. They are 4.0:1 and 4.2:1 apart now.

Square states are drawn on top of the board, never by repainting it: selected is an inset ring,
a legal move is a centre dot, a capture is an ember ring, a drop target is a dashed ember outline.
Check tints the square and adds a chip. `test/shell.test.js` fails if any page restates the frame.

Pieces are `<img>` at **82%** of the square and cast no resting shadow — the artwork carries its own
outline. The Georgia/Unicode glyph path that preceded the SVGs was still in the sheet, with font
sizes, `--piece-color` and four-way `text-shadow` outlines that drew nothing at all. The set is
Chessnut, unmodified, and `THIRD_PARTY_NOTICES.md` says why that is a decision rather than an
oversight.

### The mark is two hooks

Two equal paths, one turned half a turn from the other: the two sides of the board, and together an S.
Chosen by Cyril on 2026-12-24 from eight drawings; it replaced the board with its corner missing.

- **Drawn paths, no font.** An earlier letter mark was set in Arial, so the installed icon was
  whatever the system decided Arial was.
- **The corners are round** because a square S reads as a 5.
- **Drawn on a 16 by 16 grid**, so the favicon is the logo itself.
- **The header and the favicon are the same two colours.** The header mark is inline SVG using
  `var(--ink)` and `var(--accent)`; `icon.svg` carries the same two hexes, with a
  `prefers-color-scheme` block so ink does not vanish on a dark tab. `test/i18n.test.js` checks it.
- **The app icons sit on paper**, and the maskable one has a wider margin for round masks.

Nobody has searched for similar trademarks.

### The scale is three radii, two elevations and two weights

Seventeen radii and thirty-one shadows is not a scale, it is a history: every decision ever made was
still in the sheet, and later rules switched earlier ones off rather than replacing them.

- **Radii:** `--radius-control` 6px, `--radius-card` 10px, `--radius-dialog` 16px, plus
  `--radius-pill` for pills and `50%` for dots. Nothing else.
- **Elevation:** `--shadow-dialog` for a dialog or a floating panel, `--shadow-lift` (a
  `drop-shadow()` filter) for a piece in flight. **Everything at rest gets a hairline border and no
  shadow.** A ring is an `outline`, never a `0 0 0 Npx` box-shadow — those read as elevation in any
  count of the sheet and behave differently under a border radius.
- **Weights:** 400 for anything you read, 640 for the things that label it. A third weight is a
  decision nobody made on purpose.
- **Type:** one `--font-sans` stack with the Japanese faces *appended*, never swapped in. `Inter` was
  named first and never loaded — there is no `@font-face` and the CSP blocks a CDN — so it only ever
  flattered a mockup, while a `[lang="ja"]` rule replaced the whole stack and rendered "Sharp v2" and
  "3+2" in a different face from the English site. Notation, clocks and ply counts use `--font-mono`
  with `tabular-nums`.

Guarded by `test/design-tokens.test.js`, which reads every `border-radius`, `box-shadow` and
`font-weight` in both sheets rather than naming selectors.

Everything tappable is ≥44px tall on a phone. Before that rule the header buttons were 33px and the
Moves toggle was 43×14. A second round came from measuring in a browser rather than reading the
sheet: Copy on the invite card was 31px, its link field 14, Cancel 37, and a reserve tile 38 on a
320px phone. `test/shell.test.js` can only name selectors, so **it will not catch the next one** —
measure computed heights in Chromium when you add a control. Reserve tiles may shrink in width on a
short screen to buy the board height; the target height is not negotiable.

### The board is a grid all the way down

`#board` is `role="grid"`, so it holds four `role="row"` elements holding four `role="gridcell"`
buttons each. It was sixteen bare buttons under the grid role for a long time — a critical axe
violation, and a screen reader got no row or column position out of it. `aria-activedescendant`
needs the composite role, so dropping `role="grid"` was not the way out.

The rows are **real layout elements**, `display: grid` with four columns inside a four-row board.
`display: contents` would have been the smaller diff and browsers have dropped such elements from
the accessibility tree — the exact class of change that passes a source check and helps nobody.

The consequence to know: the checkerboard cannot use a flat `nth-child(8n+…)` run any more. It is
`.board-row:nth-child(odd) .square:nth-child(even)` and its mirror. Get that wrong and the board
paints plain, so a test pins both. Verified in Chromium: sixteen equal cells in four rows, the same
eight squares dark as before, and the accessibility tree reporting grid → row → gridcell.

### Hide from the screen, not from the accessibility tree

The phone layout clips redundant labels (`position:absolute` + `clip`) rather than `display:none`.
The reserve banks are named through `aria-labelledby` on those labels, and the toast is the
`role="status"` live region that announces the opponent's move. Guarded by `test/shell.test.js`.

### Nothing opens the rules for you

The rules dialog opens from the Rules button and nowhere else. It used to open modally over the
board the first time you played, which contradicted "starts instantly" and left the board
unclickable.

**It was doing it again.** The auto-open moved out of `lobby.js` and into `rules-modal.js` as
`initTutorial({ autoStart: document.body.classList.contains('lobby-page') })`, and the test that
guards this named two files by hand, so it went on passing while the lobby opened the dialog on
every first visit. Now that the lobby has a real board, that dialog covered a game that had already
started. `autoStart` defaults to `false` and the test reads `rules-modal.js` and `tutorial.js` too.
First-run guidance is the board itself, the turn line under it, and Rules in the header.

### The clock is one clock, kept by two players

`main.js` `chargeClock`, `src/clock.js` `adoptReport`. Whoever just moved is charged, on both screens,
for the time since the clock last changed hands; and the move itself carries the mover's own account
of both clocks (`clock` on the action message), which the receiver adopts for the mover's side only,
capped at its own view plus `SYNC_TOLERANCE` (3s). Each side is the authority on its own time — it
alone knows when it pressed the clock — and the cap is what a lying peer is limited to gaining per
move. A message without the field (an older cached build) or with a malformed one leaves the local
view alone, so mixed builds still play.

A flag is a message too. Your own clock reaching zero is yours to call, at once, and it is sent as
`control { kind: 'flag', side }`. The opponent's clock on your screen runs one network trip behind
theirs, so their screen calls it first; yours calls it only after the tolerance, as the fallback for a
peer that never does. A claim that *you* flagged is checked against your own clock before it is
believed. A move that arrives after the match has ended is ignored rather than applied over it.

Both king placements are timed, on both screens. The clock stops only when the match is over.

Before this the receiving side charged nobody: `receivePeerAction` never touched the clock, so each
player's own clock paid for both sides' thinking between their own moves, and the opponent's clock on
screen jumped back up on every move. The earlier note in this file that the two sides "drift by
one-way latency per move" understated it. Guarded by `test/clock.test.js`, which replays the protocol
over eighty plies at 250ms latency and asserts the two views never part by more than the tolerance,
and by `test/shell.test.js`. **Not verified with two real peers** — nothing in this sandbox can be.

### A match ends in one place, once

`main.js` `endMatch`. Resignation, time, an agreed draw, a claim and a protocol fault all go through
it, and the first one stands: a later flag, accept or claim returns false and changes nothing.
`settleMatch` is what must stop with the match, however it ended, a mate on the board included:
the clock, the bot's search, open offers, the rejoin. Before this each ending set its own flag and
stopped a different subset, so a resignation later became a loss on time or a draw, the bot moved
after you resigned, and the loser was offered "Claim the win" when the winner left.

`disconnected` is not an ending. It suspends the match and `endMatch({ reason: 'left' })` is what a
claim does. `expireOffers` removes a take-back offer on the next
ply and every offer at the end. Guarded by `e2e/match-ending.spec.js` and `e2e/online-match.spec.js`.

### An interrupted online match resumes from two records

`src/match.js`. Each tab keeps its own record in `sessionStorage` under the match id. When a peer
drops, the one who stayed leaves the room and joins it again after a second (p2p-core closes a
pairing for good, and trystero hands back the dying room for about 100ms). On pairing, both send
`control { kind: 'resume', match }`. **A peer's record is input, not truth**: it is replayed through
the rules, and may add one turn to ours, only actions that were theirs to take. Colours come from the
record, not from the new pairing. A peer with no record adopts the one it is sent. Anything else stops
the game with nobody losing it. An older cached build ignores `resume`, and that pair stops too.

`clock` is accepted from White once, before the first move; later it would refill a clock.

A record is heard **once per pairing**, or a peer could refill its clock by a tolerance at a time, and a
record of a finished game is refused, because an ended match is never kept.

### Offers that cross have one meaning

Two draw offers are an agreement. A take-back needs three messages: request, `takeback-allow`, and
`takeback-done` from the asker, who acts first. The side that allowed it cannot move until it hears
`takeback-done` or a move; a move means the asker played on, and the take-back is off.

### The match page is one table

`game.html` holds a turn line, their strip, the board and your strip, in that order, and the whole of
it fits the window. `table.css` owns the layout. `--around` is the height of everything that is not
board, and the board takes what is left, so adding a row means adding it to `--around` or the reserve
goes back under the fold. A rail stands beside the table from 900px; below that, or in a short window,
the same rail is a sheet that `body[data-sheet="moves|talk"]` opens from the dock. A phone on its side
puts the reserves either side of the board. `e2e/game-table.spec.js` measures eight window sizes, for
a bot game and for an online game with clocks.

`puzzles.html` uses the same table, with `table-ui.js` drawing the parts both pages share. Its rail has
nothing to hide, so below 900px it follows the table (`data-flow`) instead of becoming a sheet, and the
dock holds Hint, Answer and Skip. Only a page with a `.gh-room` hides the site links on a phone.

### Home's header and board arrive with the page

`index.html` alone draws them: the opening board, both reserves with their pieces as inline SVG, "Loading the
game", and the style rules they need in one `<style>`, 12 KB in all when compressed. The style sheets and
`update.js` are linked **below the board**, because a link or script above it would hold it back.
**After changing how the header or board looks, run `node scripts/write-first-paint.js`** (needs Chromium). It
copies the rules from the real sheets and writes their hash into the page's `style-src`; do not edit them by
hand. `e2e/first-visit.spec.js` loads the page with nothing else and compares it with the finished one.
`lobby-board.js` leaves the drawn reserves alone until its own images are decoded, or the pieces blink.

Every page lists all its
scripts as `modulepreload` links, so they are fetched together and not one import level at a time. **After
changing an import, run `node scripts/write-preloads.js`**; `test/preloads.test.js` fails until you do.

`bot-worker.js` loads both engines at once. To a worker named `says-ready` it posts `{ ready: true }` when they
are in, or have failed and JavaScript will answer; that redraws the words only, never the board under a finger. Until then the bot's level reads "Loading…", and on its turn the line says it is loading.

### Everything speaks in the turn line

One place says what to do, what happened and what is being asked, and holds the answer: whose turn it
is, check, a refused drop, a draw or undo offer, resigning, a lost connection, a stopped bot, the
result. `turn-line.js` has the words for a game in progress, `outcomeSummary` the words for a finished
one, `question()` in `main.js` what must be settled first. **Nothing covers the board or pushes it.**
The line has a fixed height, so its words cannot move the board. Below 900px the board
narrows with a short window, and only the board and the plain strips may narrow with it: the filled box
(`ask`, `end`), a turn line with buttons, the dock, a `data-flow` rail and the editor's palettes are `--wide`, the window's width.
`e2e/game-table.spec.js` measures the box, `e2e/pages-on-the-table.spec.js` the buttons, lists and names. Before this the result covered the
mated king, and a draw offer arrived only inside a closed chat, where a phone showed nothing.

It is a live region, which is how an ending is read out; focus does not move. `setText` writes only what
changed, and a countdown is read once, not every second. The `#announcement` region still reads out the
opponent's move and is clipped, not removed. An offer in the talk log is a record without buttons.

### Marks count the actions of a turn

`pipMarks` draws one mark per action beside whoever is on move: left, used, or lost to a check. The
label says the same in words, because shape and colour alone reach nobody using a screen reader.
A captured piece flies to the reserve that gained it: the capturer's in Double time, its owner's in
Classic.

### The call never outranks the game

The rail is a place to talk during a match, not a video app with a board in it.

- **Text chat is on from the first move; mic and camera are off until pressed.** A match must never
  open with a live microphone. `test/shell.test.js` reads the markup for both toggles, and a
  Playwright check stubs `getUserMedia` and asserts it is not called on load, in either mode.
- **Permission is asked once, when the button is pressed, and the reason is on screen before the
  browser prompt appears** — `explainMedia()` paints `MEDIA_REASONS[kind]` and waits two frames,
  which is well inside the transient activation the gesture grants. A permission dialog with no
  reason in front of it is a dialog people decline.
- **An "On air" badge whenever you are sending**, in the rail and in the tab title. The tab you are
  not looking at is exactly where "am I still being heard?" comes up. `onAirTitle` is idempotent, so
  rewriting it on every change never stacks.
- **The interface says it is peer-to-peer**, and would say the opposite just as plainly.
  `connectionReport()` in `net.js` reads the selected candidate pair off the real peer connection —
  relayed or not, and the round-trip time. With no peer connection at all the match is on the fallback relay.
- **Degrade in order: video, then audio, never the clock.** `nextDegradation()` is pure and tested;
  a test also checks that nothing in that path touches the clock.
- **On a phone the talk is a sheet.** The dock button that opens it carries the last message, so
  something said is seen without opening anything.

**None of this has run between two real peers.** Chat, voice and the connection report all need a
network this sandbox cannot reach.

### Chat belongs to a match, not to a mode

`mode` is already `'online'` from the moment the invite card goes up, so anything keyed off it alone
is also true in the waiting room. `matchChat.hidden = mode !== 'online'` put a chat panel — a "Chat"
button, on a phone — on the waiting screen on any render that happened to run there, which is why it
appeared intermittently rather than always: nothing renders on that screen until something makes it.
Crossing the 899px chat breakpoint was enough.

There is one predicate now, `chatAvailable()`, and it requires `network?.matched`. Both the panel's
visibility and `canTextChat()` go through it. Guarded by `test/shell.test.js`.

---

## The search, and why the engine has two of some functions

A 30-ply self-play at the hardest depth took **43.6 seconds** and one single move took **11.2** — on
a server CPU, so several times that on a phone, behind nothing but a pulsing dot. It also got worse
the longer a game ran. It is 10.1 seconds now, and the worst move 3.6, with the late game 8.9×
faster than it was. None of it changed how the bot plays.

Three things were wrong, all of them in the hottest loop in the app:

1. **The search re-validated its own moves.** `applyAction` re-derives the whole legal move list and
   string-matches the action against it. That is exactly right for a move arriving from a peer — the
   list is the security boundary there — and pure waste one line after the search generated the move
   itself. Hence `applyLegalAction`, and `legalActionsUnchecked` for the same reason on
   `validatePosition`. **Only the bot may use either** — `test/decisions.test.js` fails if any other
   module so much as names them, because a comment is not a guard and the next agent reaching for
   something faster on the network path would find exactly these.
2. **The repetition map was copied per candidate move.** It grows by one entry every ply, so cloning
   it thirty-odd times per node made the bot slower the longer the game ran — for a map the legality
   filter never reads. This step was then made redundant by step 3, which removed those clones
   altogether, and the "share it when the copy is a throwaway" path it introduced was dead code
   until it was deleted. **What remains: `applyLegalAction` still copies the map once per node**, so
   the search still slows as a game lengthens — measured at 1.9× the time with a 150-entry map
   against an empty one, at depth 4. The Log line that said it no longer degrades was wrong.
3. **Legality cloned an entire position to ask a question about the board.** It is `boardAfter` plus
   `boardInCheck` now — one `slice` of the board. That is safe because **occupants are frozen shared
   values**: exactly eight exist (`occupantOf`), every board points at them, and a write throws.
   It was a comment ("occupants are replaced, never mutated, everywhere in this engine") first; the
   comment was true and unenforced, and enforcing it also let `clonePosition` stop spreading sixteen
   objects per node, which is another 1.2× on the search. `test/rules.test.js` pins the identity
   sharing and the throw. `attacksSquare` answers on the first hit instead of building an array to
   call `.includes` on it.

**How this was made safe, and how to make the next one safe.** Every step was checked two ways: an
equivalence harness comparing the live engine against a frozen copy over 21,215 positions from 400
seeded games (zero mismatches), and a fingerprint of the 30 moves a self-play chooses, which did not
move once across all three changes. `test/rules.test.js` now carries the durable half of that: perft
counts to depth 4 (4 / 16 / 558 / 17,896) and a test that the unguarded shortcuts agree with the
guarded entry points to depth 3. **Nothing else in the suite would catch an engine that quietly
plays a different game.** If you change the rules on purpose, recompute the perft numbers and say so
here.

The perft numbers were later recounted by an implementation written from the rules dialog alone,
without reference to `rules.js`, and agree through depth 5 (457,568). So they pin what the dialog
says, not merely what the engine did.

**The transposition table stores bounds correctly.** A node cut off by alpha-beta has produced an
upper or lower bound, not necessarily an exact value. Cache entries therefore carry `exact`,
`lower`, or `upper`; a lookup tightens the current search window and returns immediately only
when the entry is exact or closes that window. The old table treated every cutoff as exact, which
changed the chosen depth-4 move in sampled positions. `chooseAction(..., { useCache: false })`
provides a slow reference path, and `test/bot.test.js` checks cached and uncached search agree.

### House variants change what an action does, not only what is legal

`HOUSE_VARIANTS` (Turncoat, Four in line, Over the edge, Double time) live beside `VARIANTS`, not inside it:
`VARIANTS` is also the list the native Rust engine and its contract must implement. Look rules up with
`variantRules(id)`. Turncoat and Over the edge change squares other than the action's own two, so the
pin and evasion shortcuts in move generation do not hold for them; `RESHAPING` in `rules.js` sends them
through a try-every-action path, and `makeSearchAction` records the extra squares so undo is exact. A
new rule of that kind must join `RESHAPING`, or the bot will play illegal moves.

In Double time **`position.turn` does not always change after an action**. `research.more` is how many
more actions the player to move has after this one; it is part of the repetition key. Code that needs
who just acted must not assume it was the other side. `banksCaptures(rules)` is the one test for "a
captured piece joins the capturer"; do not compare `experiment` with `capture-bank` for that.

`DOUBLE_VARIANTS` are Double time with switches: `dropLimit`, `kings` and `opening` (`DOUBLE_TIME_OPTIONS`). **The phase
names the king being placed, not `position.turn`**: under `one-for-both` White places Black's king too. Then comes the phase
`choose-side`, one action by Black, whose `to` is the king of the side they want. Colours never change hands: taking White's side
makes the kings trade files and Black start. So seats, clocks, orientation and the online protocol need no change. Ask
`settingKings(position)`, not `phase.startsWith('place-')`, whether a tap on a square is a whole action. A build older than
this treats these links as no game.

### The shipped bot has a WebAssembly twin

`engine-wasm/` compiles to `assets/bot.wasm` (32 KB), loaded by `bot-worker.js` through
`src/wasm-bot.js`. It plays **the same move with the same score** as the reference search in `bot.js`,
so levels and recorded behaviour are unchanged. It handles Classic and unrestricted drops at the
fixed depths live play uses, and declines everything else; JavaScript then answers, as it does until
the module loads or if it cannot. **Change evaluation, move order or legality in `src/` and the
module must change with it**: `test/wasm-bot.test.js` compares the two. The binary is committed
because the site has no build step; `engine-wasm/README.md` has the command.

The pages' CSP is unchanged. The module is compiled inside the worker, which does not inherit a
policy set by the page's meta tag (`e2e/wasm-bot.spec.js`, Chromium). If a browser disagrees, it falls
back to JavaScript.

`engine-rust/` is a different thing: the native research engine.

### Deep is a separate, stronger engine

`engine-deep/` compiles to `assets/deep.wasm`. It is not a twin of the JavaScript bot: it has its own
evaluation, and only its rules must match `src/rules.js` (`test/deep-engine.test.js` compares legal actions,
resulting positions and repetition keys on every preset). Rules are independent switches in `Rules`
(`position.rs`), set before a game; the search does not know which game it plays.

It plays every bot level in the bot game and the Bot Arena. **Level N searches N actions ahead**, and starts
each action with an empty table: leftovers would let it see further than its number and change its moves, so
"level 5" would stop meaning one thing. A 10-second stop exists only to protect a slow device. "Deep" has no
depth limit; it uses one second, keeps its table, and **its moves are not reproducible**. The bot game stores
its level and defaults to level 3. The last level chosen on any page is the one every page uses.

If the engine cannot load, or `engineRules` returns null for the ruleset, the JavaScript bot answers, at most
four deep. Learning, Steady and Sharp are that bot's depths 2, 3 and 4, and remain the names in tournament
records. A level is not the same strength as the JavaScript bot at that depth. The evaluation weights are
a sum: one row of `engine-deep/src/weights.rs` for every ruleset and one for each switch it uses, so a combination
nobody tuned still gets some. `scripts/tune-deep-weights.py` writes that file from the engine's own games.

`research/engine-js/` is the same engine in JavaScript, only to measure what Rust brings. The site never imports it,
and `npm test` does not run its comparison, so a change to `engine-deep/` need not be made there.
`scripts/bench-deep-engine.js` stops if the two no longer search the same tree.

## Testing

Pure modules get real unit tests. DOM behaviour that cannot be unit-tested is guarded by asserting
against the source or the stylesheet — blunt, but it catches the specific regression it names, and
each such test says which failure it is protecting against.

`e2e/online-connect.spec.js` needs live public relays and fails in a sandbox whose proxy refuses
them; `e2e/online-tabs.spec.js` covers matchmaking and the move channel without any relay.

Desktop and mobile Playwright stories run in CI, including the UI migration's
language/theme overflow and tap-target checks. **A class appearing is not proof a thing works** — the piece
animation passed that bar while doing nothing at all. Measure the effect, not the trigger.

---

## The privacy page says what the code does

`privacy.html` has English and Japanese on one page, with no script. It names no person and no address: the owner chose
that. **Change it in the same commit** when you change what is stored (`settings.js`, `saved-games.js`, `match.js`,
`puzzle-ui.js`), who a match contacts (`net.js`, the relays and STUN servers in `vendor/p2p-core`), or what passes through
the relay. It is linked from the home page, from "Play a friend" before the first connection, and from the talk panel.

## Deploying

Pages receives only what the app loads: `pages.yml` copies the pages, styles, `assets`, `data`, `src`
and `vendor` to `_site` (5 MB), with `robots.txt` and `sitemap.xml`. Pages serves `404.html` at any wrong address,
so its paths start at the root; it is not in `SHELL`. It used to upload the whole repository, research included. A new
top-level file or folder the app needs has to be added there; `test/shell.test.js` checks `SHELL`.

`master` → GitHub Actions → GitHub Pages → `schness.com` (see `CNAME`; DNS points at Pages' anycast
IPs). A Netlify site is also linked to the repo from Netlify's dashboard — it adds three neutral
checks to every PR and serves nothing anyone visits. There is no Netlify config in the repo.

---

## Known gaps

Honest list of what is not done and what cannot be checked from a sandbox:

- **There is no TURN server, so voice and video fail where direct links are blocked.** The game and the chat go through
  the fallback relay there, once the Worker lists this site; that has run against a local copy of the Worker only.
- **Relay liveness is unverified.** The ten relays are taken on trystero's authority. Prune dead
  ones from the *end* of the list only, and only after checking with real network access.
- **Resuming has only run between two tabs of one browser.** The countdown, the claim and a reload
  by either colour are covered end to end there. The same over WebRTC and live relays is unverified,
  as are the room-full and expired cards.
- **A lost connection can still split a result.** If it drops exactly on the mating move, the mated player
  never sees the mate and can claim the win a minute later. Each reload also restarts that minute.
- **A draw agreed while the last move is still travelling** ends as a draw for both, but one player's list can hold a
  move more. Everything else that crosses is settled; see "What crosses on the wire".
- **Chat and voice are untested** for the same reason.
- **No real device has run this.** Every layout judgement is Chromium at a phone viewport.
- **Install behaviour is structural only** — whether iOS launches standalone and whether Android
  shows the rich install dialog both need hardware.
- **Sound design.** There are cues and they are off until asked for, but nothing here is composed;
  it is the largest remaining gap in game feel and it cannot be judged from a sandbox.
- **The online clock has never run between two real peers.** The protocol is in "The clock is one
  clock" and is exercised by a replay in the suite; a real match on a real network is what would
  confirm it.
- **A takeback does not refund clock time**, on purpose. It restarts the mover's clock at the moment
  of the takeback.
- **Sharp v2 repetition behavior needs measurement.** Sharp v1 drew 187 of 208 full-tournament
  self-play games, so v2 now breaks equal-score ties toward the least-repeated immediate result.
  Tournament run 2 must establish whether this reduces repetition without converting draws into
  losses. A general contempt score remains deliberately unimplemented.

---

## Log

Newest first. One line per decision that changed how the app behaves.

- Bot levels are search depths, 1 to 10, plus Deep; the bot game has a level select. It defaulted to Deep until 2026-12-24, now level 3.
- Deep knows every preset.
- Deep, a time-limited engine, joins the Bot Arena, and so does Double time (DEVLOG, 2026-12-23).
- Three house variants join the Bot Arena; "no repeats" was tried and dropped (DEVLOG, 2026-12-23).
- The bot answers from WebAssembly for Classic, move for move the same as JavaScript.
- Match endings have one owner, an online match survives a reload, and only the app is deployed.
- Online play runs on vendored p2p-core: same wire, so old builds still pair; two tabs of one
  browser and a local `p2p-core serve` now pair too.

- The lobby's rule strip, setup disclosure, strength radios, settings dialog, the `.mini-board`, the
  hidden rules figure and `initSettings` are gone from the sheet and the markup, not just switched
  off; the reduced-motion block is now checked as a rule rather than as a list of two.

- One cache-busting number, `CACHE`: the 31 hand-maintained `?v=` strings are gone, and removing
  them made the module precache work for the first time.

- `puzzles.html` joins the rest of the design: its board no longer sits under the fixed action bar,
  and its empty states are translatable rather than CSS literals. **The board is not capped by
  viewport height.** An earlier pass sized the stage `min(100%, calc(100svh - 32rem))` to clear that
  bar, which cost the board a third of itself on a phone (332px at 390x844, 188px at 390x700, 128px
  at 360x640) and bought nothing — the page scrolls at every mobile height, so the cap never made
  anything fit. A fixed bar is cleared by reserving space below the content, not by shrinking it.
  Guarded by an e2e test that asserts the board fills the available width at four heights and that
  nothing in the flow sits under the bar or the feedback strip.

- Accessibility is audited by axe-core in CI across five pages, two themes and every dialog, with
  the focus ring, dialog focus and the theme switch checked separately.

- Check and checkmate are Japanese on the Japanese site, and the language switch names the language
  rather than the country.

- **A dialog is one component, not six instances.** The rule that centres a dialog
  used to sit inside `@media (min-width: 761px)`, so below that nothing centred anything and the
  margin fell back to `0`. Four dialogs escaped only because each had separately been given a
  full-screen rule; `#online-setup` had none, and opened at x:0, y:0 on a phone — measured at
  390x844 with 31px spare to its right and 554px below. The centring rule is unconditional now, and
  size is a class on the element — today only `.is-full` — never a per-dialog media query. Guarded
  by an e2e test that measures each dialog's box at 390, 768 and 1440px; it was confirmed to fail
  against the shipped markup.

- **The invite dialog is centred at every width.** For one release it was a bottom sheet at ≤760px,
  on the reasoning that a sheet puts the primary action in the thumb zone. In use it read as
  displaced rather than deliberate: it is a small dialog — three radio buttons and a submit — and
  flush to the bottom edge a small box looks dropped, not placed. The `.is-sheet` class went with
  it rather than sitting in the sheet unused. If a sheet earns its place later it comes back as a
  class on the element, not as a rule on one dialog's id.

- **`.dialog-grab` is gone.** A 38x4 bar drawn below 760px in all five pages, with no `pointerdown`
  or `touchstart` handler bound to it anywhere in `src/`. It promised drag-to-dismiss and did
  nothing. The sheets are full height and carry a close button, so there was nothing to wire up —
  the promise was the defect.

- Four button roles replace seven rectangles, most of which had already stopped having any effect —
  and two orphaned declaration blocks that had silently broken the online time control.

- Library cards lead with a result swatch and the final position, and the archive can be sorted.

- The arena asks one seat question, puts the turn status above the board, splits replay from setup,
  and keeps a transcript you can read.

- The match rail: chat from the first move, mic and camera off until pressed with the reason stated
  before the prompt, an "On air" badge in the rail and the tab title, the link described honestly,
  degradation in the order video → audio → never the clock, and a focus mode.

- The three connection cards rebuilt, with a QR of the invite, one escalating status line that
  cannot change the card's height, a success rung that did not exist, and a forfeit claim that is
  disabled until it is actually claimable.

- The rules dialog opens at the top with its demo board whole, measured rather than eyeballed, and
  rule 1 gained the affordance the other three had.

- The lobby is a playable board above four cards, with a footer; the rules stopped opening
  themselves, which they had quietly resumed doing through `rules-modal.js`.

- Real links everywhere, one `<nav>`, one header order, a wordmark that cannot vanish, and an `h1`
  that names the page rather than the site.

- One board: a 6px ink frame and the real two-tone palette everywhere, square states drawn on top
  rather than by repainting, pieces at 82%, and the dead Unicode glyph path removed.


- One token system: ember accent doubling as the focus ring, three radii, two elevations, two
  weights, one font stack with the Japanese faces appended. `docs/DESIGN-PASS.md` is the brief.

- Sharp v2 avoids repetition only as an equal-score tie-break, and tournament schema 2 records the
  rules plus exact AI profiles; experiments and rejected alternatives live in `DEVLOG.md`.


- Alpha-beta transposition entries distinguish exact values from upper and lower bounds; the cached
  search is checked against an uncached reference path.

- A move carries the mover's clocks and the receiver adopts them within a tolerance; a flag is a
  message; both king placements are timed. The receiving side used to charge nobody.
- A time loss is reported as a time loss, not a resignation; the clock stops when the opponent
  drops; a takeback restarts the mover's clock and the bot worker; both pages carry a CSP.
- Occupants are frozen shared values, which enforces what step 3 of the search work assumed and
  takes another fifth off the search.
- A wait that has gone on too long says what it cannot rule out, instead of implying patience.
- The bot search is 4.3× faster; move generation is pinned by perft counts. (It still slows as a
  game lengthens — see "The search".)
- The end of a match arrives — the veil fades, the card rises — instead of being there on the next
  frame.
- The board exposes real rows and cells, and the rules dialog scrolls from a keyboard.
- Every control on the invite card, and reserve tiles on a small phone, reach the 44px target.
- The chat panel waits for a second player instead of for online mode, so it stops appearing in the
  waiting room.
- The waiting dots bounce far enough to be seen, and cross-fade instead of freezing under reduced
  motion.
- The accent moved from orange to plum, and accent tints stopped being hardcoded.
- Every activity indicator animates, including a loader for "Bot is thinking", which had none.
- The waiting dots and reconnect bar animate; the invite card no longer touches the action row.
- A captured piece flies to its owner's reserve, teaching the rule the dialog used to get backwards.
- Manifest gains screenshots, shortcuts and `id`; iOS standalone metas added; the lobby offers
  installation in place, only while there is a prompt to accept.
- Service worker revalidates and `CACHE` is bumped per shell change; the lobby self-reloads once on
  worker change.
- The capture rule in both rules dialogs corrected to match the engine.
- Pieces animate between squares, via a copy outside the rebuilt subtree.
- Home-screen icons: apple-touch PNG, and a maskable icon with its own safe zone.
- `--accent-text` split from `--accent`; `--muted` darkened; contrast measured in the suite.
- Open Graph cards on both pages, worded per page; theme-color matched to the real background.
- Relay pool widened to ten and made append-only; a dead pool is now reported to the player.
- Board capped by viewport height; landscape gets a two-column layout.
- Phone chrome trimmed to give the board the screen; tap targets raised to 44px.
- Lobby setup folded behind a disclosure; the rules dialog stopped opening itself.

Shared card padding is 20px on desktop and 16px on small phones; selectors must
beat nested legacy panel rules. Chessboard and reserve geometry are excluded.

Homepage rule-strip gaps are 1px: its background supplies hairline dividers, not
spacing. Increasing its gap exposes broad brown bands between the tutorial cards.

An advantage rail is unknown while a new estimate is pending or unavailable: hide
its fill, clear numeric ARIA state, and discard cancelled worker replies. Tutorial
links use `--link`, mapped to the contrast-tested `--accent-text` theme token.


The homepage tutorial list owns the divider before its adjacent playable demo;
the demo must not add a second top border.

## 2026-09-13 — Shared spacing and modal placement

All desktop dialogs use native fixed viewport centering rather than per-page offsets. Selects retain native interaction but draw a self-hosted inset chevron because browser-native arrows cannot be consistently repositioned. Reserve spacing is applied around shared stage seats, not inside piece icons or board squares.

## 2026-09-14 — Explicit human color choice

Bot Arena exposes one seat selector — White, Black, or watch two bots — and a strength control for each side that actually has a bot on it. It used to ask the same question three times: a Play as select plus a White seat select plus a Black seat select. Changing seat mid-game starts a fresh game and preserves the bot strength; **before the first move it does not**, because there is nothing to throw away and a position imported from the library is exactly that case. Black waits for White's bot king placement before placing their own king. Added pure seat-selection unit tests and browser coverage for both colors.

## 2026-09-14 — Rules and practice in one place

Removed the homepage tutorial strip. A single shared Rules modal now contains the rules and playable king-placement, deployment and capture lessons, using the existing board and bot worker. Rules is present in every page header. Closing the modal cancels pending tutorial replies without affecting the actual match. First homepage visits can still start learning; invite pages never auto-open it. Browser coverage exercises the tutorial from all five pages.

Move-history surfaces also offer a persistent Coordinates toggle. The shared board renderer draws small top-right algebraic labels; labels follow logical squares, remain pointer-transparent and do not interfere with dragging.

`rules-modal` owns Rules opening, tutorial initialization and synchronized coordinate toggles on all pages. Modal HTML is rendered statically so navigation remains discoverable without JS and no HTML-string injection is needed.

## 2026-09-14 — Immediate tutorial board and contextual rule actions

Opening Rules now immediately initializes the current playable lesson, without a second activation step. Each Try it button sits directly after its explanation in the numbered list. Removed the separate lesson button cluster and hid the redundant close-demo control; closing Rules still cancels tutorial work. Added all-page browser checks for immediate board visibility and button-to-rule associations.

Removed the separate gotchas section; the no-check-on-deployment restriction remains directly in Move or deploy so the simplified modal does not omit a core rule.

Coordinates now use a checkbox beside move histories and start unchecked on every page. Tutorial drag ghosts are appended inside the native dialog's top layer, preventing them disappearing behind the modal when their source is hidden.

## 2026-09-15 — Coordinates belong to move-history surfaces

Do not expose the coordinate preference in the Rules tutorial. The control is useful when following notation and therefore belongs beside actual move lists, while the tutorial should minimize unrelated controls.

## 2026-09-16 — Repeat peer discovery while waiting

`net.js` periodically broadcasts versioned waiting announcements until matched or closed. A single initial hello cannot be trusted when browser initialization and WebRTC peer callbacks race. Keep discovery retransmission separate from game packets; it must stop when leaving and must never alter an active match. The browser smoke test needs two isolated contexts and the exact same invite URL.

## 2026-10-23 — Checking drops is a ruleset, not a hidden bot exception

The first rules experiment permits a piece deployed from reserve to give check. Canonical Schness
still forbids it. The choice lives on every engine position as `rules.allowCheckingDrops`, is part
of the repetition/peer position key, survives cloning, and is written into each tournament game and
manifest. Missing rules metadata, and a `game.html` link with no `variant`, mean canonical Schness so old links, fixtures, and archived games
remain readable.

The tournament workflow owns the first public toggle because viability should be measured before the
variant is offered as a player-facing matchmaking choice. An experiment branch matching
`experiment/checking-drops-*` runs the full 1,040-game checking-drops tournament automatically;
manual runs expose the same boolean input. Aggregation rejects mixed-ruleset shards rather than
silently producing invalid comparisons.

### Deployment variant research (2026-10-23)

The research-only presets and screening gate are documented in
`docs/deployment-variant-experiments.md`. `research-variants.yml` runs ten balanced pilots and
conditionally expands promising candidates. Research-only position state tracks capped completed
turns and which owned pieces have ever deployed. Only rights relevant to each preset enter its
position key; clone/apply preserve the state. Canonical keys remain compatible. Full setup permits
only quiet placements until both banks are empty; blocked setup is a distinct draw. Black-first
setup transcripts carry actual movers rather than relying on ply parity. None of these presets
is selectable in public matchmaking. Results must not mix distinct rulesets, and pilot/full games
must not be pooled because full runs include the pilot schedule prefix.

The first suite completed successfully (Actions 39946077456). Full quiet setup with White starting
is the preferred human-playtest candidate; recurring protection is more decisive but favors Black,
especially at equal strength. Canonical remained the default then; Double time replaced it on 2026-12-24. Results and limitations are recorded
in `docs/deployment-variant-results.md`; borderline 80-game pilots are not definitive rejections.

### Variant research wave 2 (2026-10-24)

`research-variants-v2.yml` runs fourteen presets across three new seeds, combining pilot results
before candidate promotion. Details and gate: `docs/variant-wave2-experiments.md`. Per-player
checking-drop budgets and cooldown flags are copied independently and enter relevant position
keys. Existing quiet-return keys exclude these unrelated new fields. Quiet-first-turn limits
exclude king placement. Mutual deployment gates unlock permanently based on distinct pieces
previously deployed. No-drop-mate rejects a checking drop only when no legal reply exists.
Private home-rank armies are independently sampled before reveal; saved six-drop serialization
is for replay, never a sequence of informed setup choices. Hidden setup is not strategic AI.

### Every variant is playable online (2026-12-24)

The invitation link carries the ruleset: `game.html?game=<id>&mode=online&variant=<id>`. A link with no
variant is Classic, so old links keep their meaning; an unknown variant is not a game. Both players
derive everything from that link and nothing about the rules is negotiated over the wire.

- **Hidden armies are seeded from the match id** (`matchSeed`), so both screens deal the same ones.
  Change how the seed or `hiddenSetupPlacements` works and two builds deal different armies.
- **Dealt drops are not sent.** `playOn` adds them to the history marked `dealt`; `chosenActions` leaves
  them out of what is reconciled, and `replayActions` deals them again. Undo stops at them.
- **A turn is not an action.** History entries carry `mover`, and `pairMoves` puts every action of one
  turn in one cell. The clock adds its increment only when the turn passes.
- **A build older than this ignores `variant`** and plays Classic, so the two boards disagree at the first
  action one of them refuses. Reloading the old page fixes it.

`variant-results.js` holds bot-against-bot counts copied from `research/variant-results-l5.json`; a test
compares them. Changing a ruleset makes its row stale: run `scripts/measure-variant-results.js` again.

### Mixes (2026-12-25)

`mix-` and one letter a switch, in the order of `MIX_SWITCHES`, names a ruleset (`mix-2kcx`). Links, saved games and
online matches carry that id, so **a letter never changes its meaning and the order never changes**. A mix that already
had a name keeps the old id. `rules.js` reads switches through `captureRule`, `actsTwice` and `reshapesBoard`, never by
comparing `experiment`, which only names the older rulesets. `test/mix.test.js` plays every mix in both engines.

`mix-results.js` is written by `scripts/write-mix-results.js` from `scripts/measure-rule-mixes.py`. The named rulesets
have two results: `variant-results.js` at level 5 on their cards, and this one in the mixer.

**A mix is called fair only when two level 8 checks agree** (`fairMixes`): 400 games from random kings, and 200 more from
the kings two good players choose (`MIX_KINGS`, from `scripts/measure-king-starts.js`). Random kings alone hide who
places first, which moved the score by up to 24 points.

### Opt-in playable variants (2026-10-24)

`variants.js` is the shared pure preset registry for Actions and the Bot Arena. The arena offers
explicit choices and Random variant; random resolves once to a named complete preset plus a seed
in the URL. Reload preserves that game recipe; New game rerolls if random remains selected.
Rules are displayed beside the selector. `variant-catalog.js` owns the families, their order and the
one-line pitches; the arena menu and `variants.html` both read it, and a test requires every id in
exactly one family. `description()` is shown to players, so it is written for them, with a Japanese
entry for every ruleset. Setup uses reserve controls and only quiet legal drops;
private armies are sampled before their replay serialization. A replay cannot branch halfway
through a hidden reveal. Actual movers drive replay columns when Black moves twice across the
setup boundary. Position editing resets to canonical, since an arbitrary board lacks historical
variant rights. Double time is the exception: its board is enough to start a full two-action turn. Theme concepts and the Lab army
builder are proposals, not shipped visuals or dynamic geometry.

### Spatial and piece-specific checking research (2026-10-24)

Wave 3 adds seven independent checking-drop policies in the shared preset registry. Quiet drops
remain legal; ordinary moves still give check normally. Home-half uses the mover's own two ranks;
distant means Chebyshev distance >=2; supported means another friendly geometric attacker after
the drop, including kings and pinned pieces. Countercheck requires an existing check and normal
self-check resolution. Knight/bishop/rook-only policies restrict the checking piece type. These
policies use current board state and need no historical rights. Workflow v3 preserves the
three-seed combined gate, distinct controls, stage separation and full archives, with two jobs
concurrent. Larger frontier mechanics remain proposals in docs/variant-frontier-proposals.md.

### Ownership-changing capture presets (2026-10-24)

Classic returns captures to their current owner; capture-bank experiments instead transfer
non-kings to the capturer. Capacity is configurable from starting non-king team size N through 2N (currently 3–6); transfer
requires a free bank slot, otherwise returning to the side just captured from. Capacity counts all
held pieces, not deployed pieces. Kings remain uncapturable, six non-kings are conserved, and
ownership may change repeatedly. Duplicate reserves generate one action per type/destination;
the shared reserve UI displays multiplicity with badges. No provenance identity is required:
identical copies with identical rights are interchangeable and bank multiplicity is hashed.
Capture-bank snapshots reject overfull banks. Tournament rule text explicitly records capture policy.
Research wave 4 tests all four capacities with/without checking drops; see
`docs/capture-bank-experiments.md`. The engine's default rules remain canonical.

Capture presets value held material at full base piece value in search (capture-material-v1);
classic evaluation is preserved. Games and aggregate manifests record the evaluation policy.

### Permanent-loss capture policy (2026-10-24)

The opt-in permanent-loss presets remove captured non-kings without crediting either bank.
Unused reserves still deploy normally, so each initial non-king can be deployed at most once.
Kings remain uncapturable. Existing capture policies and canonical defaults are unchanged.
Rules identity distinguishes these positions; missing material needs no extra historical rights.
Finite-material-v1 search values reserves at full base material, and games/manifests record that
policy. No new insufficient-material or victory adjudication is added; report low-material
repetition/ceiling outcomes explicitly. Wave 5 isolates this policy with/without checking drops
against matched controls; see docs/permanent-loss-experiments.md.

### Local fixed-depth research runner (2026-10-24)

scripts/run-local-experiments.js shares CI's engine and research schedule, with a bounded worker
pool, atomic per-game checkpoints and exact replay validation before persistence and on resume.
Prepare freezes all src JavaScript plus the runner/package; manifest SHA-256 fingerprints identify
actual source even with a dirty local checkout. Only the frozen runtime may resume a batch.
Active locks prevent duplicate runners; failures remain explicit. Progress is provisional until
all seed/variant/matchup/king-start combinations complete. Local pilot datasets do not auto-expand
or alter defaults. Generated output/local-experiments is ignored by Git; preserve datasets and
runtime together. No app shell files changed, so no service-worker bump is needed for this harness.

## 2026-10-24 — design/ is a reference, not a layer

`design/` holds review material: a system page and proposed screens. It links the app's stylesheets
so it cannot describe tokens the app does not have. Nothing in `src/` or any shipped page may import
from it, and it stays out of the service worker's `SHELL` — the moment either changes, it has become
part of the product and belongs in the invariants above, not in a folder README.

### Custom setup and countdown proposals (2026-10-24)

Classic remains the quick-start default. Proposed advanced setup must validate a resolved recipe
before both players accept it; random recipes record the generator version and seed. Buying
armies requires private simultaneous choices and a joint reveal, with public budgets and limits.
Countdown deployment is documented separately and is not a supported ruleset yet. Do not expose
larger boards, unimplemented pieces or countdown controls as playable merely because they appear
in design documents. See docs/custom-game-builder-proposal.md and docs/countdown-variant-proposal.md.

### Sharp-only balance screen and durable local data (2026-10-24)

research/balance-v1 is a deliberately isolated research fork, never an app layer or shell import.
It combines capture-bank capacities 3–6, mutual deployment/checking cooldown, owner-turn capture
readiness, opening restrictions and mirrored openings. A separate later home-row setup supplement
keeps both armies on their own king rows during quiet setup, then compares normal checking-drop
policies. Its addition must not mutate the running main batch. Exact executed source lives in each
fingerprinted frozen runtime, not implicitly at a working-tree HEAD. Sharp-only matchups have equal
search depth and matched king starts/seeds. Target >=80% decisive and 45–55% White share among
wins is a screening threshold, not a claim of statistical or human balance. Captured-copy cooldown
rights are hashed and replayable; forced wait exists only outside check with no alternative.
Archive completed manifests, runtime and all JSONL replays under research/data with SHA-256 checksums
and 1 MiB compressed parts. No new src modules or production shell changes belong to this screen.

### All-level capture-cooldown confirmation (2026-10-25)

research/bank-cooldown-levels-v1 preserves the screened rules and AI implementation from the
frozen balance runtime. Only its schedule expands to all nine named-level pairings. Treat
equal-level color balance and mixed-level strength separation as different measurements;
never pool them. Numeric strength and production engine revisions require separate datasets.

### Research variant options and objective identity (2026-10-25)

research/variant-options-v1 is isolated from production and all earlier frozen runs. Nine
one-change recipes share a newly versioned history/objective-aware research AI and include
a matched control. New win conditions, check counters and pending center claims are state
identity; slider range affects attacks as well as movement. Mandatory captures follow king
safety filtering. Never pool this engine's data with Sharp v2/v3 or adopt rules automatically.

### Capture cooldown crossed with checking policy (2026-10-25)

research/drop-policy-cooldown-v1 isolates the 2×3 cooldown/drop-policy matrix. Immediate
drop-mate prohibition is composable with capture banks and evaluates king-safe legal
replies under that same rule. Board-move mates remain legal, and recursive reply drops
strictly consume reserves. Freeze adapter identity as variant-objective-search-v2; keep
all prior runtimes and datasets separate. No production app imports or official adoption.

### Rechargeable checking-drop experiment (2026-10-25)

research/check-charge-v1 isolates zero-initial-charge banks capped at 1/2/3. King placement
never charges; checking drops spend one without same-turn recharge; other own play actions
restore one. Charge rights participate in state identity independently of capture timers.
Adapter objective-search-v3 is separate from production Sharp v3 and prior datasets. No
extra charge heuristic is tuned mid-run and no automatic adoption or merge follows.
### Symmetric armies and adaptable search (2026-10-24)

research/armies-v1 screens all 31 symmetric rook/bishop/knight multisets of size 2–4 under Classic
rules, with frozen Sharp v2, 48 games each. No new movement types, asymmetric armies or changed
capture rules are implied. The source fork and per-run fingerprints preserve the original AI.
Production src/search is pure, adapter-driven two-player zero-sum search. Variants supply legal
actions, state application, identity, terminal scoring and evaluation. Optional numeric strength
maps to deterministic depth/node budgets; wall time is optional and not a fair benchmark alone.
Bounded iterative search returns only a completed depth or a labelled legal fallback. Schness
search cache identity includes repetition history; metadata advances Sharp to v3 and lower levels
to v2. No claim of stronger play without head-to-head evidence. Cache bumped to v118 for new module.


## 2026-10-25 — General game analysis and exact numeric level semantics

The search adapter targets deterministic two-player zero-sum perfect-information games, including
extra turns. Numeric level (`strength`) is now integer requested action depth 0–100, replacing
the earlier nonlinear 1–6 mapping. Level zero evaluates no successor. Numeric requests have a
262144-node default safety cap; requestedDepth and completedDepth must remain distinct.
Optional adapter-defined tactical extensions share the cap and default to zero. Ranked lines
are returned only for complete iterations. Named fixed-depth presets remain unchanged. The
worker includes analysis only when requested, preserving its action-only protocol otherwise.
Tic-tac-toe exhaustive oracle coverage guards the general-game contract. No Elo or guaranteed
playing-strength improvement follows from this API change. See docs/generalist-engine-report-2026-10-25.md.

## 2026-10-25 — Exact-search performance and versioned play behavior

Single-line play shares root alpha; multi-line analysis preserves exact scores for alternatives.
Bound equality must be resolved with a full-window search before random/repetition tie selection.
Depth-dependent generic scores may only reuse transposition bounds at equal remaining depth;
cross-depth entries may guide ordering. Score and action-hint tables each default to 50,000
entries. Immutable per-node legal lists and root successors may be reused; public adjudication
remains guarded. Full repetition histories remain in search identities. New named identities are
Sharp v4 and Learning/Steady v3; do not pool earlier results. Exact optimizations are preferred
here over speculative reductions that would assume chess-specific rules. See the measured
report in docs/search-performance-report-2026-10-25.md.


## 2026-10-25 — Reversible Schness search and exact 4×4 geometry

`board-masks` precomputes 16-square attack geometry and blocker masks. `rules.js` uses those exact masks for king safety and offers search-only make/unmake transitions. Public transitions still return independent positions; saved hashes, replay formats and rules are unchanged. The bot owns one cloned working position, incremental material/masks/current key and bounded, collision-free IDs for ordered extensions of the root's full repetition history. Score caches never discard repetition history. Board-only hints influence ordering, not score reuse. The generic search keeps immutable adapters compatible and supports optional reversible adapters, score-step-gated PVS, retrying aspiration windows, killer and history ordering. Null moves and late-move reductions remain disabled: no pruning assumption about future drop legality or objectives is introduced. Production metadata advances to Sharp v5 and Learning/Steady v4; frozen experiments retain their original engines.

## 2026-10-25 — Exact generation and experimental selective search

Schness's direct generator preserves historical legal action order. Check evasions and absolute
pins prove ordinary non-king move safety on these rules (no en passant/castling); king moves and
malformed multi-king boards retain simulation. Drops block every checking ray and cannot uncover
an attack. Public legal actions remain independent copies; trusted pooled actions are frozen.
Count-only leaf mobility uses identical legality, and linked continuations are flattened for
published analysis. Each active search frame owns a distinct reused mask buffer.

Optional countActions returns a nonnegative exact count and shares node facts with actions.
Optional noisyActions receives {includeChecks} as a third argument. quiescenceChecks defaults
false and only matters with a positive quiescenceDepth. Browser workers forward both this flag
and the experimental lateMoveReduction flag with correlated validation errors.

lateMoveReduction defaults false and requires an adapter.canReduce policy. Reduced fail-lows can
hide a full-depth win, as guarded explicitly by test/search-tactics.test.js; this mode is not an
exact-search replacement. Tactical checks and reductions remain opt-in after small draw-heavy
screens. A king-escape evaluation bonus remains research-only. Default profiles are Sharp v7 and
Learning/Steady v6, preserving requested depths, evaluation and zero quiescence. Multiplayer is
deferred. Old frozen research runtimes are not rewritten.

Guarded by test/search-generation.test.js, test/search-tactics.test.js,
test/search-reversible.test.js, test/bot-worker.test.js and e2e/engine-contract.spec.js.
See docs/search-performance-v5-report-2026-10-25.md for separate match results and limitations.


### Optional reserve-aware exchange ordering

`exchange` estimates alternating king-safe captures on a single square, including capture-bank ownership/overflow and drop material accounting. It omits drops elsewhere, variant turn rights and repetition; it is only an opt-in competitive move-ordering heuristic, never pruning, adjudication, or proof. Defaults/reference evaluation remain unchanged. test/exchange-ordering.test.js checks transfer/overflow, pinned recaptures, optional recaptures, drop exposure, restoration and nonselective score equivalence.


### Optional selective-reduction safeguards

Research options reducePrincipalVariation:false and protectHistoryMoves:true respectively restrict reductions to null windows and protect learned killer/history moves. Defaults preserve prior behavior. They do not make selective search exact or prove mates. Generic trap/cancellation/restoration and actual protection telemetry are tested in test/competitive-search.test.js; playing acceptance requires complete frozen equal-time matches.


### Optional legal reserve-pressure evaluation

Competitive reserveThreatEvaluation scores the best single legal reserve deployment's added king-ring control, checking potential and exposed landing square, bounded80 per side. Legal generation enforces checking-drop/cooldown policies. This is a heuristic potential, not a forced tactical sequence or variant-balance claim. Defaults/reference profile stay unchanged. test/reserve-threat-evaluation.test.js checks legal policy, duplicate reserves, color symmetry, bounds, input restoration and independently verified mates.


## Search-only exact transition/key cost reuse
Search may supply resulting masks already computed incrementally to makeSearchAction; callers must supply masks for that legal resulting board. Public transitions retain independent fallback. Cache only primitive normalized frozen rule serialization; shallow nested extensions remain serialized live. Bank keys preserve B/N/R canonical order and unknown-piece fallback; repetition and dynamic rights remain live. Differential tests cover all36 presets and legacy snapshots. Equal-budget completed screen does not establish strength; no profile promotion.


## Exact direct drop attack testing
masksCheckAfterDrop accepts valid reserve-piece drops onto empty squares, preserves input masks, adds occupancy for blocker tests and combines existing attackers with the dropped piece. Enemy first-king semantics remain identical on malformed boards; multiple own kings retain full simulated safety. Checking-drop policies and recursive no-drop-mate checks remain unchanged. This is exact legality optimization, not pruning or evaluation.


## Optional quiescence-only fork responses
forkThreatEvasions defaults false and requires adapter.quiescenceDanger. This optional geometric threat hook augments quiescence danger only; adapter.inDanger remains actual check for LMR. Existing quiescence/evasion budgets bound all legal response searches, standpat is disabled under the selected threat, and terminal rules stay unchanged. Same-attacker double nonking attacks are heuristic (pinned/capturable attackers can overtrigger). This selective mode must not enable early proven-win stopping. Worker/frozenmanifest/confirmation flags preserve exact settings. Default/reference behavior remains unchanged.


- 2026-10-28: Experimental rootPrincipalVariation:false preserves current root windows by default. Enabled later single-PV root moves use existing discrete-score PVS capability with full improving-bound re-search. Multi-PV/no-scoreStep and equality tie resolution retain previous behavior. This is research, not strength promotion.


- 2026-10-28: Optional kingEscapeGeometry:false changes only competitive safe-square scoring for a checked singleking: test enemy attacks after moving the king so its origin cannot hide slider rays. Pressure/coefficient/reference/defaults/rules remain as before; multipleking geometry falls back. This is evaluation geometry, not complete legal-escape or strength proof. Worker/frozenmatch/confirmation carry the flag; SWv131.


## Checked-node static evaluation deferral (2026-10-28)

Static evaluation is pure adapter data and need not run at a quiescence node whose danger response searches legal replies without stand-pat. The search must still evaluate when all relevant q/evasion allowance is exhausted. Terminal adjudication stays first; no new extension, pruning, option or cache identity is introduced. test/checked-evaluation.test.js guards the skip boundary, ordinary evaluation, budgets and restoration. Scores/actions remain unchanged in retained128case nonreduced ABBA; timing alone does not establish strength.


- 2026-10-28: Optional rootTiePriority:false preserves legacy reservoir ties and seeded trajectories by default. Enabled single-PV searches shuffle fixed priorities once per root with provided RNG (or Math.random for explicit unseeded mode), validating samples in [0,1). Score then repetition then priority determine selection. Equal upper bounds are fully verified whenever the action could replace selected; worse strict priority cannot win. MultiPV retains legacy full windows/ties. New seeded trajectories and the flag must be recorded in frozen manifests and confirmations. No strength promotion; SWv133 and397unit/174portable/19mate/4browser checks pass.


- 2026-11-07: Publish the pending local handoff, research readables and Classic UI changes on the research branch. Preserve the latest remote research records; retain divergent older local logs/README/frozen diagnostic in research/workspace-handoff-2026-11-07.tar.gz rather than replacing canonical evidence. Shell changes use CACHE v134. This is a source/evidence checkpoint, not engine promotion.
- 2026-11-08: Restore the refused-drop explanation that the 2026-11-07 publication left out (`interaction.js`, `lobby-board.js`, `main.js`, its unit test), and widen it from Classic to every quiet-drop preset. `refusedDrops` compares legal drops with checking drops enabled, so it is correct only where checking drops are the sole drop restriction: Classic plus the experiments that change captures or the opening (`permanent-loss`, `capture-bank`, `setup`) with quiet drops — eight presets. It stays empty for the nine presets that allow checking drops unrestricted (nothing to refuse) and for the eighteen restriction policies, which each need their own refusal reason and do not have one. Allow-list, not "any experiment": a future check-restricting experiment must opt in with its own reason. CACHE v136.
- 2026-12-23: Unit CI installs npm dependencies and builds the Rust engine, because `test/competitive-benchmark.test.js` needs both; without them the job failed on every push to this branch. `test/module-links.test.js` now checks that every name imported between `src/` modules is exported by its target: a single missing export stops a browser from linking the whole page, and no other unit test loads the page modules.
- 2026-12-23: A puzzle accepts any move that still forces mate in the promised number of moves (`lineThrough` in `puzzle.js`). `data/puzzles.json` stores one line per winning first move, so following it literally told the solver of 247 of the 989 mate-in-2-to-4 puzzles that a correct later move "does not force checkmate". The archive is a hint, the proof decides.
- 2026-12-23: Regression tests were chosen by breaking the code, not by line coverage: one operator at a time in the pure modules, and named breaks in the page scripts, keeping a test only if it fails for the break it is about. `e2e/controls.spec.js` covers the bot game, puzzles, arena editor and library controls that no test touched. Not covered: microphone and camera with real tracks, the install prompt, and a link over WebRTC.
- 2026-12-24: One front door. `variants.html` and a Variants destination, home cards under Start a match and Study, a grouped arena menu, and an arena board sized to the window. The lobby no longer opens Rules itself: its handler named an undefined variable and threw on every click, hidden because `rules-modal` opens the dialog too. CACHE v140.
- 2026-12-24: Online matches offer every variant, named in the invitation link, and each variant shows its rules and its measured bot results wherever it can be chosen. The move list groups a turn's actions, says who keeps a captured piece, and can be copied or downloaded.
- 2026-12-24: Double time is what a player gets without choosing: `DEFAULT_VARIANT` in `variants.js` sets the home board, arena, online setup, rules lessons, library and puzzles. The engine's default rules and a `game.html` link with no `variant` stay Classic, so saved games and links already sent keep their rules. `scripts/build-double-time-study.js` writes `data/double-time-games.json` and `data/double-time-puzzles.json`. Their mate depth counts the solver's actions, not turns, and puzzles start with both actions left. A page hands a position to the arena as `{ variant, actions }` and the arena replays it, because a board alone does not carry a variant's state. (Replaced on 2026-12-25 by `mix-dkcx`.)
- 2026-12-24: The puzzle panel reads task, answer, buttons, line, settings. On a phone the settings follow the board, which now fits above the action bar at 390x844. Before a move the answer line shows how many puzzles are left, unboxed; it is two lines tall on a wide window so an answer does not move the buttons.
- 2026-12-24: A chosen piece follows the mouse, and the king to place shows under it over the board. `carry.js` replaced four copies of the drag code; the home board, which had none, uses it too. Touch and keyboard show no piece unless one is being dragged. A new playable board must use `carry.js`, not its own pointer handlers.
- 2026-12-24: Pressing a piece chooses it, so its moves show on the press, not on the click or once a drag starts. `carry.js` ignores the click that ends that press; without that, the click puts a reserve piece straight back.
- 2026-12-24: The front page speaks of one game, Double time, and does not name Classic. Classic is a card on the Variants page, and still a choice in every variant menu, the puzzles and the library. Reason: a newcomer had two rule sets to compare before learning either.
- 2026-12-24: The match page is the designer's game table (`table.css`, `turn-line.js`): turn line, strip, board, strip, always whole in the window, with a rail or a dock. The turn line replaced the result overlay, the reconnect and joined cards, the connection strip and the review card, and it asks for draws, undos and resignation. A phone therefore sees a draw offer. The puzzle page uses the same table. The arena, home and replay boards still have their old layouts.
- 2026-12-24: Every bot starts at level 3, or at the last level chosen, kept in this browser under `schness-difficulty`. Deep is the hardest opponent and was the first one a newcomer met. Classic is a card among the other games, named like them, with no family or badge of its own.
- 2026-12-24: Home is on the game table with three pictures of the rules; each game on the Variants page shows a turn before and after; the library opens with three picks; one switch covers all four sounds and each can be heard before it is turned on.
- 2026-12-24: The arena and its editor are on the game table. The position dialog is gone: the board you edit is the board you play on. The turn line replaced the arena's eyebrow, status, Pause, Live and Branch controls.
- 2026-12-24: Replay and the rules lessons are on the game table, so every board on the site is. Replay names turns, not plies, and lists a turn's actions together. A dock's step buttons replace the rail's wherever there is a dock. The rules left by the old arena, replay, position and rules layouts are out of `styles.css` and `ui.css` (70 KB to 49 KB); every element's computed style was the same before and after on six pages, three window sizes and both themes. CACHE v152.
- 2026-12-24: A deploy no longer breaks the page for returning players. Pages and scripts come from one cache, installed past the browser's own copies, and `update.js` moves an idle or broken page to it. Rejected: network-first scripts, which cost a request per module on every visit. CACHE v153.
- 2026-12-24: Puzzles go to mate in 6 actions, three full turns of Double time, and come back from another side each time. `forcesMate` keeps one memo for all depths (the fewest moves proved enough, the most proved short), four times faster with the same answers on 191 puzzles. A solution line now lasts exactly as long as promised: the defence plays the reply that holds out longest.
- 2026-12-24: The Double time collection grows by appending: `build-library.js --variant double-time` adds games, `extend-puzzles.js` adds puzzles, and nothing already there changes its number, because links, sources and `PICKS` use it. The proofs come from `engine-deep/src/bin/mates.rs`; `src/puzzle.js` still checks answers in the browser, and `test/collections.test.js` proves a sample of the set with it. A puzzle slid across the board is a puzzle of its own, because other edges change the mate: of 147 slides, 56 kept their depth, 53 changed it and 38 no longer mated. Rejected: sliding at random in the browser, which would show unsolvable puzzles. Classic is left out: 9 of 17 slides mated.
- 2026-12-24: A focus ring is never cropped. `overflow` other than `visible` cuts it on both axes, so the rail has 5px of padding for it, and controls against the edge of such a box (board squares, the phone menu, the turn line, the move list) draw it inside. `e2e/focus-ring.spec.js` measures every control on every page.
- 2026-12-24: Games a person plays are kept in `localStorage`, one entry per game (`src/saved-games.js`), so two tabs cannot overwrite each other. They are written after every action from the third on, on the home board, in the arena and in matches; two bots playing each other are not kept. A finished game is never overwritten. Nothing is deleted to make room: when the browser is full, new games are not kept.
- 2026-12-24: A downloaded game is text to read with one line of JSON under it, and only that line is read on upload: the notation does not say which of two rooks moved. An uploaded game is replayed through the rules first, and its winner comes from the board. **A change to a ruleset can make old saved games unplayable;** the library leaves those out and does not delete them.
- 2026-12-24: Variants and the library use the shared header and frame (`.gh`, `.page` in `table.css`) and the six text sizes. `e2e/page-frame.spec.js` measures the logo on all six pages and every text size on those two. Win rates on a variant card are words from `resultVerdict`; the percentages are in the fold.
- 2026-12-24: A result on a phone is no longer cut at the top and bottom. The browser's own bars leave about 660px of height, the board narrows to fit, and the filled turn line narrowed with it. It now keeps the window's width. The dock, the settings and the editor's palettes do the same. Rejected: a taller line, which takes the height from the board. CACHE v155.
- 2026-12-24: The opening board is in the page itself, and scripts are preloaded. A first visit on a slow phone link had shown an empty board for over three seconds, waiting for a chain of imports and not for the engine. Rejected: a bundler, which would be the first build step. CACHE v156.
- 2026-12-24: Double time keeps quiet drops. Letting a drop give check is even from random openings (White 50 to 53% over 4,600 games) but gives Black about two games in three once kings are placed well (`scripts/measure-king-starts.js`), halves the game to about 20 actions, ends six games in ten with a dropped piece, and swings between 30% and 51% for White when bots choose their openings. `scripts/measure-drop-checks.js` repeats it.
- 2026-12-24: Home's board and pieces show with the HTML itself. Putting them in the page (v156) still left them waiting for 300 KB of style sheets. Rejected: inlining every sheet, which would triple the page, and `unsafe-inline`. CACHE v157.
- 2026-12-24: The turn line's words never overflow in a wide font: a detail with no room wraps out of sight. CI's font found this; the sandbox's did not. The test now measures each size in a wide font too. CACHE v158.
- 2026-12-24: Variants are hidden from players and kept for testing, at the owner's request. This replaces the Variants destination and home card of the same day. Rejected: deleting them, which would break shared links and the experiments, and a hidden switch, which is one more state to test. CACHE v159.
- 2026-12-24: The invitation lies on the board, and the small dialogs share one frame. Setup no longer repeats the rules in a paragraph: it asks one thing, the time. Rejected: a bottom sheet on phones, tried before and removed (see the invite dialog entry). CACHE v160.
- 2026-12-24: Bug audit. Online crossings, the clock in the link, Rematch, offline reload, a silent library failure, a refresh that lost an arena position, and square names for screen readers in both languages. Rejected for Rematch: asking and accepting, as draws do; two presses already say yes. CACHE v161.
- 2026-12-24: `scripts/measure-balance.js` compares rules and ways of placing kings over all 16 starts. No rule changed; see DEVLOG.
- 2026-12-25: The lab shows every rule tried: twelve Double time rulesets, playable, and 79 October rules as results only. Rejected: porting the October cooldown, charge and army rules, which five earlier research forks implement, before anyone has asked to play one. Picking a side is fair on paper and not yet in bot play; see DEVLOG. CACHE v162.
- 2026-12-25: #136 to #140 released together. Engine flags 1024, 2048 and 4096 are Black wins draws, king's crossing and two different pieces: two branches had given the same bits to different rules, which no merge conflict shows. A lab link opens the library's folded filters, where the ruleset menu now is. The arena writes the board as played into its session entry, so a refresh cannot go back and overwrite a longer saved game. CACHE v163.
- 2026-12-25: The site keeps the deep engine in WebAssembly. The same engine in JavaScript takes 1.8 times as long, and runs at half speed at first. Rejected: replacing the Rust with it, which would end the second language but halve the speed; phones are not measured.
- 2026-12-25: Players put a game together from rule switches in the lab, and each bot weighs a position by the switches that are on. Rejected: weights tuned for each ruleset, which would leave 600 mixes with none, and one long menu of mixes. Picking a side is no longer a candidate. CACHE v164.
- 2026-12-25: Ten of 630 mixes are listed as fair. Rejected: calling 119 fair on random kings alone. The default ruleset is unchanged; see DEVLOG. CACHE v165.
- 2026-12-25: p2p-core 0.2.0. With 0.1.0 a page whose signalling dropped, or failed on the first try, was never found again. Added the Cloudflare relay for networks that block direct links. Rejected: TURN, which costs money and needs credentials in the page. `offchain.pub` left the list because it refuses our notes. CACHE v165.
- 2026-12-25: A shove is animated, named in the turn line and drawn on the Variants page. It used to look like an ordinary capture. `shoved` in `history.js` is the one place that works out where the piece went. CACHE v166.
- 2026-12-25: `mix-dkcx`, labelled Standard, is what a player gets without choosing: two different pieces a turn, captures kept, drops may check but not mate, crossing wins. The owner chose it as even, simple and fast. It has its own games and puzzles (`collectionFile` in `variant-catalog.js`); Double time's stay for old links but are no longer kept for offline use. The id did not change, so links and saved games keep their rules. A `game.html` link with no variant is still Classic. CACHE v167.
- 2026-12-25: The rules became eight exercises against the bot, one rule each, with progress kept. Crossing comes second because it needs only kings. CACHE v168.
- 2026-12-25: The match page never asked the bot for its second action, so every bot match under a two-action ruleset stopped after its first. `askBot` in `main.js` now runs after every action, at the start and after a side swap. The tests had only watched the bot act once. CACHE v169.
- 2026-12-25: Audit. The puzzle page proves an unlisted move with the engine instead of JavaScript. A drawn board where a king has already crossed cannot be started. The advantage bar says "forced win", not "mate", because crossing wins too. The default ruleset is no longer labelled experimental. CACHE v170.
- 2026-12-26: Second audit. A reconnect lost the match when both actions of a turn were unsent, because the check still allowed one move. The arena never asked its bot on loading, so it hung where Black was on move. A library position now seats you on the side to move. Move announcements and the line under a checkmate are Japanese on the Japanese site; a test plays games and looks for English. CACHE v171.
- 2026-12-26: Search engines get a sitemap, and every public page a description, a canonical address and a link preview. The Variant lab stays out (`noindex`). A wrong address shows our own page with a way back. CACHE v172.
- 2026-12-26: A privacy page, without a name or contact address by the owner's choice. CACHE v173.
