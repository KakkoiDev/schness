# Schness

Schness is a compact chess variant played on a 4×4 board. The site plays one game, called **Standard** in this
repository (`mix-dkcx`): two actions every turn with two different pieces, you keep what you capture, a drop may check but
not mate, and a king that reaches the far row wins. The original game below is called Classic. Each player owns a king, rook, bishop,
and knight. The board starts empty; players place their kings on their home ranks, then alternate
between moving a deployed piece and dropping a banked piece onto an empty square.

A drop may not give check. Captured non-king pieces return to their original owner's bank. Check,
checkmate, king safety, and stalemate otherwise work as in chess. Threefold repetition is a draw.

The complete interface is available in English and Japanese. A first visit follows the device
language; the compact **EN / 日本** control on every page saves an explicit preference locally.
Both languages use the same markup and game logic so features cannot silently diverge.

Contributing agents and humans: read [`DECISIONS.md`](DECISIONS.md) before changing anything. It
records the architecture and the invariants that are load-bearing, and it is kept current in the
same commit as the change that affects it.

Experiments, rejected alternatives, evidence, and changes in direction are recorded chronologically
in [`DEVLOG.md`](DEVLOG.md). **Every pull request that changes product direction, tunes an AI, runs
an experiment, or makes a meaningful UX tradeoff must update that log in the same commit.** Do not
defer the entry to a later cleanup. A public development-log page is planned; this file is its source.

## AI games and research

Other rulesets are for testing: the **[variant lab](https://schness.com/variants.html)** lists them, and no page links
to it. Classic's games and puzzles open with `?variant=canonical`. Open the
**[Bot arena](https://schness.com/watch.html)** for every local AI mode. Every ruleset can be played against the bot or
with a friend online. Each White and Black
seat can be You, level 1 to 10, or Deep. Level N looks N actions ahead. That makes the same board support human–AI, AI–AI, and
local human play. Change the side-to-move seat to You to interrupt an AI and take over. Pause and
review any earlier ply, then choose **Continue from here** to create a new variation. The position
editor can start from any valid board; missing non-king pieces are inferred to be in their owner's
reserve. AI searches stay in a Web Worker.

Sharp v2 uses depth-four alpha-beta and avoids an already repeated resulting position when another
move has the same minimax score. It still accepts a repetition when that is better than losing.

The **Bot Arena** offers optional **Training tools** checkboxes for forced-mate hints (one to four attacking
moves) and a vertical White-versus-Black advantage bar. Bot-only matches also expose these tools; recorded games have a separate optional
advantage bar while replaying. Search runs in a disposable Web Worker; a slow mate proof is labeled
incomplete rather than falsely reporting no mate. The advantage is a depth-three Schness heuristic,
not chess centipawns or a proven result; these aids never run in human-versus-human games.
Mate training checks *both* sides from the current turn: a danger warning means every legal defense
still loses, whereas a caution lists specific candidate moves that allow an opponent mate. Mate-in-one
risks are checked first, then deeper lines if the device can finish them. The B/W rail stays the
board's height, with a separate numerical estimate in the training panel instead of below the board.

Large experiments deliberately do **not** run in the browser. Open the
**[AI tournament workflow](../../actions/workflows/tournament.yml)**, choose **Run workflow**, and
set the number of complete research sets and a reproducible seed. Each 80-game set covers every one
of the 16 king placements for Sharp–Sharp, Sharp–Steady, Steady–Sharp, Sharp–Learning, and
Learning–Sharp. The default is 13 sets (**1,040 games**), so lower levels always face Sharp with
colors reversed. The workflow uses parallel Node workers and publishes exactly one downloadable GitHub
artifact, named `schness-tournament-<run>`, for convenient inspection from the run page. Actions
artifacts are temporary (this workflow retains them for 30 days), so every successful run also
publishes the same ZIP permanently under **[GitHub Releases](../../releases)** with a
`tournament-run-<run>` tag. Tournament runs 1 and 2 are backfilled there. The archive workflow can
preserve any older still-available run on demand.

The workflow also exposes an experimental **Checking drops** switch. Off preserves canonical
Schness, where a deployment may not check. On permits a reserve deployment to give check and records
`{"allowCheckingDrops":true}` in every game and in `manifest.json`. Keep datasets from the two
rulesets separate: their position keys, legal actions, and strategic conclusions are intentionally
not interchangeable.

The ZIP is designed for human or AI analysis:

- `manifest.json` — experiment settings and overall result totals
- `summary.csv` — outcomes grouped by both AI levels and both starting king squares
- `games.jsonl` — one self-contained, reproducible game per line, including every action
- `ANALYZE.md` — schema guidance and suggested strategic questions

An AI with access to the repository can download that workflow artifact, unzip it, inspect all
games, compare corner and inner king placements, identify recurring winning sequences, and propose
follow-up experiments. Keep the workflow run URL when requesting analysis so the exact artifact is
unambiguous.

The first full 1,040-game experiment and its strategic findings are recorded in
**[AI tournament report — run 1](docs/tournament-report-2026-09-10.md)**. The controlled rerun with
repetition-aware Sharp v2 is documented in **[AI tournament report — run 2](docs/tournament-report-2026-09-11-sharp-v2.md)**:
threefold draws fell by 37 and Sharp's score against lower levels rose by 1.15 percentage points,
though its losses also rose from 28 to 30.

The 1,040-game **[checking-drops variant report](docs/tournament-report-2026-10-23-checking-drops.md)**
rejects that rule for standard play. It cut draws to 1.3%, but White won 94.1% of all games and the
corpus collapsed from 897 to 359 distinct action sequences. The permanent experimental dataset is
available in **[Tournament 3](https://github.com/KakkoiDev/schness/releases/tag/tournament-run-3)**.

The public **[game library](https://schness.com/library.html)** deduplicates both tournament runs by
their complete action sequence: 2,080 records become 1,099 unique replayable games. Each game keeps
all of its experiment provenance, including exact White and Black AI versions, result, length, and
starting kings. Rebuild it from downloaded artifacts with:

```sh
npm run library:build -- --input 1:1:path/to/run1/games.jsonl --input 2:2:path/to/run2/games.jsonl
```

The library and puzzle pages open on the standard game: 2,520 bot games between levels 3 and 6, and 4,846 puzzles taken from
them. Both grow by appending, so numbers in links stay valid. `--variant double-time` works on the older
Double time collection instead:

```sh
node scripts/build-library.js --games 40
cargo build --release --locked --manifest-path engine-deep/Cargo.toml --bin mates
node scripts/extend-puzzles.js --kind won --deepest 3 --from 2521   # mates in the new games
node scripts/extend-puzzles.js --kind won --deepest 6 --every 8     # long ones: slow, so from a sample
node scripts/extend-puzzles.js --kind slid                          # the same patterns elsewhere on the board
```

The **[checkmate-puzzle workflow](../../actions/workflows/puzzles.yml)** reconstructs every distinct
position in that corpus, walking each game from its final playable position back to the opening. A
64-shard exact solver proves the shortest forced mate in one through four moves against every legal
defense. Its final artifact contains the deduplicated puzzle collection and source game/ply metadata;
phones never perform this exhaustive search. Its result is also stored permanently in GitHub Releases
under a `puzzle-corpus-<run>` tag.

The verified result is playable in **[Checkmate puzzles](https://schness.com/puzzles.html)**. Select
any combination of mate depths, optionally hide the depth, and optionally advance automatically after
a solution. The first complete extraction checked 52,371
unique positions and found 1,526 unique puzzles: 537 mate-in-one, 510 mate-in-two, 323 mate-in-three,
and 156 mate-in-four. Every puzzle retains its source game and ply.

## Development

UI primitives use locally bundled Basecoat 1.0.2 Nova. Shared control styling is
in `ui.css`; board and responsive layout styling remains in `styles.css`.
See the [five-page migration audit](docs/ui-migration-audit-2026-09-13.md) for scope,
validation and the one-commit rollback plan. No production build step or CDN required.

Schness uses browser-native JavaScript modules and has no build step. The rules and bot are independent
of the eventual UI and peer-to-peer transport.

```sh
npm test
npm run test:e2e
```

The Playwright suite runs every happy path in desktop Chromium and a mobile viewport: lobby
settings and navigation, online invitations, tutorial play, playing the bot as either color,
Bot Arena play/review/edit, library filtering and replay, puzzle settings and solutions, and
drag cancellation. CI stores the report and traces when a browser story fails.

Serve the repository through any local HTTP server to play during development:

```sh
python3 -m http.server 8000
```

After GitHub Pages is enabled with **GitHub Actions** as its source, the `master` branch deploys
automatically. No account data or game state is stored on a server. Online peers discover each other
through public Nostr relays and then exchange legal actions over WebRTC. Some restrictive networks may
not permit a direct peer connection.

Current implementation:

- Pure rules engine and legal-action generator
- King-placement phase
- Move, capture, and drop rules
- Check, checkmate, stalemate, and threefold repetition
- Deterministic alpha-beta minimax foundation
- Node unit tests and GitHub Actions CI
- Mobile-first browser board following the original design
- Local human-vs-minimax play in a Web Worker
- Installable offline PWA shell
- Unique UUID game URLs for bot matches and private P2P invitations
- Serverless Trystero/WebRTC invite play using public Nostr relays, through the vendored [p2p-core](https://github.com/KakkoiDev/p2p-core) — which also pairs two tabs of one browser, and players on a local `npx p2p-core serve` with no internet
- Per-move validation and position hashes at the network boundary
- Persistent light and dark themes, with the device preference used on first visit
- Ephemeral peer-to-peer match chat with validation and no stored transcript
- Opt-in WebRTC voice chat, with microphone mute and mutual consent before audio starts
- Device-local communication preferences; text and voice are both off by default
- Optional chess clocks, move history, undo, and step-back review
- Keyboard play and screen-reader announcements
- Landscape and portrait layouts, with the board bounded by the window on both
- WCAG AA contrast in both themes, measured in the test suite
- 1,526 exact, source-linked checkmate puzzles with selectable or mixed difficulty
- Tap-and-drag play across matches, Bot Arena, puzzles, and playable rule demonstrations
- Full visual reserve trays on live, puzzle, tutorial, and recorded-game boards
- One shared board/reserve renderer across matches, Bot Arena, editor, tutorial, puzzles, and library replay
- One shared AI-strength profile across live bot play, Bot Arena, and tournaments (Learning/Steady/Sharp: depth 2/3/4)
- Desktop and mobile browser E2E tests for all shipped happy paths
- First-visit interactive tutorial, with playable rule demos directly on the homepage
- Permanent GitHub Release archives for tournament and puzzle research bundles

## Roadmap

The original repository did not preserve a numbered V2/V3 plan, so the versions are now defined here:

- **V2 — social and presentation:** light/dark themes, private in-match P2P text chat, quick messages,
  and opt-in voice chat. Implemented.
- **V3 — competitive play:** optional chess clocks and a move-history/replay view. Implemented;
  untimed remains the default.

Beyond V3 the work has been correctness and craft rather than features: see the Log at the end of
[`DECISIONS.md`](DECISIONS.md), and its Known gaps for what is deliberately still open.
