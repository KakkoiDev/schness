import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

/** Controls that change what a player sees or plays, checked by their result on the page. */
const boardOf = (page, id) => page.locator(id).evaluate((board) => [...board.querySelectorAll('.square')]
  .map((square) => square.querySelector('.piece')?.className.replace(/\s+/g, ' ').trim() ?? '').join('|'));

async function startBotGame(page) {
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot');
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator('#undo')).toBeEnabled();
}

async function onlyPuzzle(page, wanted, variant = 'canonical', { asRecorded = true } = {}) {
  const file = { canonical: 'puzzles.json', 'mix-dkcx': 'standard-puzzles.json' }[variant] ?? `${variant}-puzzles.json`;
  const corpus = JSON.parse(await readFile(new URL(`../data/${file}`, import.meta.url), 'utf8'));
  const puzzle = corpus.puzzles.find(wanted);
  await page.addInitScript(() => localStorage.clear());
  await page.route(`**/data/${file}`, (route) => route.fulfill({ json: { ...corpus, puzzles: [puzzle] } }));
  // Without this the puzzle comes up turned, mirrored and in either colour.
  if (asRecorded) await page.addInitScript(() => { crypto.getRandomValues = (values) => values.fill(0); });
  await page.goto(`/puzzles.html?variant=${variant}`);
  await expect(page.locator('#puzzle-name')).toHaveText(`Puzzle ${puzzle.id}`, { timeout: 15_000 });
  const move = async (from, to) => {
    await page.locator(`#puzzle-board [data-square="${from}"]`).click();
    await page.locator(`#puzzle-board [data-square="${to}"]`).click();
  };
  return { puzzle, move, title: page.locator('#puzzle-title'), detail: page.locator('#puzzle-detail') };
}

test('a puzzle is solved by playing it, and a wrong first move is refused', async ({ page }) => {
  const { move, title, detail } = await onlyPuzzle(page, ({ id }) => id === 538);
  const before = await boardOf(page, '#puzzle-board');
  await page.locator('#puzzle-board [data-square="14"]').click();
  const wrong = await page.locator('#puzzle-board .square.target').evaluateAll((squares) =>
    squares.map((square) => square.dataset.square).find((square) => square !== '9'));
  await page.locator(`#puzzle-board [data-square="${wrong}"]`).click();
  await expect(title).toHaveText('That does not force mate');
  expect(await boardOf(page, '#puzzle-board')).toBe(before);
  await move(14, 9);
  await expect(page.locator('#puzzle-board .square:not(:disabled)').first()).toBeVisible();
  await expect(detail).toHaveText('Right so far. Keep going.');
  await move(7, 1);
  await expect(title).toHaveText('Solved');
});

test('a puzzle accepts a different move that mates just as fast', async ({ page }) => {
  // The archive records 7 to 1 as the last move; 7 to 14 is checkmate as well.
  const { move, title, detail } = await onlyPuzzle(page, ({ id }) => id === 538);
  await move(14, 9);
  await expect(page.locator('#puzzle-board .square:not(:disabled)').first()).toBeVisible();
  await expect(detail).toHaveText('Right so far. Keep going.');
  await move(7, 14);
  await expect(title).toHaveText('Solved');
});

test('a puzzle comes back seen from another side, and trying again does not turn it', async ({ page }) => {
  await onlyPuzzle(page, ({ id }) => id === 114, 'double-time', { asRecorded: false });
  const seen = new Set();
  for (let round = 0; round < 12; round += 1) {
    seen.add(await boardOf(page, '#puzzle-board'));
    await page.locator('[data-do="skip"]:visible').click();
  }
  expect(seen.size).toBeGreaterThan(3);
  const before = await boardOf(page, '#puzzle-board');
  await page.locator('[data-do="answer"]:visible').click();
  await expect(page.locator('#puzzle-board .in-checkmate')).toHaveCount(1);
  await page.locator('[data-do="again"]:visible').click();
  expect(await boardOf(page, '#puzzle-board')).toBe(before);
});

test('a long puzzle can be answered to the end', async ({ page }) => {
  const { puzzle, title } = await onlyPuzzle(page, ({ mate }) => mate === 6, 'double-time', { asRecorded: false });
  await expect(title).toHaveText(/ to move\. Mate in 6 actions$/);
  await page.locator('[data-do="answer"]:visible').click();
  await expect(page.locator('#puzzle-board .in-checkmate')).toHaveCount(1, { timeout: 15_000 });
  await expect.poll(async () => (await page.locator('#puzzle-moves li > span').allTextContents()).join(' ').split(/\s+/).filter((word) => word && !/^\d+\.$/.test(word)).length).toBe(puzzle.solutions[0].length);
});

test('puzzles are the standard game by default, and the piece that acted is refused', async ({ page }) => {
  const { puzzle, move, title, detail } = await onlyPuzzle(page, ({ mate, solutions: [line] }) =>
    mate === 2 && line.length === 2 && line[0][0] === 'm' && line[1][0] === 'm', 'mix-dkcx');
  await expect(page.locator('#puzzle-variant')).toHaveValue('mix-dkcx');
  await expect(title).toHaveText(/Mate in 2 actions$/);
  const [first, last] = puzzle.solutions[0];
  await move(first[1], first[2]);
  await expect(page.locator('#puzzle-you-pips')).toHaveAttribute('aria-label', 'One action left');
  await page.locator(`#puzzle-board [data-square="${first[2]}"]`).click();
  await expect(detail).toHaveText('That piece has acted. Use a different one.');
  await expect(page.locator('#puzzle-board .square.target')).toHaveCount(0);
  await move(last[1], last[2]);
  await expect(title).toHaveText('Solved');
});

test('one turn of a Double time puzzle takes two actions', async ({ page }) => {
  const { move, title, detail } = await onlyPuzzle(page, ({ id }) => id === 114, 'double-time');
  await expect(page.locator('#puzzle-variant')).toHaveValue('double-time');
  await expect(title).toHaveText('Black to move. Mate in 2 actions');
  await expect(page.locator('#puzzle-you-pips')).toHaveAttribute('aria-label', '2 actions');
  await move(8, 13);
  await expect(page.locator('#puzzle-you-pips')).toHaveAttribute('aria-label', 'One action left');
  await move(3, 7);
  await expect(title).toHaveText('Solved');
});

test('a Double time puzzle lets the defense finish its own turn before asking again', async ({ page }) => {
  const { puzzle, move, title, detail } = await onlyPuzzle(page, ({ mate, solutions: [line] }) =>
    mate === 2 && line.length === 4 && line[0][0] === 'm' && line[3][0] === 'm', 'double-time');
  const [first, , , last] = puzzle.solutions[0];
  await move(first[1], first[2]);
  await expect(page.locator('#puzzle-board .square:not(:disabled)').first()).toBeVisible();
  await expect(detail).toHaveText('Right so far. Keep going.');
  // One of ours, then both of theirs.
  expect((await page.locator('#puzzle-moves li span:not(:first-child)').allTextContents()).join(' ').trim().split(/\s+/)).toHaveLength(3);
  await expect(page.locator('#puzzle-you-pips')).toBeVisible();
  await move(last[1], last[2]);
  await expect(title).toHaveText('Solved');
});

test('the bot game takes back a full turn and can be reviewed without changing it', async ({ page }) => {
  await startBotGame(page);
  const kings = await boardOf(page, '#board');
  await page.locator('#human-bank .bank-piece').first().click();
  await page.locator('#board .square.target').first().click();
  // Count moves, not pieces: the bot may take the piece at once.
  await expect.poll(() => page.locator('.rail .move-cell').count()).toBeGreaterThan(3);
  await expect(page.locator('#undo')).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('#human-bank .bank-piece').first()).toBeEnabled({ timeout: 15_000 });
  const live = await boardOf(page, '#board');
  // On a phone the review buttons sit in the sheet behind More.
  if (!await page.locator('#move-first').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#move-first').click();
  await expect(page.locator('#board .piece')).toHaveCount(0);
  await page.locator('#move-forward').click();
  await expect(page.locator('#board .piece')).toHaveCount(1);
  await page.locator('#move-back').click();
  await expect(page.locator('#board .piece')).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to the game' }).click();
  expect(await boardOf(page, '#board')).toBe(live);
  await page.locator('#undo').click();
  await expect.poll(() => boardOf(page, '#board')).toBe(kings);
});

test('the board can be played from the keyboard, and Escape lets go of a piece', async ({ page }) => {
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot');
  await expect(page.locator('#board .square.placement')).toHaveCount(4);
  await page.locator('#board').focus();
  await page.keyboard.press('b');
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(page.locator('#board .square[data-visual="13"] .piece-white')).toHaveCount(1);
  await expect(page.locator('#board .piece-black')).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator('#human-bank .bank-piece').first()).toBeEnabled({ timeout: 15_000 });
  await page.locator('#board').focus();
  await page.keyboard.press('1');
  await expect(page.locator('#board .square.target')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#board .square.target')).toHaveCount(0);
  await page.keyboard.press('?');
  await expect(page.locator('#shortcuts-dialog')).toBeVisible();
});

test('a sound switch and the theme survive a reload', async ({ page }) => {
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot');
  const state = () => page.evaluate(() => [document.querySelector('#cue-check').checked, document.documentElement.dataset.theme]);
  const [cue, theme] = await state();
  await page.evaluate(() => { document.querySelector('#cue-check').click(); document.querySelector('[data-theme-toggle]').click(); });
  const changed = [!cue, theme === 'dark' ? 'light' : 'dark'];
  expect(await state()).toEqual(changed);
  await page.reload();
  expect(await state()).toEqual(changed);
});

/** Puts pieces on the arena board while it is being edited. */
const editor = (page) => ({
  press: (name) => page.locator('#watch-actions').getByRole('button', { name }).click(),
  tool: (name) => page.locator(`[data-edit="${name}"]:visible`),
  put: async (owner, piece, square) => {
    await page.locator(`#${owner}-reserve [data-piece="${piece}"]`).click();
    await page.locator(`#watch-board [data-square="${square}"]`).click();
  },
});

test('the arena editor refuses an impossible board and plays from a possible one', async ({ page }) => {
  await page.goto('/watch.html?variant=turncoat');
  const { press, tool, put } = editor(page), pieces = page.locator('#watch-board .piece');
  await tool('open').first().click();
  await tool('clear').click();
  await expect(pieces).toHaveCount(0);
  await put('white', 'king', 12);
  await expect(page.locator('#watch-detail')).toHaveText('Black needs one king.');
  await expect(page.locator('#watch-actions').getByRole('button', { name: 'Start' })).toBeDisabled();
  await put('black', 'king', 3);
  await put('white', 'rook', 9);
  await put('white', 'rook', 13);
  await expect(pieces).toHaveCount(3);
  // The same piece again takes it off, and so does erasing.
  await put('white', 'rook', 13);
  await expect(pieces).toHaveCount(2);
  await put('white', 'rook', 13);
  await put('white', 'bishop', 8);
  await tool('erase').click();
  await page.locator('#watch-board [data-square="8"]').click();
  await expect(pieces).toHaveCount(3);
  await press('Start');
  await expect(page.locator('#watch-board [data-square="13"] .piece-white')).toHaveCount(1);
  await expect(page.locator('#white-reserve .bank-piece')).toHaveCount(2);
  await expect(page.locator('#game-variant')).toHaveValue('canonical');
  expect(page.url()).toContain('variant=canonical');
});

test('the arena editor keeps the standard game, where one side can hold both rooks', async ({ page }) => {
  await page.goto('/watch.html');
  await expect(page.locator('#game-variant')).toHaveValue('mix-dkcx');
  const { press, tool, put } = editor(page);
  await tool('open').first().click();
  await tool('clear').click();
  await put('white', 'king', 12);
  await put('black', 'king', 3);
  await put('white', 'rook', 9);
  await put('white', 'rook', 13);
  await expect(page.locator('#watch-board .piece')).toHaveCount(4);
  await press('Start');
  await expect(page.locator('#watch-board .piece-white')).toHaveCount(3);
  // Black's rook is one of the two on the board, so it is not in reserve as well.
  await expect(page.locator('#black-reserve .bank-piece')).toHaveCount(2);
  await expect(page.locator('#game-variant')).toHaveValue('mix-dkcx');
});

test('discarding an edit brings the game back as it was', async ({ page }) => {
  await page.goto('/watch.html');
  await page.locator('#watch-board .square.placement').first().click();
  await expect(page.locator('#watch-status')).toHaveText('Your turn', { timeout: 20_000 });
  const { press, tool } = editor(page), before = await boardOf(page, '#watch-board');
  await tool('open').first().click();
  await tool('clear').click();
  await press('Discard');
  expect(await boardOf(page, '#watch-board')).toEqual(before);
  await expect(page.locator('#watch-status')).toHaveText('Your turn');
  await expect(page.locator('#white-reserve .bank-piece')).toHaveCount(3);
});

test('the arena board turns round for whoever plays Black', async ({ page }) => {
  await page.goto('/watch.html');
  const above = () => page.evaluate(() => document.querySelector('#black-reserve').getBoundingClientRect().top < document.querySelector('#white-reserve').getBoundingClientRect().top);
  const board = page.locator('#watch-board');
  test.skip(page.viewportSize().height <= 520, 'Reserves stand beside the board');
  await expect(board).toHaveAttribute('data-orientation', 'white');
  expect(await above()).toBe(true);
  await page.locator('#human-side').selectOption('black');
  await expect(board).toHaveAttribute('data-orientation', 'black');
  expect(await above()).toBe(false);
  await expect(page.locator('#black-name')).toHaveText('You');
});

test('the arena replays to any move and can branch from it', async ({ page }) => {
  await page.goto('/watch.html');
  await page.locator('#human-side').selectOption('watch');
  await page.locator('#white-level').selectOption('level 2');
  await page.locator('#black-level').selectOption('level 2');
  await expect.poll(() => page.locator('#watch-moves button').count(), { timeout: 20_000 }).toBeGreaterThan(3);
  const say = (name) => page.locator('#watch-actions').getByRole('button', { name });
  await say('Pause').click();
  await expect(page.locator('#watch-status')).toHaveText('Paused');
  await page.locator('[data-step="first"]:visible').click();
  await expect(page.locator('#watch-board .piece')).toHaveCount(0);
  await page.locator('[data-step="next"]:visible').click();
  await expect(page.locator('#watch-board .piece')).toHaveCount(1);
  await page.locator('#watch-moves button').nth(1).click();
  await expect(page.locator('#watch-board .piece')).toHaveCount(2);
  const labels = () => page.locator('#watch-moves button').allTextContents();
  const original = await labels();
  await say('Branch').click();
  // The later moves are gone. The same bots answer the same position the same way.
  await expect.poll(async () => (await labels()).length).toBeLessThan(original.length);
  await expect.poll(async () => (await labels()).length, { timeout: 20_000 }).toBeGreaterThan(2);
  expect((await labels()).slice(0, 3)).toEqual(original.slice(0, 3));
});

test('the library loads more games and its replay steps both ways', async ({ page }) => {
  await page.goto('/library.html');
  await expect(page.locator('.library-game').first()).toBeVisible({ timeout: 15_000 });
  const shown = await page.locator('.library-game').count();
  await page.locator('#load-more').click();
  await expect.poll(() => page.locator('.library-game').count()).toBeGreaterThan(shown);
  await page.locator('.library-game').first().click();
  const pieces = page.locator('#replay-board .piece');
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await expect(pieces).toHaveCount(2);
  await page.locator('#replay-dialog [data-step="previous"]:visible').click();
  await expect(pieces).toHaveCount(1);
  const turns = await page.locator('#replay-moves li').count();
  await page.locator('#replay-auto').click();
  await expect(page.locator('#replay-status')).toHaveText('Turn 2 of ' + turns, { timeout: 5_000 });
  await page.locator('#replay-dialog [data-step="first"]:visible').click();
  await expect(pieces).toHaveCount(0);
  await expect(page.locator('#replay-auto')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#replay-close').click();
  await expect(page.locator('#replay-dialog')).toBeHidden();
});

test('a hint picks up the right piece, the answer plays the mate, and the puzzle can be tried again', async ({ page }) => {
  const { puzzle, title, detail } = await onlyPuzzle(page, ({ id }) => id === 114, 'double-time');
  const start = await boardOf(page, '#puzzle-board');
  const press = (name) => page.locator('[data-do]').filter({ hasText: new RegExp(`^${name}$`), visible: true }).click();
  await press('Hint');
  await expect(detail).toHaveText('Start with this piece.');
  await expect(page.locator(`#puzzle-board [data-square="${puzzle.solutions[0][0][1]}"]`)).toHaveClass(/selected/);
  await press('Answer');
  await expect(title).toHaveText('That was the answer');
  await expect(page.locator('#puzzle-board .square.in-checkmate')).toHaveCount(1, { timeout: 10_000 });
  await press('Try again');
  await expect(title).toHaveText('Black to move. Mate in 2 actions');
  expect(await boardOf(page, '#puzzle-board')).toBe(start);
});
