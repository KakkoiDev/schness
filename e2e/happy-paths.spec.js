import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { decodeAction } from '../src/library.js';
import { actionKey } from '../src/rules.js';
import { closeRules, openLesson } from './rules-dialog.js';

const data = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const { uniqueGames } = await data('standard-games'), { counts, puzzles } = await data('standard-puzzles');

const GAME_ID = '00000000-0000-4000-8000-000000000001';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('schness-tutorial-seen', '1');
    if (!localStorage.getItem('schness-language')) localStorage.setItem('schness-language', 'en');
  });
});

test('lobby settings, language, theme, rules and online invitation', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Schness home' })).toBeVisible();
  await page.getByRole('button', { name: 'Dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('[data-language-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await page.locator('[data-language-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('button', { name: 'Rules', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Place your king' })).toBeVisible();
  await closeRules(page);
  await page.getByRole('button', { name: /Play a friend/ }).click();
  await expect(page.getByRole('dialog', { name: 'Play a friend' })).toBeVisible();
  await page.locator('#online-setup label:has(input[value="3+2"])').click();
  await expect(page.locator('#online-setup input[value="3+2"]')).toBeChecked();
  await page.getByRole('button', { name: 'Create invitation link' }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('schness-clock'))).toBe('3+2');
  await expect(page).toHaveURL(/game\.html\?game=[0-9a-f-]{36}&mode=online/);
  await expect(page.locator('#turn-title', { hasText: 'Send this link' })).toBeVisible();
  await expect(page.getByLabel('Match link')).toHaveValue(/mode=online/);
});

test('the homepage opens the arena with visible training controls', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#replay-tutorial')).toHaveCount(0);
  // The card is an <a href> now, and "Bot arena" is also a nav link.
  await page.locator('#bot-arena').click();
  await expect(page).toHaveURL(/watch\.html/);
  // Training tools are one of the quiet items now, so they start folded — but
  // they are on this page, which is where all standard bot play happens.
  await expect(page.locator('#watch-training summary')).toBeVisible();
  await page.locator('#watch-training summary').click();
  await expect(page.locator('#watch-training-mate')).toBeVisible();
  await expect(page.locator('#watch-training-advantage')).toBeVisible();
  await page.locator('#watch-training-mate').check();
  await page.locator('#watch-training-advantage').check();
  await expect(page.locator('#watch-analysis-bar')).toBeHidden();
  await page.locator('#watch-board .square.placement').first().click();
  await expect(page.locator('#watch-analysis-bar')).toBeVisible({ timeout: 20_000 });
});

/** The opening of Double time library game 1: White's king on b1 is in check. */
async function handOverCheck(page) {
  const { games } = JSON.parse(await readFile(new URL('../data/double-time-games.json', import.meta.url), 'utf8'));
  await page.addInitScript((actions) => sessionStorage.setItem('schness-arena-position', JSON.stringify({ variant: 'double-time', actions })),
    games.find(({ id }) => id === 1).actions.slice(0, 9).map((action) => actionKey(decodeAction(action))));
}

test('training warns the defender of forced mate before they move', async ({ page }) => {
  await page.goto('/');
  // Archived game 20, with Black to move and no way out.
  const { games } = JSON.parse(await readFile(new URL('../data/games.json', import.meta.url), 'utf8'));
  await page.evaluate((actions) => sessionStorage.setItem('schness-arena-position', JSON.stringify({ variant: 'canonical', actions })),
    games.find(({ id }) => id === 20).actions.slice(0, 21).map((action) => actionKey(decodeAction(action))));
  await page.goto('/watch.html?position=library');
  await page.locator('#human-side').selectOption('black');
  await page.locator('#watch-training summary').click();
  await page.locator('#watch-training-mate').check();
  await expect(page.locator('#watch-training-warning')).toContainText('Danger: White can force mate in 1', { timeout: 10_000 });
  const before = await page.locator('#watch-board').boundingBox();
  await page.locator('#watch-training-advantage').check();
  await expect(page.locator('#watch-analysis-bar')).toBeVisible();
  await expect(page.locator('#watch-analysis-score')).toBeVisible();
  await expect(page.locator('#watch-analysis-bar .analysis-side')).toHaveText(['B', 'W']);
  const rail = await page.locator('#watch-analysis-bar').evaluate((element) => {
    const bar = getComputedStyle(element);
    const fill = getComputedStyle(element.querySelector('.analysis-fill'));
    const track = element.querySelector('.analysis-track').getBoundingClientRect();
    const bounds = element.getBoundingClientRect();
    return {
      clipped: bar.overflow === 'hidden',
      fillRadius: fill.borderRadius,
      trackHeight: track.height,
      railHeight: bounds.height,
      mobileWidth: bounds.width,
    };
  });
  expect(rail.clipped).toBe(true);
  expect(rail.fillRadius).toBe('0px');
  expect(Math.abs(rail.trackHeight - rail.railHeight)).toBeLessThan(1);
  expect(rail.mobileWidth).toBeGreaterThanOrEqual(16);
  const after = await page.locator('#watch-board').boundingBox();
  expect(Math.abs(before.width - after.width)).toBeLessThan(1);
});

test('the rules are exercises against the bot, each adding one rule', async ({ page }) => {
  await page.goto('/');
  // Nothing opens the rules for you.
  await expect(page.locator('#rules-dialog')).toBeHidden();
  await page.locator('header [data-open-rules]').click();
  const title = page.locator('#demo-title'), line = page.locator('#demo-instruction'), next = page.locator('.rules-next'), again = page.locator('#demo-restart');
  const reserve = page.locator('#demo-white-reserve'), square = (at) => page.locator(`#demo-board [data-square="${at}"]`);
  const ready = () => expect(square(0)).toBeEnabled({ timeout: 15_000 });
  const move = async (from, to) => { await ready(); await square(from).click(); await square(to).click(); };
  const drop = async (piece, to) => { await ready(); await reserve.locator(`[data-piece="${piece}"]`).click(); await square(to).click(); };
  const learned = async (words) => { await expect(line).toHaveText(`Good. ${words}`, { timeout: 15_000 }); await expect(next).toHaveAttribute('data-variant', 'primary'); };

  await expect(title).toHaveText('Place your king');
  await expect(page.locator('.rules-back')).toBeHidden();
  await expect(next).toHaveText('Skip');
  await expect(page.locator('#demo-board .square.placement')).toHaveCount(4);
  await square(13).click();
  await learned('The bot placed its king too. Now White starts.');
  await expect(page.locator('#demo-board .piece-black')).toHaveCount(1);
  await next.click();

  await expect(title).toHaveText('Cross the board');
  await move(12, 8);
  await move(8, 4);
  await move(4, 0);
  await learned('A king that reaches the far row wins the game.');
  await next.click();

  await expect(title).toHaveText('Drop a piece');
  await drop('rook', 9);
  await drop('knight', 11);
  await learned('Every action is a drop or a move.');
  await next.click();

  await move(8, 11);
  await expect(line).toHaveText('The bishop is yours. Tap it below the board and drop it.', { timeout: 15_000 });
  await drop('bishop', 9);
  await learned('What you capture is yours to drop. The bot keeps its captures too.');
  await next.click();

  await expect(title).toHaveText('Take two actions');
  await move(8, 10);
  await expect(page.locator('#demo-pips')).toHaveAttribute('aria-label', 'One action left');
  // The rook has acted, so it marks no square.
  await square(10).click();
  await expect(line).toHaveText('That piece has acted. Use a different piece this turn.');
  await expect(page.locator('#demo-board .square.target')).toHaveCount(0);
  await drop('knight', 11);
  await learned('The bot took two as well. Only White’s very first turn has one.');
  await next.click();

  await expect(title).toHaveText('Give check');
  await move(8, 10);
  await learned('Check ends your turn at once, even with an action left.');
  await next.click();

  // A check that lets the king out is not the answer, and starting over is the one thing offered.
  await expect(title).toHaveText('Checkmate');
  await move(7, 3);
  await expect(line).toHaveText('The king got away. Keep the upper rook still: it guards the way out.', { timeout: 15_000 });
  await expect(again).toHaveAttribute('data-variant', 'primary');
  await again.click();
  await move(14, 2);
  await learned('Checkmate wins. A drop may give check, but never checkmate.');
  await next.click();

  await expect(title).toHaveText('Win a game');
  await expect(next).toHaveText('Start playing');
  await next.click();
  await expect(page.locator('#rules-dialog')).toBeHidden();
  // It reopens at the one exercise that is not finished, even after a reload.
  await page.reload();
  await page.locator('header [data-open-rules]').click();
  await expect(title).toHaveText('Win a game');
  await expect(page.locator('#rules-dialog .steps [data-done]')).toHaveCount(7);
});

test('an exercise left while the bot thinks does not get its answer', async ({ page }) => {
  await page.goto('/');
  await openLesson(page, 2);
  await expect(page.locator('#demo-bot-state')).toHaveText('Level 1', { timeout: 15_000 });
  await page.locator('#demo-board [data-square="12"]').click();
  await page.locator('#demo-board [data-square="8"]').click();
  await page.locator('.rules-next').click();
  await page.waitForTimeout(1500);
  await expect(page.locator('#demo-title')).toHaveText('Drop a piece');
  await expect(page.locator('#demo-board .piece')).toHaveCount(2);
  await expect(page.locator('#demo-board [data-square="1"] .piece-black')).toHaveCount(1);
});

test('without its worker the bot stops, and trying again asks a new one', async ({ page }) => {
  let blocked = true;
  await page.route('**/src/bot-worker.js*', (route) => (blocked ? route.abort() : route.continue()));
  await page.goto('/');
  await page.locator('header [data-open-rules]').click();
  await expect(page.locator('#demo-instruction')).toHaveText('The bot stopped. Try it again.');
  blocked = false;
  await page.locator('#demo-restart').click();
  await page.locator('#demo-board [data-square="13"]').click();
  await expect(page.locator('#demo-board .piece-black')).toHaveCount(1, { timeout: 15_000 });
});

test('drag pickup hides its source and an illegal drop restores it', async ({ page }) => {
  await page.goto('/');
  await openLesson(page, 4);
  const source = page.locator('#demo-board .square').filter({ has: page.locator('.piece-white') }).first();
  const box = await source.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await source.dispatchEvent('pointerdown', {
    pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 1, clientX: x, clientY: y,
  });
  await page.locator('body').dispatchEvent('pointermove', {
    pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 1, clientX: x + 20, clientY: y + 20,
  });
  await expect(source).toHaveClass(/drag-source/);
  await expect(source.locator('.piece')).toHaveCSS('visibility', 'hidden');
  await expect(page.locator('.drag-ghost')).toHaveCount(1);
  await page.locator('body').dispatchEvent('pointerup', {
    pointerId: 1, pointerType: 'touch', isPrimary: true, buttons: 0, clientX: 2, clientY: 2,
  });
  await expect(source.locator('.piece')).toHaveCSS('visibility', 'visible');
  await expect(page.locator('.drag-ghost')).toHaveCount(0);
});

test('bot game supports White and Black with the same board and reserves', async ({ page }) => {
  await page.goto(`/game.html?game=${GAME_ID}&mode=bot`);
  const board = page.locator('#board[data-schness-board="true"]');
  await expect(board).toBeVisible();
  await expect(page.locator('#human-bank > *')).toHaveCount(3);
  await expect(page.locator('#opponent-bank > *')).toHaveCount(3);
  await expect(board.locator('.square.placement')).toHaveCount(4);
  if (!await page.locator('#swap-side').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#swap-side').click();
  await expect(page.locator('#human-status')).toHaveText('Black');
  await expect(board).toHaveAttribute('data-orientation', 'black');
  await expect(board.locator('.piece-white')).toHaveCount(1, { timeout: 10_000 });
  await expect(board.locator('.square.placement')).toHaveCount(4);
});

test('the bot plays its whole turn, and starts where Black goes first', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('schness-bot-pause', 'false'));
  // `mix-2scxb`: Black places a king first, so the bot opens.
  for (const variant of ['mix-dkcx', 'double-time', 'mix-2scxb']) {
    await page.goto(`/game.html?game=${GAME_ID}&mode=bot&variant=${variant}`);
    await page.locator('#board .square.placement:enabled').first().click();
    // White's first turn is one action. The bot's answer hands the turn back, whether it took one action or two.
    await page.locator('#human-bank .bank-piece:enabled').first().click();
    await page.locator('#board .square.target:enabled').last().click();
    await expect(page.locator('#turn-title')).toHaveText(/^(Your turn|You are in check)$/, { timeout: 10_000 });
  }
});

test('bot training toggles mate search and the estimated advantage independently', async ({ page }) => {
  await page.goto(`/game.html?game=${GAME_ID}&mode=bot`);
  if (!await page.locator('#training-panel').isVisible()) await page.locator('#dock-more').click();
  await expect(page.locator('#training-panel')).toBeVisible();
  // Folded, like the arena's: it is opt-in help, not a permanent block above
  // the board on a screen where rows are the scarce thing.
  await page.locator('#training-panel summary').click();
  await expect(page.locator('#training-bar')).toBeHidden();
  await page.locator('#training-advantage').check();
  // The opening king-placement phase is intentionally not an evaluable position.
  await expect(page.locator('#training-bar')).toBeHidden();
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#training-bar')).toBeVisible({ timeout: 20_000 });
  await page.locator('#training-mate').check();
  await expect(page.locator('#training-warning')).toBeVisible();
  await page.locator('#training-advantage').uncheck();
  await expect(page.locator('#training-bar')).toBeHidden();
});

test('online matches do not expose training assistance', async ({ page }) => {
  await page.goto(`/game.html?game=${GAME_ID}&mode=online`);
  await expect(page.locator('#training-panel')).toBeHidden();
});

test('recorded game analysis is opt-in and tracks replay', async ({ page }) => {
  await page.goto('/library.html');
  await page.locator('.library-game').first().click();
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await page.locator('#replay-advantage').check();
  await expect(page.locator('#replay-bar')).toBeVisible();
  await expect(page.locator('#replay-score')).not.toHaveText('Analyzing…', { timeout: 20_000 });
  await page.locator('#replay-advantage').uncheck();
  await expect(page.locator('#replay-bar')).toBeHidden();
});

test('checked king has a visible labeled warning on the real game board', async ({ page }) => {
  await installColorProbe(page);
  await page.goto(`/game.html?game=${GAME_ID}&mode=bot`);
  const square = page.locator('#board .square[data-square="15"]');
  await page.evaluate(async () => {
    const { renderBoard } = await import('./src/board-ui.js');
    const { createPosition } = await import('./src/rules.js');
    const board = Array(16).fill(null);
    board[0] = { owner: 'black', piece: 'king' };
    board[11] = { owner: 'black', piece: 'rook' };
    board[15] = { owner: 'white', piece: 'king' };
    renderBoard(document.querySelector('#board'), createPosition({
      board, banks: { white: ['rook', 'bishop', 'knight'], black: ['bishop', 'knight'] }, turn: 'white',
    }), { checked: new Set([15]), label: (index, occupant) => occupant
      ? `${occupant.owner} ${occupant.piece} on ${'abcd'[index % 4]}${4 - Math.floor(index / 4)}${index === 15 ? ', in check' : ''}`
      : `Empty square ${'abcd'[index % 4]}${4 - Math.floor(index / 4)}` });
  });
  await expect(square).toHaveClass(/in-check/);
  await expect(square).toHaveAttribute('aria-label', /white king.*in check/);
  expect(await square.evaluate((element) => getComputedStyle(element, '::before').content)).toBe('"CHECK"');
  expect(await square.evaluate((element) => getComputedStyle(element).boxShadow)).not.toBe('none');
  // The checkerboard rule has higher specificity on dark squares. Check both
  // colors: the original test only sampled a light square and missed the bug.
  const darkSquare = page.locator('#board .square[data-square="13"]');
  await darkSquare.evaluate((element) => element.classList.add('in-check'));
  for (const theme of ['light', 'dark']) {
    await page.locator('html').evaluate((element, value) => { element.dataset.theme = value; }, theme);
    for (const checkedSquare of [square, darkSquare]) {
      const colors = await checkedSquare.evaluate((element) => ({
        square: getComputedStyle(element).backgroundColor,
        // Resolved through the element, so the assertion is "the square is
        // painted with --check-square" rather than a hex copied into the test.
        palette: paintedColor(element, '--check-square'),
        image: getComputedStyle(element).backgroundImage,
      }));
      expect(colors.palette).toBeTruthy();
      expect(colors.square).toBe(colors.palette);
      expect(colors.image).toBe('none');
    }
  }
});

/**
 * The rgb() a custom property actually paints, resolved through the element it
 * is read from. Copying the hex into the test made a token change look like a
 * regression; this checks the rule ("the checked square is --check-square")
 * rather than the value.
 */
async function installColorProbe(page) {
  await page.addInitScript(() => {
    globalThis.paintedColor = (element, property) => {
      const probe = document.createElement('span');
      probe.style.color = getComputedStyle(element).getPropertyValue(property).trim();
      document.body.append(probe);
      const painted = getComputedStyle(probe).color;
      probe.remove();
      return painted;
    };
  });
}

test('a real checked position highlights its king in Bot Arena, not just the status', async ({ page }) => {
  await installColorProbe(page);
  await handOverCheck(page);
  await page.goto('/watch.html?position=library');
  await expect(page.locator('#watch-status')).toHaveText('You are in check');
  const king = page.locator('#watch-board .square[data-square="13"]');
  await expect(king).toHaveClass(/in-check/);
  await expect(king).toHaveAttribute('aria-label', /white king/);
  for (const theme of ['light', 'dark']) {
    await page.locator('html').evaluate((element, value) => { element.dataset.theme = value; }, theme);
    const colors = await king.evaluate((element) => ({
      square: getComputedStyle(element).backgroundColor,
      palette: paintedColor(element, '--check-square'),
    }));
    expect(colors.palette).toBeTruthy();
    expect(colors.square).toBe(colors.palette);
  }
});

test('Bot Arena plays, reviews, edits and never scrolls the page for history', async ({ page }) => {
  await page.goto('/watch.html');
  const board = page.locator('#watch-board[data-schness-board="true"]');
  await expect(board).toBeVisible();
  // Who sits where is one decision; a strength control exists for each side
  // that actually has a bot on it.
  await page.locator('#human-side').selectOption('watch');
  await page.locator('#white-level').selectOption('level 2');
  await page.locator('#black-level').selectOption('level 2');
  await expect(page.locator('#watch-moves button')).not.toHaveCount(0, { timeout: 15_000 });
  const scrollBefore = await page.evaluate(() => window.scrollY);
  await page.waitForTimeout(1200);
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollBefore);
  await page.locator('#watch-actions').getByRole('button', { name: 'Pause' }).click();
  await page.locator('[data-step="previous"]:visible').click();
  await expect(page.locator('#watch-status')).toHaveText(/^Turn \d+ of \d+$/);
  await expect(page.locator('#watch-detail')).toHaveText('Looking back.');
  await page.locator('#watch-edit').click();
  await expect(page.locator('#watch-status')).toHaveText('Edit the board');
  await expect(board).toBeVisible();
});

test('game library filters and replays the full shared position with both reserves', async ({ page }) => {
  await page.goto('/library.html');
  await expect(page.locator('.library-game').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#library-variant')).toHaveValue('mix-dkcx');
  await expect(page.locator('#filter-count')).toHaveText(`${uniqueGames.toLocaleString('en')} unique games`);
  await expect(page.locator('#filter-version')).toBeHidden();
  await page.goto('/library.html?variant=canonical');
  await expect(page.locator('#filter-count')).toHaveText('1,099 unique games');
  await page.locator('#filter-version').selectOption('Sharp v2');
  await expect(page.locator('#filter-count')).toContainText('unique');
  await page.locator('.library-game').first().click();
  const board = page.locator('#replay-board[data-schness-board="true"]');
  await expect(board).toBeVisible();
  await expect(page.locator('#replay-white-reserve > *')).toHaveCount(3);
  await expect(page.locator('#replay-black-reserve > *')).toHaveCount(3);
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await expect(page.locator('#replay-status')).toHaveText(/^Turn \d+ of \d+$/);
  await expect(page.locator('#replay-play-here')).toBeEnabled();
  await page.locator('#replay-play-here').click();
  await expect(page).toHaveURL(/watch\.html\?position=library/);
  await expect(page.locator('#watch-board .piece')).toHaveCount(2);
  await expect(page.locator('#game-variant')).toHaveValue('canonical');
});

test('a library game continues in the arena under its own rules', async ({ page }) => {
  await page.goto('/library.html');
  await page.locator('.library-game').first().click();
  for (let step = 0; step < 4; step += 1) await page.locator('#replay-dialog [data-step="next"]:visible').click();
  await expect(page.locator('#replay-status')).toHaveText(/^Turn \d+ of \d+$/);
  const pieces = await page.locator('#replay-board .piece').count();
  await page.locator('#replay-play-here').click();
  await expect(page.locator('#game-variant')).toHaveValue('mix-dkcx');
  await expect(page.locator('#watch-board .piece')).toHaveCount(pieces);
});

test('a finished archived mate says CHECKMATE on the king square, never just CHECK', async ({ page }) => {
  await page.goto('/library.html');
  await expect(page.locator('.library-game').first()).toBeVisible({ timeout: 15_000 });
  await page.locator('#filter-result').selectOption('w');
  await page.locator('.library-game').first().click();
  await page.locator('#replay-moves button').last().click();
  await expect(page.locator('#replay-status')).toHaveText('Final position');
  await expect(page.locator('#replay-detail')).toContainText('White won');
  const king = page.locator('#replay-board .square.in-checkmate');
  await expect(king).toHaveCount(1);
  await expect(king).toHaveAttribute('aria-label', /black king.*in checkmate/);
  expect(await king.evaluate((element) => getComputedStyle(element, '::before').content)).toBe('"CHECKMATE"');
});

test('puzzle mix, hidden depth, solution and next puzzle stay playable on mobile', async ({ page }) => {
  await page.goto('/puzzles.html');
  const board = page.locator('#puzzle-board[data-schness-board="true"]');
  await expect(board).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('#puzzle-name')).toHaveText(/^Puzzle \d+$/, { timeout: 15_000 });
  await expect(page.locator('#puzzle-count')).toHaveText(`${puzzles.length} in this set`);
  await page.getByRole('checkbox', { name: '3 actions', includeHidden: true }).uncheck();
  await expect(page.locator('#puzzle-count')).toHaveText(`${puzzles.length - counts[3]} in this set`);
  // One must stay: with nothing chosen there is no puzzle to show.
  for (const actions of [2, 4, 5, 6]) await page.getByRole('checkbox', { name: `${actions} actions`, includeHidden: true }).uncheck();
  await page.getByRole('checkbox', { name: '1 action', includeHidden: true }).click();
  await expect(page.getByRole('checkbox', { name: '1 action', includeHidden: true })).toBeChecked();
  await expect(page.locator('#puzzle-title')).toHaveText(/ to move\. Mate in 1 action$/);
  await page.getByLabel('Hide the number').check();
  await expect(page.locator('#puzzle-title')).toHaveText(/ to move\. Find the mate$/);
  const press = (name) => page.locator('[data-do]').filter({ hasText: name, visible: true }).click();
  await press('Answer');
  await expect(page.locator('#puzzle-title')).toHaveText('That was the answer');
  await expect(page.locator('#puzzle-detail')).toHaveText('Mate in 1 action.');
  await press('Next puzzle');
  await expect(page.locator('#puzzle-title')).toHaveText(/ to move\. Find the mate$/);
});

test('arena has an explicit White or Black human seat and preserves bot strength', async ({ page }) => {
  await page.goto('/watch.html');
  await page.locator('#black-level').selectOption('level 4');
  await page.locator('#human-side').selectOption('black');
  await expect(page.locator('#black-level')).toHaveValue('human');
  await expect(page.locator('#white-level')).toHaveValue('level 4');
  await expect(page.locator('#watch-board .piece-white')).toHaveCount(1, { timeout: 20_000 });
  await expect(page.locator('#watch-board .square.placement')).toHaveCount(4);
  await page.locator('#watch-board .square.placement').first().click();
  await expect(page.locator('#watch-board .piece-black')).toHaveCount(1);
  await page.locator('#human-side').selectOption('white');
  await expect(page.locator('#white-level')).toHaveValue('human');
  await expect(page.locator('#black-level')).toHaveValue('level 4');
  await expect(page.locator('#watch-board .piece-white')).toHaveCount(0);
  await expect(page.locator('#watch-board .square.placement')).toHaveCount(4);
});

test('move history coordinates toggle labels on the board', async ({ page }) => {
  await page.goto('/watch.html');
  if (!await page.locator('#watch-training').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#watch-training summary').click();
  await expect(page.locator('.coordinate-toggle').first()).not.toBeChecked();
  await expect(page.locator('#watch-board .square-coordinate').first()).toBeHidden();
  await page.locator('.coordinate-toggle').first().check();
  await expect(page.locator('#watch-board .square-coordinate')).toHaveCount(16);
  await expect(page.locator('#watch-board .square-coordinate').first()).toBeVisible();
  await expect(page.locator('#watch-board .square[data-square="12"] .square-coordinate')).toHaveText('a1');
  await page.locator('.coordinate-toggle').first().click();
  await expect(page.locator('#watch-board .square-coordinate').first()).toBeHidden();
});

test('the home page is already a game, and the arena inherits the position', async ({ page }) => {
  await page.goto('/');
  // Phones included: the board is the primary action at every width.
  await expect(page.locator('#lobby-table')).toBeVisible();
  await expect(page.locator('#lobby-board .square.placement')).toHaveCount(4);
  await page.locator('#lobby-board .square.placement').first().click();
  // Black answers with its own king, from the same worker the match page runs.
  await expect(page.locator('#lobby-board .piece')).toHaveCount(2, { timeout: 15_000 });
  await expect(page.locator('#lobby-detail')).toHaveText('Your first turn has one action.');
  // Black's first turn has two actions, and the bot takes both before White is asked again.
  await page.locator('#lobby-white-reserve button').first().click();
  await page.locator('#lobby-board .square.target').first().click();
  await expect(page.locator('#lobby-white-reserve button').first()).toBeEnabled({ timeout: 15_000 });
  await expect(page.locator('#lobby-title')).toHaveText(/^(Your turn|They took a|You are in check)/);
  const shown = await page.locator('#lobby-board .piece').count();
  // "Take this position further" has to be true, not a slogan.
  await page.locator('#bot-arena').click();
  await expect(page).toHaveURL(/watch\.html\?position=library/);
  await expect(page.locator('#watch-board .piece')).toHaveCount(shown);
  await expect(page.locator('#game-variant')).toHaveValue('mix-dkcx');
});

test('the rules never open themselves, even on a first visit', async ({ page }) => {
  await page.context().clearCookies();
  await page.addInitScript(() => localStorage.removeItem('schness-tutorial-seen'));
  await page.goto('/');
  await page.waitForTimeout(1000);
  // It used to open over the lobby the first time, which now means over a
  // board with a game already on it.
  await expect(page.locator('#rules-dialog')).toBeHidden();
  await page.locator('header [data-open-rules]').click();
  await expect(page.locator('#rules-dialog')).toBeVisible();
});

test('the invitation lies on the board, whole at every size, and nothing moves as it waits', async ({ page }) => {
  await page.goto(`/game.html?game=${GAME_ID}&mode=online&variant=mix-dkcx`);
  await expect(page.locator('#card-waiting')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#turn-title')).toHaveText('Send this link');
  await expect(page.getByLabel('Match link')).toHaveValue(/mode=online/);
  // Copy is the only primary: it is the one thing to do.
  await expect(page.locator('main [data-variant="primary"]:visible')).toHaveCount(1);
  // Dark on light, whatever the theme: a themed code is one that does not scan.
  expect(await page.locator('#invite-qr').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe('rgb(255, 255, 255)');
  await expect(page.locator('#waiting-bot')).toBeVisible();
  await expect(page.locator('#moves-title')).toBeHidden();
  await expect(page.locator('#dock')).toBeHidden();
  for (const control of await page.locator('.link-row > *, #waiting-rail button').all()) expect((await control.boundingBox()).height).toBeGreaterThanOrEqual(44);
  // The board under it cannot be reached.
  await expect(page.locator('#board')).toHaveJSProperty('inert', true);
  const wide = page.viewportSize().width > 760;
  for (const [width, height] of wide ? [[1280, 720], [900, 560], [768, 1024]] : [[390, 780], [360, 560], [412, 664], [844, 390]]) {
    await page.setViewportSize({ width, height });
    const seen = [];
    for (const [waited, stalled] of [[0, false], [25_000, false], [95_000, false], [30_000, true]]) {
      seen.push(await page.evaluate(async ([elapsed, dead]) => {
        const { searchMessage } = await import('./src/matchmaking.js');
        document.querySelector('#search-status').textContent = searchMessage(elapsed, dead);
        const box = (selector) => { const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect(); return { left, top, right, bottom }; };
        const card = box('#network-card'), status = box('#search-status'), code = box('#invite-qr svg'), link = box('.link-row');
        return { code, link, card, spill: Math.max(...[status, code, link].flatMap((part) => [card.left - part.left, card.top - part.top, part.right - card.right, part.bottom - card.bottom])), bottom: card.bottom - innerHeight };
      }, [waited, stalled]));
    }
    for (const { spill, bottom, code, link } of seen) {
      expect(spill, `${width}x${height} stays on the board`).toBeLessThanOrEqual(0);
      expect(bottom, `${width}x${height} in the window`).toBeLessThanOrEqual(0);
      expect(code.right - code.left, `${width}x${height} code`).toBeGreaterThanOrEqual(110);
      expect({ code, link }).toEqual({ code: seen[0].code, link: seen[0].link });
    }
  }
});

test('every small dialog has the same frame, header and surface, and lights no button when it opens', async ({ page }) => {
  const frames = [];
  for (const [path, open, id] of [['/', '#play-online', 'online-setup'], ['/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot', '[data-open-sound]:visible', 'sound-dialog'], ['/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot', null, 'shortcuts-dialog']]) {
    await page.goto(path);
    if (open === null) await page.keyboard.press('?');
    if (open?.includes('sound') && !await page.locator(open).count()) await page.locator('#dock-more').click();
    if (open) await page.locator(open).first().click();
    else if (!await page.locator(`#${id}`).isVisible()) { await page.locator('#board').focus(); await page.keyboard.press('?'); }
    await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator(`#${id} h2`)).toBeFocused();
    frames.push(await page.locator(`#${id}`).evaluate((dialog) => {
      const box = dialog.getBoundingClientRect(), head = dialog.querySelector('.dialog-head').getBoundingClientRect(), close = dialog.querySelector('.dialog-close').getBoundingClientRect();
      const style = getComputedStyle(dialog), title = getComputedStyle(dialog.querySelector('h2'));
      return [box.left, box.width, head.height, box.right - close.right, close.width, style.backgroundColor, style.borderRadius, title.fontSize, getComputedStyle(dialog, '::backdrop').backgroundColor].join(' | ');
    }));
  }
  expect(new Set(frames).size, frames.join('\n')).toBe(1);
});

test('an online match never opens with a live microphone or camera', async ({ page }) => {
  await page.addInitScript(() => {
    globalThis.__mediaRequests = [];
    const ask = async (constraints) => {
      globalThis.__mediaRequests.push(constraints);
      throw new DOMException('denied in test', 'NotAllowedError');
    };
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: ask }, configurable: true });
  });
  for (const mode of ['online', 'bot']) {
    await page.goto(`/game.html?game=${GAME_ID}&mode=${mode}`);
    await page.waitForTimeout(1500);
    // Nothing on either path may ask on load. Permission is asked once, when
    // the button is pressed, and never before.
    expect(await page.evaluate(() => globalThis.__mediaRequests.length), mode).toBe(0);
  }
  await expect(page.locator('#voice-toggle')).toHaveText('Microphone');
  await expect(page.locator('#video-toggle')).toHaveText('Camera');
  await expect(page.locator('#on-air')).toBeHidden();
});

test('the arena never waits for a bot that was not asked', async ({ page }) => {
  await page.goto('/watch.html?variant=mix-2scxb');
  await expect(page.locator('#watch-board .piece-black')).toHaveCount(1, { timeout: 10_000 });
  await expect(page.locator('#watch-status')).toHaveText('Place your king');
  // The longest game, brought here from a position where Black is to move.
  await page.goto('/library.html');
  await page.locator('.library-pick').nth(2).click();
  await page.locator('#replay-dialog [data-step="last"]:visible').click();
  await page.locator('#replay-dialog [data-step="previous"]:visible').click();
  await page.locator('#replay-play-here').click();
  await expect(page.locator('#human-side')).toHaveValue('black');
  await expect(page.locator('#watch-board')).toHaveAttribute('data-orientation', 'black');
  await expect(page.locator('#watch-board .square:enabled').first()).toBeVisible();
  await expect(page.locator('#watch-status')).not.toHaveText(/thinking/);
});

test('the arena asks one seat question, and shows a strength only where a bot sits', async ({ page }) => {
  await page.goto('/watch.html');
  // It used to ask three times: a "Play as" select plus a White seat select
  // plus a Black seat select, all answering the same question.
  await expect(page.locator('#human-side')).toHaveValue('white');
  await expect(page.locator('#white-strength')).toBeHidden();
  await expect(page.locator('#black-strength')).toBeVisible();
  await page.locator('#human-side').selectOption('watch');
  await expect(page.locator('#white-strength')).toBeVisible();
  await expect(page.locator('#black-strength')).toBeVisible();
  await page.locator('#human-side').selectOption('black');
  await expect(page.locator('#white-strength')).toBeVisible();
  await expect(page.locator('#black-strength')).toBeHidden();
});

test('the arena splits replay from setup and keeps a transcript you can read', async ({ page }) => {
  await page.goto('/watch.html');
  const steps = ['[data-step="first"]:visible', '[data-step="previous"]:visible', '[data-step="next"]:visible', '[data-step="last"]:visible'], live = page.locator('#watch-actions').getByRole('button', { name: 'Live' });
  for (const control of steps) await expect(page.locator(control)).toBeDisabled();
  await page.locator('#human-side').selectOption('watch');
  await expect(page.locator('#watch-moves .move-cell').first()).toBeVisible({ timeout: 20_000 });
  await expect(live).toHaveCount(0);
  await page.locator('[data-step="first"]:visible').click();
  await expect(live).toBeVisible();
  await live.click();
  await expect(live).toHaveCount(0);
});

test('library cards lead with a colour and a position, and can be sorted', async ({ page }) => {
  await page.goto('/library.html');
  const cards = page.locator('.library-game');
  await expect(cards.first()).toBeVisible({ timeout: 20_000 });
  // 1,099 cards that all said the same thing in the same weight were text,
  // not information.
  await expect(cards.first().locator('.library-mini .square')).toHaveCount(16);
  const swatch = await cards.first().evaluate((card) =>
    getComputedStyle(card).getPropertyValue('--result-swatch').trim());
  expect(swatch).not.toBe('');
  // The mini board is the same object as every other board here.
  const frame = await cards.first().locator('.library-mini').evaluate((board) => ({
    radius: getComputedStyle(board).borderTopLeftRadius,
    colour: getComputedStyle(board).borderTopColor,
  }));
  const full = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--radius-card').trim());
  expect(frame.radius).toBe(full);

  // Filters existed; sort did not, so the archive could only be read in the
  // order it happened to be recorded.
  const plies = async () => Number((await cards.first().locator('small').textContent()).match(/^(\d+)/)[1]);
  await page.locator('#sort-games').selectOption('short');
  const shortest = await plies();
  await page.locator('#sort-games').selectOption('long');
  const longest = await plies();
  expect(longest).toBeGreaterThan(shortest);

  // Matchups wrap rather than truncating mid-word.
  const clipped = await cards.first().locator('.library-matchup').evaluate((element) =>
    element.scrollWidth > element.clientWidth + 1);
  expect(clipped, 'the matchup is clipped').toBe(false);
});

test('check and checkmate are in Japanese on the Japanese site', async ({ page }) => {
  await installColorProbe(page);
  await page.addInitScript(() => localStorage.setItem('schness-language', 'ja'));
  await handOverCheck(page);
  await page.goto('/watch.html?position=library');
  const king = page.locator('#watch-board .square[data-square="13"]');
  await expect(king).toHaveClass(/in-check/);
  // The word was `content: "CHECK"` in the stylesheet, where i18n cannot reach
  // it, so this board said CHECK to a Japanese player.
  await expect(king).toHaveAttribute('data-state', 'check');
  expect(await king.evaluate((element) => getComputedStyle(element, '::before').content)).toBe('"王手"');

  await page.goto('/library.html');
  await expect(page.locator('.library-game').first()).toBeVisible({ timeout: 20_000 });
  await page.locator('#filter-result').selectOption('w');
  await page.locator('.library-game').first().click();
  await page.locator('#replay-moves button').last().click();
  const mated = page.locator('#replay-board .square.in-checkmate');
  await expect(mated).toHaveCount(1);
  expect(await mated.evaluate((element) => getComputedStyle(element, '::before').content)).toBe('"詰み"');
});

test('every dialog is centred, or a deliberate sheet — measured, not eyeballed', async ({ page }, testInfo) => {
  // #online-setup used to open at x:0, y:0 on a phone: the rule that centres
  // every dialog was scoped to `@media (min-width: 761px)`, and the four other
  // dialogs escaped only because each had been given its own full-screen rule.
  // The gap was invisible in a desktop browser, which is how it shipped.
  const dialogs = [
    // The invite dialog is centred at every width. It was a bottom sheet at
    // <=760px for one release; small and flush to the bottom edge, it read as
    // displaced rather than deliberate.
    ['/index.html', '#online-setup', 'centred'],
    [`/game.html?game=${GAME_ID}&mode=bot`, '#sound-dialog', 'centred'],
    [`/game.html?game=${GAME_ID}&mode=bot`, '#shortcuts-dialog', 'centred'],
    ['/index.html', '#rules-dialog', 'full'],
    ['/library.html', '#replay-dialog', 'full'],
  ];
  const widths = testInfo.project.name === 'mobile' ? [[390, 844]] : [[768, 1024], [1440, 900]];
  for (const [width, height] of widths) {
    await page.setViewportSize({ width, height });
    for (const [url, selector, shape] of dialogs) {
      await page.goto(url);
      await page.locator(selector).evaluate((dialog) => { if (!dialog.open) dialog.showModal(); });
      const box = await page.locator(selector).evaluate((dialog) => {
        const rect = dialog.getBoundingClientRect();
        return {
          left: Math.round(rect.left), top: Math.round(rect.top),
          right: Math.round(window.innerWidth - rect.right),
          bottom: Math.round(window.innerHeight - rect.bottom),
        };
      });
      if (width > 760 || shape === 'centred') {
        expect(Math.abs(box.left - box.right), `${selector} centred across`).toBeLessThanOrEqual(2);
        expect(Math.abs(box.top - box.bottom), `${selector} centred down`).toBeLessThanOrEqual(2);
        expect(box.top, `${selector} is not flush to an edge`).toBeGreaterThan(0);
      } else {
        expect(box, `${selector} fills the screen`).toMatchObject({ left: 0, right: 0, top: 0, bottom: 0 });
      }
    }
  }
});

test('every step of the rules fits the window', async ({ page }) => {
  for (const [width, height] of page.viewportSize().width <= 760 ? [[390, 844], [360, 640], [844, 390]] : [[1280, 720]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await page.locator('header [data-open-rules]').click();
    for (let step = 1; step <= 8; step += 1) {
      await expect(page.locator('#rules-dialog .steps')).toHaveAttribute('aria-label', `Step ${step} of 8`);
      const spare = await page.locator('#rules-dialog').evaluate((dialog) => dialog.clientHeight - dialog.scrollHeight);
      expect(spare, `step ${step} at ${width}x${height}`).toBeGreaterThanOrEqual(0);
      if (step < 8) await page.locator('.rules-next').click();
    }
  }
});

test('the library says so when its games cannot load', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/data/*.json', (route) => route.abort());
  await page.goto('/library.html');
  await expect(page.locator('#library-summary')).toHaveText('Games could not load. Reload the page to try again.');
  await context.close();
});

test('a refresh keeps the position that was brought to the arena', async ({ page }) => {
  await page.goto('/library.html');
  await page.locator('.library-pick').first().click();
  await page.locator('#replay-dialog [data-step="last"]:visible').first().click();
  await page.locator('#replay-dialog [data-step="previous"]:visible').first().click();
  await page.locator('#replay-play-here').click();
  await expect(page).toHaveURL(/position=library/);
  await page.locator('#watch-board .piece').first().waitFor();
  const kings = () => page.locator('#watch-board .piece[class*="king"]').count();
  expect(await kings()).toBe(2);
  await page.reload();
  await expect(page.locator('#watch-board .piece[class*="king"]')).toHaveCount(2);
});
