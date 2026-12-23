import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The body of one at-rule, read by balancing braces rather than by slicing. */
function block(css, opener) {
  const start = css.indexOf(opener);
  if (start < 0) return '';
  let depth = 0;
  for (let index = css.indexOf('{', start); index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    else if (css[index] === '}' && (depth -= 1) === 0) return css.slice(start, index + 1);
  }
  return css.slice(start);
}

test('every service-worker shell entry exists', async () => {
  const source = await readFile(resolve(root, 'sw.js'), 'utf8');
  const shell = source.match(/const SHELL = \[([\s\S]*?)\];/)?.[1] ?? '';
  const paths = [...shell.matchAll(/'\.\/(.*?)'/g)].map((match) => match[1]).filter(Boolean);
  assert.ok(paths.length >= 10);
  await Promise.all(paths.map((path) => access(resolve(root, path))));
});

test('a checked king has an unmistakable turn warning and board marker', async () => {
  const [game, controller, css, translations] = await Promise.all([
    readFile(resolve(root, 'game.html'), 'utf8'),
    readFile(resolve(root, 'src/main.js'), 'utf8'),
    readFile(resolve(root, 'styles.css'), 'utf8'),
    readFile(resolve(root, 'src/i18n.js'), 'utf8'),
  ]);
  assert.match(game, /id="turn-card"[^>]+aria-live="polite"/);
  assert.match(controller, /if \(isInCheck\(position, humanColor\)\) \{\s*return \{ title: 'CHECK — defend your king', detail: playDetail\(\), waiting: false, check: true \}/);
  assert.match(controller, /turnCard\.classList\.toggle\('is-check', Boolean\(check\)\)/);
  assert.match(controller, /warning \? `, in \$\{warning\}` : ''/);
  // The two most important words in the game were literals in a stylesheet,
  // where i18n cannot reach them, so a Japanese player read English on the
  // board. They are data attributes the CSS reads.
  assert.match(css, /\.board \.board-row \.square\[data-state\]::before \{[^}]*content: attr\(data-label\)/);
  assert.doesNotMatch(css, /content: "CHECK/);
  const boardUi = await readFile(resolve(root, 'src/board-ui.js'), 'utf8');
  assert.match(boardUi, /cell\.dataset\.label = state === 'checkmate' \? 'CHECKMATE' : 'CHECK';/);
  assert.match(translations, /'CHECK': '王手', 'CHECKMATE': '詰み'/);
  assert.match(translations, /attributeFilter: \['aria-label', 'placeholder', 'title', 'data-label', 'data-empty'\]/);
  assert.match(css, /\.board \.board-row \.square\.in-check \{[^}]*background-color: var\(--check-square\);[^}]*background-image: none/);
  assert.match(css, /:root\[data-theme="dark"\] \.board \{ --check-square: #[0-9a-f]+; --mate-square: #[0-9a-f]+; --check-edge: #[0-9a-f]+; \}/);
  assert.match(css, /\.board \.board-row \.square\[data-state="checkmate"\]::before \{[^}]*font-size/);
  assert.match(css, /\.game-page \.turn-card\.is-check \{[^}]*border-color: var\(--danger\)/);
  assert.match(translations, /'CHECK — defend your king': '王手！キングを守ってください'/);
});

test('AI viewing stays in the browser and tournaments publish one artifact plus a durable release', async () => {
  const [lobby, watch, viewer, workflow, readme] = await Promise.all([
    readFile(resolve(root, 'index.html'), 'utf8'),
    readFile(resolve(root, 'watch.html'), 'utf8'),
    readFile(resolve(root, 'src/watch-ui.js'), 'utf8'),
    readFile(resolve(root, '.github/workflows/tournament.yml'), 'utf8'),
    readFile(resolve(root, 'README.md'), 'utf8'),
  ]);
  assert.match(lobby, /id="bot-arena"/);
  assert.match(watch, /id="watch-previous"/);
  assert.match(watch, /id="watch-next"/);
  assert.match(watch, /id="watch-auto"/);
  assert.match(watch, /id="watch-branch"/);
  assert.match(watch, /id="watch-edit"/);
  assert.match(viewer, /controllerSearch\(controller\(position\.turn\)\)/);
  assert.match(viewer, /buildEditedPosition/);
  // Tournaments stay an Actions-only batch process: the lobby must not offer
  // running one as a mode. A footer link to the published artifacts is not
  // that — it is where the library's 1,099 games came from.
  const modes = lobby.slice(lobby.indexOf('mode-buttons'), lobby.indexOf('</section>', lobby.indexOf('mode-buttons')));
  assert.doesNotMatch(modes, /tournament/i);
  assert.equal([...workflow.matchAll(/actions\/upload-artifact@/g)].length, 1);
  assert.match(workflow, /gh release (?:create|upload)/);
  assert.match(workflow, /contents: write/);
  assert.doesNotMatch(workflow, /strategy:\s*\n\s*matrix:/);
  assert.match(readme, /AI tournament workflow/);
  assert.match(readme, /exactly one downloadable GitHub/);
  assert.match(readme, /games\.jsonl/);
});

test('checkmate puzzles are filtered, randomized, and played from verified data', async () => {
  const [lobby, page, ui, workflow] = await Promise.all([
    readFile(resolve(root, 'index.html'), 'utf8'),
    readFile(resolve(root, 'puzzles.html'), 'utf8'),
    readFile(resolve(root, 'src/puzzle-ui.js'), 'utf8'),
    readFile(resolve(root, '.github/workflows/puzzles.yml'), 'utf8'),
  ]);
  assert.match(lobby, /id="solve-puzzles"/);
  for (const level of [1, 2, 3, 4]) assert.match(page, new RegExp(`name="puzzle-level" value="${level}"`));
  assert.match(page, /id="puzzle-hide-depth"/);
  assert.match(page, /id="puzzle-auto-next"/);
  assert.match(ui, /fetch\('\.\/data\/puzzles\.json'\)/);
  assert.match(ui, /crypto\.getRandomValues/);
  assert.match(ui, /puzzle\.solutions\.find/);
  assert.match(ui, /beginBoardDrag/);
  assert.match(ui, /beginBankDrag/);
  assert.match(page, /id="puzzle-top-reserve"/);
  assert.match(page, /id="puzzle-bottom-reserve"/);
  assert.match(page, /class="puzzle-feedback"[^>]+data-state="ready"/);
  assert.match(workflow, /--shards 64/);
  assert.match(workflow, /needs: extract/);
  assert.match(workflow, /gh release (?:create|upload)/);
});

test('rules are playable and recorded positions can branch into the full arena', async () => {
  const [lobby, tutorial, library, libraryUi, arena] = await Promise.all([
    readFile(resolve(root, 'index.html'), 'utf8'),
    readFile(resolve(root, 'src/tutorial.js'), 'utf8'),
    readFile(resolve(root, 'library.html'), 'utf8'),
    readFile(resolve(root, 'src/library-ui.js'), 'utf8'),
    readFile(resolve(root, 'src/watch-ui.js'), 'utf8'),
  ]);
  // Four rules, four affordances: rule 1 states a fact, so its lesson is the
  // geometry — two kings on named squares and a move that shows the direction.
  assert.equal((lobby.match(/class="rule-demo-trigger btn"/g) ?? []).length, 4);
  assert.match(lobby, /id="rules-demo"[^>]+hidden/);
  assert.match(tutorial, /new Worker\('\.\/src\/bot-worker\.js'/);
  assert.match(tutorial, /beginBoardDrag/);
  assert.match(tutorial, /beginBankDrag/);
  assert.doesNotMatch(lobby, /id="replay-tutorial"/);
  assert.match(tutorial, /schness-tutorial-seen/);
  assert.match(library, /id="replay-black-reserve"/);
  assert.match(library, /id="replay-white-reserve"/);
  assert.match(library, /id="replay-play-here"/);
  assert.match(libraryUi, /schness-arena-position/);
  assert.match(arena, /loadImportedPosition/);
  assert.match(arena, /beginBoardDrag/);
  assert.match(arena, /beginBankDrag/);
});

test('every dynamic board uses the shared board and reserve presentation', async () => {
  const files = ['main.js', 'tutorial.js', 'watch-ui.js', 'puzzle-ui.js', 'library-ui.js'];
  for (const file of files) {
    const source = await readFile(resolve(root, 'src', file), 'utf8');
    assert.match(source, /createBoard\(/, `${file} does not build the shared board`);
    assert.match(source, /renderBoard\(/, `${file} does not render the shared board`);
  }
  const boardUi = await readFile(resolve(root, 'src/board-ui.js'), 'utf8');
  assert.match(boardUi, /dataset\.schnessBoard = 'true'/);
  assert.match(boardUi, /BANK_PIECES\.map/);
  const library = await readFile(resolve(root, 'library.html'), 'utf8');
  assert.match(library, /id="replay-white-reserve"/);
  assert.match(library, /id="replay-black-reserve"/);
});

test('bot color switching starts the bot and arena history cannot move the page', async () => {
  const [game, main, arena] = await Promise.all([
    readFile(resolve(root, 'game.html'), 'utf8'),
    readFile(resolve(root, 'src/main.js'), 'utf8'),
    readFile(resolve(root, 'src/watch-ui.js'), 'utf8'),
  ]);
  assert.match(game, /id="swap-side"[^>]*>Play Black</);
  assert.match(main, /resetState\('bot', opponent\(humanColor\)\);[\s\S]*?showMatch\(\);[\s\S]*?requestBotMove\(\);/);
  assert.doesNotMatch(arena, /scrollIntoView/);
  assert.match(arena, /moves\.scrollTop/);
});

test('dragging hides the source until a legal commit or cancelled restore', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  assert.match(css, /\.drag-source \.piece\s*\{[^}]*visibility:hidden!important;[^}]*opacity:0!important/);
  for (const file of ['main.js', 'tutorial.js', 'watch-ui.js', 'puzzle-ui.js']) {
    const source = await readFile(resolve(root, 'src', file), 'utf8');
    assert.match(source, /classList\.add\('drag-ghost'\)/, file);
    assert.match(source, /\.ghost\?\.remove\(\)/, file);
    assert.match(source, /render\(\)/, file);
  }
});

test('manifest describes a standalone app with a local icon', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, './');
  assert.ok(manifest.icons.every((icon) => icon.src.startsWith('./')));
});

test('every installed icon is a real file at the size it claims', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  for (const icon of manifest.icons) {
    const file = await readFile(resolve(root, icon.src));
    if (icon.type !== 'image/png') continue;
    assert.equal(file.subarray(1, 4).toString(), 'PNG', `${icon.src} is not a png`);
    const declared = `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
    assert.equal(declared, icon.sizes, `${icon.src} is ${declared}, declared ${icon.sizes}`);
  }
});

test('the maskable icon is its own artwork, with room to be masked', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  const maskable = manifest.icons.filter((icon) => icon.purpose?.split(' ').includes('maskable'));
  assert.equal(maskable.length, 1, 'exactly one icon should be the maskable one');
  // Android masks this to a circle or a squircle. Art drawn to the edge — the
  // same file as the plain icon — gets its corners cut off, so the maskable
  // one is drawn smaller inside a safe zone and is a different file.
  const others = manifest.icons.filter((icon) => !icon.purpose?.split(' ').includes('maskable'));
  for (const icon of others) {
    assert.notEqual(icon.src, maskable[0].src, `${icon.src} is served as both plain and maskable`);
  }
  assert.ok(others.length, 'nothing is left to use where masking is not applied');
});

test('iOS gets a png to put on the home screen', async () => {
  // Without this Safari screenshots the page and uses that as the icon.
  for (const file of ['index.html', 'game.html', 'watch.html', 'library.html', 'puzzles.html']) {
    const html = await readFile(resolve(root, file), 'utf8');
    const link = html.match(/<link rel="apple-touch-icon" href="([^"]+)"/);
    assert.ok(link, `${file} has no apple-touch-icon`);
    const png = await readFile(resolve(root, link[1]));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 180, 'apple-touch-icon should be 180x180');
  }
});

test('the black knight carries no stray corner-bracket stroke', async () => {
  const knight = await readFile(resolve(root, 'assets/pieces/bN.svg'), 'utf8');
  // A third path used to stroke a white rounded bracket that floated clear of the silhouette.
  assert.doesNotMatch(knight, /M600 706\.9/);
  assert.doesNotMatch(knight, /stroke="#f2f2f2"/);
  assert.doesNotMatch(knight, /275\.5 673\.8/);
  // Only the body and its light interior detail remain.
  assert.equal([...knight.matchAll(/<path\b/g)].length, 2);
  assert.match(knight, /<path fill="#f2f2f2" d="M177\.4 578\.1/);
});

test('the board is drawn one way, on every surface that shows one', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  // It is the most identifying object on the site and it was drawn twice: an
  // 8px frame, .65rem and a two-layer shadow in the rules dialog; a 1px
  // hairline, .3rem and none in a match. No page may restate any of the three.
  assert.match(css, /\.board\{[^}]*border:6px solid var\(--ink\);border-radius:var\(--radius-card\)/);
  for (const page of ['.game-page', '.watch-page', '.puzzle-stage', '.replay-stage', '.demo-stage']) {
    const rule = css.match(new RegExp(`\\${page} \\.board\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    assert.doesNotMatch(rule, /border|radius|shadow/, `${page} redraws the board frame`);
  }
  assert.match(css, /--board-light:#E9DCBE/);
  assert.doesNotMatch(css, /--board-light:#dde2de|--board-light:#b8c0ba/);
});

test('board rows are fixed and every vector piece uses the same box', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  assert.match(css, /grid-template-rows:\s*repeat\(4, minmax\(0, 1fr\)\)/);
  // The Georgia/Unicode glyph path is gone — pieces are <img>, so its
  // font sizes, --piece-color and text-shadow outlines drew nothing at all.
  assert.doesNotMatch(css, /--piece-color|--piece-stroke|Georgia/);
  assert.match(css, /\[hidden\]\s*{\s*display:\s*none\s*!important;/);
  assert.match(css, /\.piece,[\s\S]*?\.bank-piece \.piece-king\s*{[\s\S]*?width:\s*82%;[\s\S]*?height:\s*82%;[\s\S]*?object-fit:\s*contain;/);
  // One box, said once. Five per-page copies restated 78% and could drift;
  // only the shared rule and the drag ghost size a piece now.
  assert.equal([...css.matchAll(/object-fit:\s*contain/g)].length, 2);
  assert.doesNotMatch(css, /(width|height):\s*78%/);
  assert.match(css, /\.bank-piece,\s*\n\.bank-slot\s*{[\s\S]*?width:\s*50px/);
  assert.match(css, /\.bank-slot\s*{[\s\S]*?border:\s*1px dashed var\(--line\)/);
  assert.match(css, /\.bank-piece\.selected\s*{[\s\S]*?border-color:\s*var\(--ink\)/);
  assert.match(css, /\.game-page \.bank-piece:disabled,[\s\S]*?opacity:\s*1/);
  assert.match(css, /--mobile-board-size:\s*min\([^;]+66svh/);
  assert.match(css, /\.player\s*{[\s\S]*?justify-content:\s*space-between/);
  assert.match(css, /\.game-page \.player strong,[\s\S]*?white-space:\s*nowrap/);
  assert.doesNotMatch(css, /--piece-cell/);
  assert.doesNotMatch(css, /\.bank-empty/);
  assert.doesNotMatch(css, /\.fallback\s*{[^}]*margin:\s*-/);
  assert.match(css, /\.square\.last-from, \.square\.last-to/);
  // The in-check wash was a radial-gradient that `.board .board-row
  // .square.in-check` then set to `background-image: none` on every board.
  assert.doesNotMatch(css, /radial-gradient/);
});

test('a wait that has gone on too long says what it cannot rule out', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const html = await readFile(resolve(root, 'game.html'), 'utf8');
  // The bundled WebRTC config carries STUN and no TURN, so a symmetric-NAT
  // pair never connects and never will — and peers exchange nothing until
  // WebRTC is up, so neither side learns the other is even there. After a long
  // wait the card stops implying that patience is the answer.
  // The schedule itself is pure and unit-tested in test/matchmaking.test.js;
  // what belongs here is that the card is wired to it and nothing else.
  assert.match(main, /import \{ searchMessage \} from '\.\/matchmaking\.js';/);
  assert.match(main, /searchStatus\.textContent = searchMessage\(waited, stalled\);/);
  // One line that rewrites itself, so the card never changes height. It used
  // to grow two paragraphs, each with its own "Play the bot instead" button.
  assert.doesNotMatch(html, /id="search-stalled"|id="search-quiet"|id="stalled-bot"|id="quiet-bot"/);
  assert.equal([...html.matchAll(/Play the bot/g)].length, 2, 'one escape while waiting, one when expired');
  assert.match(html, /id="waiting-bot"[^>]*>Play the bot while you wait/);
  assert.match(html, /id="search-status" role="status"/);
});
test('the board is a real grid, and the rules can be scrolled from a keyboard', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const boardUi = await readFile(resolve(root, 'src/board-ui.js'), 'utf8');
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  // `role="grid"` over sixteen bare buttons is a critical axe violation and
  // gives a screen reader no row or column position. The rows are real
  // elements, not `display: contents` — browsers have dropped those from the
  // accessibility tree, which is the failure that looks like it works.
  assert.match(main, /createBoard\(board/);
  assert.match(boardUi, /row\.setAttribute\('role', 'row'\)/);
  assert.match(boardUi, /cell\.setAttribute\('role', 'gridcell'\)/);
  assert.match(css, /\.board-row\{display:grid;grid-template-columns:repeat\(4, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(css, /\.board-row\{[^}]*display:contents/);
  // The checkerboard is per row now; the flat nth-child(8n+…) run cannot work
  // once the squares are nested, and would silently paint the board plain.
  assert.match(css, /\.board-row:nth-child\(odd\) \.square:nth-child\(even\)/);
  assert.match(css, /\.board-row:nth-child\(even\) \.square:nth-child\(odd\)/);
  assert.doesNotMatch(css, /\.square:nth-child\(8n\+2\)/);

  // A scrolling region no keyboard can reach holds the rules hostage to a
  // mouse. Both copies of the dialog, since the pages carry one each.
  for (const page of ['game.html', 'index.html']) {
    const html = await readFile(resolve(root, page), 'utf8');
    assert.match(html, /<div class="dialog-body" tabindex="0" role="group" aria-label="[^"]+">/, page);
  }
});

test('state tokens are defined in both themes and no decorative gradient remains', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  const block = (selector) => css.match(new RegExp(`${selector}\\s*{([^}]*)}`))?.[1] ?? '';
  const light = block(':root');
  const dark = block(':root\\[data-theme="dark"\\]');
  for (const token of ['--ok', '--warn', '--danger', '--sunk', '--hairline']) {
    assert.match(light, new RegExp(`${token}:#`), `${token} missing from the light theme`);
    assert.match(dark, new RegExp(`${token}:#`), `${token} missing from the dark theme`);
  }
  // body::before held the two radial-gradient blobs; the check wash that
  // replaced them was itself overridden on every board, so there are none.
  assert.doesNotMatch(css, /body::before/);
  assert.doesNotMatch(css, /\.lobby-page::before/);
  assert.equal([...css.matchAll(/radial-gradient/g)].length, 0);
});

test('board motion animates a copy, never the piece itself', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const ghost = main.slice(main.indexOf('function releaseGhost'));
  const body = ghost.slice(0, ghost.indexOf('\n}\n'));
  // Animating a piece element does not survive: renders come thick and fast
  // (the bot starting to think triggers one) and the next one throws that
  // element away mid-flight, so the move snaps instead of moving.
  assert.match(body, /frame\.append\(ghost\)/, 'the copy must live outside the squares');
  assert.doesNotMatch(main, /\b(to|from|square)\.append\(ghost\)/, 'nothing may be animated inside a square');
  // Motion is opt-out everywhere else in this app; it is here too.
  const gate = main.slice(main.indexOf('function animateLastAction'));
  assert.match(gate.slice(0, gate.indexOf('\n}\n')), /reducedMotion\.matches/);
  // And the hiding sits on the square, which a render leaves alone.
  assert.match(main, /to\.classList\.add\('is-sliding'\)/);
});

test('a captured piece flies to the reserve of whoever owned it', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const fly = main.slice(main.indexOf('function returnCapturedPiece'));
  const body = fly.slice(0, fly.indexOf('\n}\n'));
  // The animation states the rule the dialog once had backwards: your capture
  // travels away from you, into your opponent's tray. Sending it to the
  // capturer would teach the wrong game.
  assert.match(body, /victim\.owner === humanColor \? humanBank : opponentBank/);
  // A deployment takes nothing off the board, so nothing flies.
  assert.match(body, /last\.from === null/);
});

test('the sheet gates its motion, including the transforms added later', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  assert.match(css, /\.square\.is-sliding \.piece \{[^}]*visibility: hidden/);
  const reduce = block(css, '@media (prefers-reduced-motion: reduce)');
  assert.ok(reduce, 'nothing honours a reduced-motion preference');
  // Two transforms predated the no-preference block and slipped past it.
  assert.match(reduce, /\.mode:not\(:disabled\):hover \{[^}]*transform: none/);
  // Naming the two that slipped is a list, not a rule. Reduced motion means
  // nothing in this block may translate, scale or rotate — including the next
  // one somebody adds.
  for (const [, value] of reduce.matchAll(/(?<![-a-z])transform:\s*([^;}]+)/g)) {
    assert.match(value.trim(), /^(none|inherit)$/, `the reduce block still sets transform: ${value}`);
  }
});

test('a shared link brings its own preview', async () => {
  // The invite page is the link people actually paste, so it needs a card of
  // its own — worded as an invitation rather than as the front page.
  for (const file of ['index.html', 'game.html']) {
    const html = await readFile(resolve(root, file), 'utf8');
    assert.match(html, /<meta property="og:title"/, `${file} has no og:title`);
    assert.match(html, /<meta property="og:description"/, `${file} has no og:description`);
    assert.match(html, /<meta name="twitter:card" content="summary_large_image">/, `${file}`);
    // Scrapers do not resolve relative urls, so the image must be absolute.
    const image = html.match(/<meta property="og:image" content="([^"]+)"/);
    assert.ok(image, `${file} has no og:image`);
    assert.match(image[1], /^https:\/\//, `${file} og:image is not absolute`);
  }
  const lobby = await readFile(resolve(root, 'index.html'), 'utf8');
  const invite = await readFile(resolve(root, 'game.html'), 'utf8');
  const titleOf = (html) => html.match(/<meta property="og:title" content="([^"]+)"/)[1];
  assert.notEqual(titleOf(lobby), titleOf(invite), 'the invite reuses the front page card');
});

test('the social card exists at the size it claims', async () => {
  const png = await readFile(resolve(root, 'assets/social-card.png'));
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  // IHDR carries the real dimensions; the meta tags must not drift from them.
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  const html = await readFile(resolve(root, 'index.html'), 'utf8');
  assert.equal(String(width), html.match(/og:image:width" content="(\d+)"/)[1]);
  assert.equal(String(height), html.match(/og:image:height" content="(\d+)"/)[1]);
  // Below 600px wide, the large-image card silently degrades to a thumbnail.
  assert.ok(width >= 600 && height >= 315, `${width}x${height} is too small to render large`);
});

test('everything tappable on a phone is a 44px target', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  const phone = css.slice(css.lastIndexOf('@media(max-width:899px)'));
  // Measured before this rule: header buttons 33px, New game 37, Moves 43x14.
  const targets = phone.split('}').filter((rule) => rule.includes('min-height: 44px')).join('\n');
  assert.ok(targets, 'the phone layout no longer guarantees a 44px tap target');
  // The second round came from measuring in a browser rather than reading the
  // sheet: Copy on the invite card was 31px, its link field 14, Cancel 37 and
  // a reserve tile 38 on a 320px phone. This test names selectors, so it had
  // nothing to say about any of them — hence the list, which is the only thing
  // it can actually hold.
  for (const selector of ['.text-button', '.reset', '.rail-button', '.moves-link',
    '.link-row input', '.link-row button', '.card-link', '.bank-piece']) {
    assert.ok(targets.includes(selector), `${selector} is not held to a 44px target`);
  }
  // Every control on the whole invite card, since that is the online flow.
  assert.doesNotMatch(phone, /\.card-link \{\s*padding-block: 11px;/);
});

test('the outcome is stated once, and the rail belongs to a live match', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const html = await readFile(resolve(root, 'game.html'), 'utf8');
  // The overlay says how it ended over the board; the turn card said it again
  // underneath, word for word.
  assert.match(main, /resultOverlay\.hidden = false;[\s\S]{0,280}?turnCard\.hidden = true;/);
  // Focus is what tells a screen reader the game ended, and it moves only on
  // the frame the card arrives — renderResult runs on every render. Before
  // this, an ending nobody's move delivered (a resignation, your own mate)
  // was announced by nothing at all and left focus on a covered square.
  assert.match(html, /class="result-card"[^>]*tabindex="-1"[^>]*aria-labelledby="result-headline"[^>]*aria-describedby="result-detail"/);
  assert.match(main, /const arriving = resultOverlay\.hidden;/);
  assert.match(main, /if \(!arriving \|\| resultAnnounced\) return;/);
  assert.match(main, /resultCard\.focus\(\{ preventScroll: true \}\);/);
  // And not through the live region: on a wide screen that is a visible pill,
  // which would print the ending a second time on screen.
  assert.doesNotMatch(main, /announce\(`\$\{summary\.headline\}/);
  // Nothing to undo or resign while a match is still being set up.
  assert.match(main, /matchRail\.hidden = board\.closest\('\.play-area'\)\.hidden;/);
});

test('the chat panel waits for a second player, not just for online mode', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  // `mode` is 'online' from the moment the invite card goes up, so
  // `matchChat.hidden = mode !== 'online'` put a chat button on the waiting
  // screen on any render that ran there — a reload, or a click that redrew.
  assert.doesNotMatch(main, /matchChat\.hidden = mode !== 'online'/);
  assert.match(main, /matchChat\.hidden = !chatAvailable\(\);/);
  assert.match(main, /function chatAvailable\(\) \{\s*return mode === 'online' && Boolean\(network\?\.matched\);/);
});

test('the board is bounded by the height of the window, not only its width', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  // A square sized only by width grew taller than a short window: a phone in
  // landscape showed a rank and a half and hid the player's own king.
  const cap = css.match(/\.board-frame,[^{]*\{[^}]*?width: min\(100%, calc\(100svh[^)]*\)\)/);
  assert.ok(cap, 'the board no longer caps its width by the viewport height');
  // Landscape puts the board beside the panels instead of above them, so the
  // scarce axis is not spent on rows the board could have used.
  const landscape = css.match(/@media \(orientation: landscape\)[^{]*\{[\s\S]*$/);
  assert.ok(landscape, 'the landscape layout is gone');
  assert.match(landscape[0], /grid-template-columns: min\([^)]*100svh[^)]*\)/);
  assert.match(landscape[0], /\.game-page \.board-frame \{[^}]*grid-column: 1/);
});

test('the phone layout hides chrome from the screen, not from screen readers', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  const phone = css.slice(css.lastIndexOf('@media(max-width:899px)'));
  // One clip rule covers the player eyebrow, the reserve label and the toast.
  const clipped = phone.match(/([^}]*?)\{[^}]*?clip: rect\(0 0 0 0\)[^}]*?\}/);
  assert.ok(clipped, 'the phone layout no longer clips its redundant labels');
  for (const selector of ['.eyebrow', '.reserve-label', '.announcement']) {
    assert.match(clipped[1], new RegExp(selector.replace('.', '\\.')));
  }
  // display:none would drop them from the accessibility tree as well, and the
  // banks are named by their reserve label through aria-labelledby.
  assert.doesNotMatch(clipped[0], /display:\s*none/);
});

test('the rules dialog only ever opens from a button', async () => {
  for (const file of ['src/main.js', 'src/lobby.js']) {
    const source = await readFile(resolve(root, file), 'utf8');
    // A match that opens behind a modal is not the instant start we promise.
    assert.doesNotMatch(source, /^\s*rulesDialog\.showModal\(\)/m, `${file} auto-opens the rules`);
    assert.match(source, /data-open-rules/, `${file} lost the Rules button binding`);
  }
  // Naming two files was not the rule. The auto-open had moved into
  // rules-modal.js as `autoStart: lobby-page`, so the lobby opened the dialog
  // on a first visit for a long time while this test passed — and with a real
  // board on the lobby it covered a game that had already started.
  const modal = await readFile(resolve(root, 'src/rules-modal.js'), 'utf8');
  assert.match(modal, /initTutorial\(\{ autoStart: false \}\)/);
  const tutorial = await readFile(resolve(root, 'src/tutorial.js'), 'utf8');
  assert.match(tutorial, /autoStart = false/, 'the default must not open a dialog either');
});

test('lobby and game are separate documents with rules and home navigation', async () => {
  const html = await readFile(resolve(root, 'index.html'), 'utf8');
  const game = await readFile(resolve(root, 'game.html'), 'utf8');
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  assert.match(html, /<dialog[^>]+id="rules-dialog"/);
  // The rules dialog is four numbered rules, a worked board and the gotchas.
  assert.match(html, /Schness in four rules/);
  assert.equal([...html.matchAll(/<li><strong>/g)].length, 4);
  assert.doesNotMatch(html, /Two things that trip people up/);
  assert.match(html, /A deployed piece may not immediately check the opposing king/);
  assert.match(html, /class="rules-confirm btn"[^>]*>Start playing</);
  // The dialog says where it lives, so closing it is not a one-way door.
  assert.match(html, /You can reopen this from <strong>Rules<\/strong> in the header/);
  assert.match(html, /class="rules-skip btn"/);
  // Nothing opens the rules for you, so there is no "don't show this" to offer.
  assert.doesNotMatch(html, /id="rules-optout"/);
  // A 38x4 bar that looked like drag-to-dismiss and had no pointer handler
  // bound to it anywhere in src/. The sheets are full height with a close
  // button, so there was nothing to wire up — the promise was the bug.
  assert.doesNotMatch(html, /dialog-grab/);
  // The three rules are the lobby's pitch, and the bot is the primary action.
  assert.doesNotMatch(html, /class="rules-strip"/);
  assert.equal([...html.matchAll(/data-lesson=/g)].length, 4);
  assert.match(html, /data-open-rules/);
  assert.match(html, /id="bot-arena" class="mode mode-primary btn"/);
  assert.match(html, /id="play-online" class="mode btn"/);
  assert.match(css, /\.rules-dialog\[open\]\s*{\s*display:\s*flex/);
  assert.match(css, /\.dialog-body\s*{[\s\S]*?grid-template-columns:\s*180px minmax\(0, 1fr\)/);
  assert.match(css, /\.dialog-foot\s*{[\s\S]*?background:\s*var\(--sunk\)/);
  // The strip left the markup; its ninety lines of styling stayed behind for
  // three commits. A deleted component is deleted in both places or in neither.
  assert.doesNotMatch(css, /\.rules-strip/);
  // Bot seats are chosen inside the arena where they can change mid-game.
  // Only the online clock remains in the lobby creation dialog.
  assert.match(html, /<dialog id="online-setup"/);
  assert.doesNotMatch(html, /id="setup-summary"/);
  assert.doesNotMatch(html, /name="difficulty"/);
  assert.equal([...html.matchAll(/name="clock"/g)].length, 4);
  assert.match(html, /value="untimed" checked/);
  assert.match(css, /\.segmented\s*{[\s\S]*?grid-template-columns:\s*repeat\(4, minmax\(0, 1fr\)\)/);
  assert.doesNotMatch(css, /\.rules-card/);
  assert.doesNotMatch(html, /id="board"/);
  assert.match(game, /id="board"/);
  assert.match(game, /id="turn-card"[^>]+aria-live="polite"/);
  assert.match(game, /id="turn-title"/);
  assert.match(game, /id="deselect"/);
  assert.match(game, /id="opponent-bank-label"[^>]*>Black reserve/);
  assert.match(game, /id="human-bank-label"[^>]*>Your reserve · tap to deploy</);
  assert.match(game, /class="player-dot"/);
  // The turn card replaced the bare status line.
  assert.doesNotMatch(game, /id="status"/);
  assert.match(css, /\.turn-card\s*{[\s\S]*?border-radius:\s*var\(--radius-card\)/);
  assert.match(css, /grid-template-columns:\s*minmax\(0,1fr\) 312px/);
  assert.match(css, /\.game-page \.play-area\s*{\s*display:\s*contents/);
  // Move list, last-move line and the Undo / Resign pair.
  assert.match(game, /id="moves-body"/);
  assert.match(game, /id="move-first"[^>]+aria-label="Back to the first move"/);
  assert.match(game, /id="last-move-text"/);
  assert.match(game, /id="undo"/);
  assert.match(game, /id="resign"/);
  assert.match(game, /id="review-card"[^>]+hidden/);
  // Keyboard play and the live region.
  assert.match(game, /id="board"[^>]*tabindex="0"/);
  assert.match(game, /id="announcement"[^>]+aria-live="polite"/);
  assert.match(game, /id="shortcuts-dialog"/);
  // Connection states: three cards plus the in-match strip.
  assert.match(game, /id="card-waiting"/);
  assert.match(game, /id="card-reconnect"/);
  assert.match(game, /id="card-expired"/);
  assert.match(game, /id="claim-win"[^>]*>Claim the win</);
  assert.match(game, /id="connection-strip"/);
  // The result card sits over the board, never over the screen.
  assert.match(game, /class="board-frame"/);
  assert.match(game, /id="result-overlay"[^>]+hidden/);
  assert.match(game, /id="result-headline"/);
  // Clocks in the player rows, and sound behind its own switch.
  assert.match(game, /id="human-clock"[^>]+hidden/);
  assert.match(game, /id="opponent-clock"[^>]+hidden/);
  assert.match(game, /id="sound-dialog"/);
  assert.equal([...game.matchAll(/data-cue="/g)].length, 5);
  assert.match(game, /data-open-sound/);
  assert.match(css, /\.clock\s*{[\s\S]*?font-variant-numeric:\s*tabular-nums/);
  assert.match(css, /\.clock\.is-low\s*{\s*font-weight:\s*640/);
  assert.match(css, /\.result-overlay\s*{[\s\S]*?background:\s*rgb\(24 32 28 \/ \.32\)/);
  assert.match(css, /\.result-card h2\s*{[\s\S]*?letter-spacing:\s*-\.045em/);
  // The one motion exception, inside the existing reduced-motion block.
  assert.match(css, /@media\(prefers-reduced-motion:no-preference\)\{[^@]*result-in 160ms/);
  assert.doesNotMatch(game, /id="network-note"/);
  assert.match(css, /\.network-card\s*{[\s\S]*?width:\s*min\(420px, 100%\)/);
  assert.match(css, /\.link-row\s*{[\s\S]*?padding:\s*6px 6px 6px 14px/);
  assert.match(css, /\.pulse i:nth-child\(2\)\s*{\s*opacity:\s*\.45/);
  assert.match(css, /\.progress i\s*{[\s\S]*?background:\s*var\(--warn\)/);
  assert.match(css, /\.connection-strip\.is-danger \.conn-dot/);
  assert.doesNotMatch(css, /\.network-note/);
  assert.match(css, /\.board\.keyboard-active \.square::before\s*{[\s\S]*?attr\(data-name\)/);
  assert.match(css, /\.game-page \.square\.is-cursor\s*{[\s\S]*?var\(--focus\)/);
  assert.match(css, /\.announcement:empty\s*{\s*display:\s*none/);
  assert.match(game, /@ marks a deployment from reserve/);
  assert.match(css, /\.moves-row\s*{[\s\S]*?grid-template-columns:\s*30px 1fr 1fr/);
  assert.match(css, /\.moves-head\s*{[\s\S]*?background:\s*var\(--sunk\)/);
  assert.match(css, /\.last-move\s*{[\s\S]*?background:\s*var\(--sunk\)/);
  assert.match(css, /\.play-area\.is-reviewing \.reserve\s*{[\s\S]*?opacity/);
  const history = await readFile(resolve(root, 'src/history.js'), 'utf8');
  assert.match(history, /resultingKey/);
  assert.match(game, /id="back-to-menu"[^>]+href="\.\/"/);
  assert.match(game, /src="\.\/src\/main\.js(?:\?v=\d+)?"/);
  assert.doesNotMatch(game, /id="alternate-mode"/);
  assert.match(html, /src="\.\/src\/lobby\.js(?:\?v=\d+)?"/);
  assert.match(html, /<body class="lobby-page">/);
  assert.doesNotMatch(html, /mini-board|Small board|Deep trouble/);
  assert.doesNotMatch(html, /data-open-settings|text-chat-setting|voice-chat-setting/);
  assert.doesNotMatch(game, /data-open-settings|text-chat-setting|voice-chat-setting/);
  assert.match(game, /id="peer-audio"[^>]+autoplay/);
  assert.match(game, /id="peer-video"[^>]+autoplay[^>]+playsinline/);
  assert.match(game, /id="local-video"[^>]+autoplay[^>]+muted[^>]+playsinline/);
  for (const phrase of ['Good luck', 'Nice move', 'Oops', 'Good game', 'Rematch?']) {
    assert.match(game, new RegExp(`data-quick-message="\\Q${phrase}\\E"`.replace('\\Q', '').replace('\\E', '').replace('?', '\\?')));
  }
  assert.match(game, /id="offer-draw"[^>]+data-quick-action="draw"/);
  assert.match(css, /\.chat-own \.chat-bubble\s*{[\s\S]*?border-radius:\s*var\(--radius-card\) var\(--radius-card\) var\(--radius-control\) var\(--radius-card\)/);
  assert.match(css, /\.chat-event\s*{[\s\S]*?border-radius:\s*var\(--radius-pill\)/);
  assert.match(game, /id="voice-toggle"[^>]+aria-pressed="false"[^>]*>Audio off</);
  assert.match(game, /id="video-toggle"[^>]+aria-pressed="false"[^>]*>Video off</);
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const boardUi = await readFile(resolve(root, 'src/board-ui.js'), 'utf8');
  assert.match(boardUi, /piece-\$\{piece\}/);
  assert.match(main, /function commit\(action\)/);
  assert.match(main, /takeback-request/);
  assert.match(main, /function offerDraw/);
  assert.match(main, /const difficulty = botDifficulty\(\)/);
  assert.match(main, /difficultyDepth\(difficulty\)/);
  assert.match(main, /repetitionAversion: difficulty === 'sharp'/);
  assert.match(main, /soundBoard\.play/);
  const soundModule = await readFile(resolve(root, 'src/sound.js'), 'utf8');
  // The context is built in one place, and only once something plays.
  assert.equal([...soundModule.matchAll(/new AudioContextClass\(\)/g)].length, 1);
  assert.ok(soundModule.indexOf('new AudioContextClass()') > soundModule.indexOf('function ensureContext'));
  assert.match(main, /offered a draw · declined/);
  assert.match(main, /function onBoardKey/);
  assert.match(main, /announceOpponentAction/);
  assert.match(boardUi, /createElement\('img'\)/);
  assert.match(boardUi, /image\.draggable = false/);
  assert.match(main, /pieceRect:.*getBoundingClientRect/);
  assert.match(main, /ghost\.style\.width/);
  assert.match(main, /pointerdown/);
  assert.match(main, /elementFromPoint/);
  assert.match(main, /getUserMedia\(\{ audio: false, video: true \}\)/);
  assert.match(main, /function toggleChat/);
  assert.match(main, /network\.onRoomFull\(showRoomFull\)/);
  // A used or stale link is now the expired-link card, not a line of muted text.
  assert.match(main, /function showCard/);
  assert.match(main, /function renderConnection/);
  assert.match(main, /function flushOutbox/);
  assert.doesNotMatch(main, /networkNote/);
  assert.match(main, /mobileChatQuery/);
  assert.match(main, /unreadMessages/);
  assert.match(css, /\.drag-ghost\s*{/);
  assert.match(css, /transform:\s*translate\(-50%, -50%\)/);
  assert.match(css, /touch-action:\s*none/);
  // Row 6, from the block that actually wins: an earlier copy of this rule
  // placed it in row 5 and was overridden in full a thousand lines later.
  assert.match(css, /\.game-page \.match-chat \{[\s\S]*?grid-column:\s*2;[\s\S]*?grid-row:\s*6;/);
  assert.match(css, /@media\(max-width:899px\)[\s\S]*?\.game-page \.match-chat\s*{[\s\S]*?position:\s*fixed/);
  assert.match(css, /\.game-page \.match-chat\.chat-collapsed/);
  assert.match(css, /max-height:\s*calc\(min\(82dvh, 42rem\) - 3\.2rem\)/);
  assert.doesNotMatch(html, />4 × 4 chess</);
});

test('the call never outranks the game, and never starts itself', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const html = await readFile(resolve(root, 'game.html'), 'utf8');
  // The reason goes up before the browser prompt does. A permission dialog
  // with no reason in front of it is a dialog people decline.
  assert.match(main, /microphoneStarting = true;\s*await explainMedia\('audio'\);/);
  assert.match(main, /cameraStarting = true;\s*await explainMedia\('video'\);/);
  assert.match(main, /async function explainMedia\(kind\) \{\s*voiceStatus\.textContent = MEDIA_REASONS\[kind\];/);
  // Both off in the markup, so a match cannot open with either running.
  assert.match(html, /id="voice-toggle"[^>]*aria-pressed="false"[^>]*>Audio off</);
  assert.match(html, /id="video-toggle"[^>]*aria-pressed="false"[^>]*>Video off</);
  // Video first, audio second, the clock never.
  assert.match(main, /const drop = nextDegradation\(\{/);
  assert.match(main, /if \(drop === 'video'\) \{\s*stopCamera\(\);/);
  assert.doesNotMatch(main, /nextDegradation[\s\S]{0,400}stopClockTicking/);
  // Said in the interface, not only in a README.
  assert.match(html, /Peer-to-peer · not recorded · not stored/);
  assert.match(main, /connectionText = report \? connectionSummary\(report\) : '';/);
  assert.match(html, /id="on-air"[^>]*role="status"/);
});

test('a move carries the clock, the receiver settles it, and a flag is a message', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  // The receiving side used to charge nobody: the mover's clock was only ever
  // spent on the mover's own screen, for the whole time between its own moves.
  assert.match(main, /chargeClock\(before\.turn, message\.clock\);/);
  assert.match(main, /sendGameMessage\(\{ \.\.\.message, clock: clockReport\(clock\) \}\);/);
  assert.match(main, /clock = adoptReport\(clock, mover, report\);/);
  // A flag is told to the other side, and a claim about our own time is
  // checked against our own clock before it is believed.
  assert.match(main, /network\.sendControl\(\{ kind: 'flag', side: running \}\)/);
  assert.match(main, /payload\?\.kind === 'flag'/);
  assert.match(main, /if \(clock\[humanColor\] - spent > SYNC_TOLERANCE\) return;/);
  // And a move that arrives after the match ended is not applied over it.
  assert.match(main, /if \(mode !== 'online' \|\| disconnected \|\| matchOver\(\) \|\| position\.turn === humanColor\) return;/);
});

test('every script and stylesheet a page loads is one the shell precaches', async () => {
  const sw = await readFile(resolve(root, 'sw.js'), 'utf8');
  const shell = new Set([...(sw.match(/const SHELL = \[([\s\S]*?)\];/)?.[1] ?? '')
    .matchAll(/'(\.\/.*?)'/g)].map((match) => match[1]));
  for (const page of ['index.html', 'game.html', 'watch.html', 'library.html', 'puzzles.html']) {
    const html = await readFile(resolve(root, page), 'utf8');
    for (const [, href] of html.matchAll(/(?:href|src)="(\.\/(?:src|vendor)\/[^"]+|\.\/[\w-]+\.css)"/g)) {
      assert.ok(shell.has(href), `${page} loads ${href}, which SHELL does not precache`);
    }
  }
});

test('a deploy reaches players who already have the app cached', async () => {
  const sw = await readFile(resolve(root, 'sw.js'), 'utf8');
  // Cache-first with no revalidation meant a deploy that did not bump CACHE
  // was invisible: sw.js stayed byte-identical, no update ever installed, and
  // returning players kept the old shell indefinitely. Six deploys did that.
  assert.doesNotMatch(sw, /cached \|\| fetch\(event\.request\)\)\);/,
    'the fetch handler is cache-first again, so a missed CACHE bump goes unnoticed');
  assert.match(sw, /caches\.open\(CACHE\)\.then\(\(cache\) => cache\.put\(/,
    'nothing refreshes the cache in the background');
  assert.match(sw, /const CACHE = 'schness-v(\d+)'/);
});

test('only the lobby reloads itself when a new worker takes over', async () => {
  const lobby = await readFile(resolve(root, 'src/lobby.js'), 'utf8');
  const match = await readFile(resolve(root, 'src/main.js'), 'utf8');
  assert.match(lobby, /controllerchange/);
  // Guarded, or the very first install would reload a page nobody asked to reload.
  assert.match(lobby, /wasControlled/);
  // The match page must never: a reload there throws away the game in progress.
  assert.doesNotMatch(match, /controllerchange|location\.reload/,
    'the match page would lose a live board');
});

test('the manifest carries what an install dialog asks for', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  for (const field of ['id', 'lang', 'dir', 'categories', 'screenshots', 'shortcuts']) {
    assert.ok(manifest[field], `the manifest has no ${field}`);
  }
  // Without a screenshot for each form factor, Android falls back to the
  // minimal install prompt instead of the richer one.
  const factors = manifest.screenshots.map((shot) => shot.form_factor);
  assert.ok(factors.includes('narrow') && factors.includes('wide'), `only ${factors}`);
  for (const shot of manifest.screenshots) {
    const png = await readFile(resolve(root, shot.src));
    assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, shot.sizes, `${shot.src}`);
  }
  // Landscape on a phone is a supported layout, so nothing may lock rotation.
  assert.equal(manifest.orientation, undefined, 'the app plays in both orientations');
});

test('every shortcut lands somewhere the lobby understands', async () => {
  const manifest = JSON.parse(await readFile(resolve(root, 'manifest.webmanifest'), 'utf8'));
  const { launchIntent } = await import('../src/navigation.js');
  assert.ok(manifest.shortcuts.length);
  for (const shortcut of manifest.shortcuts) {
    assert.ok(shortcut.url.startsWith('./'), `${shortcut.url} leaves the manifest scope`);
    const intent = launchIntent(new URL(shortcut.url, 'https://schness.com/').search);
    assert.ok(intent, `${shortcut.url} does not start anything`);
  }
});

test('adding to a home screen opens the app, not a browser tab', async () => {
  for (const page of ['index.html', 'game.html', 'watch.html']) {
    const html = await readFile(resolve(root, page), 'utf8');
    // Without these iOS launches the shortcut inside Safari's chrome.
    assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes">/, page);
    assert.match(html, /<meta name="mobile-web-app-capable" content="yes">/, page);
    assert.match(html, /<meta name="apple-mobile-web-app-title" content="Schness">/, page);
  }
});

test('the end of a match arrives, rather than simply being there', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  const gated = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
  const entrance = gated.slice(0, gated.indexOf('\n}\n'));
  // Gated like everything else that moves, and keyed off :not([hidden]) so it
  // plays on the frame the overlay appears and not on every render after.
  assert.match(entrance, /\.result-overlay:not\(\[hidden\]\) \{[^}]*animation: result-veil/);
  assert.match(entrance, /\.result-overlay:not\(\[hidden\]\) \.result-card \{[^}]*animation: result-rise/);
  assert.match(entrance, /@keyframes result-rise \{[^}]*translateY\(16px\)/);
});

test('only a turn still in flight animates, never a finished game', async () => {
  const main = await readFile(resolve(root, 'src/main.js'), 'utf8');
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  // is-waiting is also true at checkmate, a draw and a resignation, so the
  // loader hangs off is-pending instead: a finished game must not sit there
  // pulsing as though a move is coming.
  assert.match(css, /\.turn-card\.is-pending \.turn-dot \{[^}]*animation/);
  assert.doesNotMatch(css, /\.turn-card\.is-waiting \.turn-dot \{[^}]*animation/);
  assert.match(main, /classList\.toggle\('is-pending'/);
  // And nobody is marked on-move once the match has ended, however it ended.
  assert.match(main, /function matchOver\(/);
  assert.match(main, /active-player', position\.turn === humanColor && !matchOver/);
});


test('turn copy cannot resize the play layout', async () => {
  const css = await readFile(resolve(root, 'styles.css'), 'utf8');
  assert.match(css, /\.game-page \.turn-card:not\(\.review-card\)\s*\{[^}]*min-height:\s*6\.375rem;[^}]*margin-bottom:\s*1rem;/);
  assert.match(css, /@media \(max-width: 760px\)[\s\S]*?\.game-page \.turn-card:not\(\.review-card\)\s*\{[^}]*min-height:\s*4\.75rem;[^}]*margin-bottom:\s*\.875rem;/);
});

test('the deployed site is the app without the research, and misses nothing the app loads', async () => {
  const workflow = await readFile(resolve(root, '.github/workflows/pages.yml'), 'utf8');
  const staged = workflow.match(/cp -R (.*) _site\//)?.[1].split(' ') ?? [];
  assert.match(workflow, /path: _site/);
  assert.ok(!staged.includes('research') && !staged.includes('.'));
  const sw = await readFile(resolve(root, 'sw.js'), 'utf8');
  const shell = [...sw.match(/const SHELL = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']+)'/g)].map((match) => match[1]);
  for (const file of shell) {
    const top = file.split('/')[0];
    assert.ok(staged.includes(top) || staged.includes(`*.${top.split('.').at(-1)}`), `${file} is not deployed`);
  }
});
