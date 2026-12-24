import { test, expect } from '@playwright/test';

/*
 * One table on the match page: turn line, their strip, board, your strip. The
 * board and both reserves are inside the window at every size, for a bot game
 * and an online one, and nothing on the page ever covers or moves the board.
 */
const GAME = '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot&variant=double-time';
const SIZES = [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [412, 839], [390, 844], [844, 390], [360, 640]];
const MINIMUM = { 1440: 580, 1280: 440, 1024: 480, 768: 580, 412: 370, 390: 350, 844: 320, 360: 320 };

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'This file sets its own window sizes');
  test.setTimeout(90_000);
});

const box = (page, selector) => page.locator(selector).evaluate((element) => {
  const { left, top, right, bottom, width } = element.getBoundingClientRect();
  return { left, top, right, bottom, width };
});

const MATCH = ['#board', '#human-bank', '#opponent-bank', '#turn-card'];
async function expectFit(page, width, height, name, parts = MATCH, minimum = MINIMUM) {
  await page.setViewportSize({ width, height });
  for (const selector of parts) {
    const rect = await box(page, selector);
    const where = `${name} ${width}x${height} ${selector} ${JSON.stringify(rect)}`;
    expect(rect.top, where).toBeGreaterThanOrEqual(0);
    expect(rect.left, where).toBeGreaterThanOrEqual(0);
    expect(rect.bottom, where).toBeLessThanOrEqual(height);
    expect(rect.right, where).toBeLessThanOrEqual(width);
  }
  expect((await box(page, parts[0])).width, `${name} ${width}x${height} board`).toBeGreaterThanOrEqual(minimum[width]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${name} ${width} sideways`).toBeLessThanOrEqual(0);
}

async function pair(browser, baseURL, { clock = '3+2' } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript((mode) => {
    window.WebSocket = class { constructor() { throw new Error('no relays'); } };
    localStorage.setItem('schness-clock', mode);
  }, clock);
  const url = new URL(`/game.html?game=${crypto.randomUUID()}&mode=online&variant=double-time`, baseURL).href;
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) await page.goto(url);
  for (const page of pages) await expect(page.locator('#board')).toBeVisible({ timeout: 20_000 });
  const [white, black] = await pages[0].locator('#human-status').textContent() === 'White' ? pages : [pages[1], pages[0]];
  return { context, white, black };
}
const click = (page, selector) => page.evaluate((target) => document.querySelector(target).click(), selector);
async function placeKings({ white, black }) {
  await click(white, '#board .square.placement');
  await expect(black.locator('#board .square.placement')).toHaveCount(4, { timeout: 10_000 });
  await click(black, '#board .square.placement');
  await expect(white.locator('#board .piece-black')).toHaveCount(1, { timeout: 10_000 });
}

test('a bot game fits the window at every size', async ({ page }) => {
  await page.goto(GAME);
  await expect(page.locator('#board .square.placement')).toHaveCount(4);
  for (const [width, height] of SIZES) await expectFit(page, width, height, 'bot');
});

test('an online game with clocks fits the window at every size', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.white.bringToFront();
  for (const [width, height] of SIZES) await expectFit(match.white, width, height, 'online');
  await match.context.close();
});

test('an offer is asked in the turn line on a phone, and moves nothing', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.black.setViewportSize({ width: 390, height: 844 });
  await match.black.bringToFront();
  const before = await box(match.black, '#board');
  await click(match.white, '#offer-draw');
  await expect(match.white.locator('#turn-detail')).toHaveText('Draw offered. Waiting for an answer.');
  await expect(match.black.locator('#turn-title')).toHaveText('Opponent offers a draw');
  await expect(match.black.locator('#turn-actions button')).toHaveText(['Decline', 'Accept']);
  for (const button of await match.black.locator('#turn-actions button').all()) await expect(button).toBeInViewport({ ratio: 1 });
  expect(await box(match.black, '#board')).toEqual(before);
  await match.black.locator('#turn-actions button', { hasText: 'Decline' }).click();
  await expect(match.white.locator('#turn-detail')).toHaveText('They declined the draw.');
  await expect(match.black.locator('#turn-actions button')).toHaveCount(0);
  await click(match.white, '#offer-draw');
  await match.black.locator('#turn-actions button', { hasText: 'Accept' }).click();
  for (const page of [match.white, match.black]) await expect(page.locator('#turn-title')).toHaveText('Draw agreed');
  expect(await box(match.black, '#board')).toEqual(before);
  await match.context.close();
});

test('a message arrives in the dock on a phone, and opens the talk', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await match.black.setViewportSize({ width: 390, height: 844 });
  await match.black.bringToFront();
  await click(match.white, '[data-quick-message="Good luck"]');
  await expect(match.black.locator('#dock-talk')).toHaveText('Good luck');
  await match.black.locator('#dock-talk').click();
  await expect(match.black.locator('.chat-peer .chat-bubble')).toBeInViewport();
  await expect(match.black.locator('#chat-message')).toBeInViewport();
  await expect(match.black.locator('#moves-body')).toBeHidden();
  await match.black.locator('#sheet-close').click();
  await expect(match.black.locator('#match-chat')).toBeHidden();
  await match.context.close();
});

test('resigning is asked first, and the ending leaves the last position in sight', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(GAME);
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#undo')).toBeEnabled({ timeout: 15_000 });
  const before = await box(page, '#board');
  await page.locator('#dock-more').click();
  await page.locator('#resign').click();
  await expect(page.locator('#turn-title')).toHaveText('Resign this game?');
  await page.locator('#turn-actions button', { hasText: 'Keep playing' }).click();
  await expect(page.locator('#turn-title')).not.toHaveText(/Resign/);
  await page.locator('#dock-more').click();
  await page.locator('#resign').click();
  await page.locator('#turn-actions button', { hasText: 'Resign' }).click();
  await expect(page.locator('#turn-title')).toHaveText('You resigned');
  await expect(page.locator('#turn-actions button')).toHaveText(['Play again']);
  expect(await box(page, '#board')).toEqual(before);
  const covered = await page.locator('#board .square').evaluateAll((squares) => squares.filter((square) => {
    const { left, top, width, height } = square.getBoundingClientRect();
    return !square.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  }).length);
  expect(covered, 'squares under something else').toBe(0);
});

test('the marks beside a name count down the two actions', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await expect(match.white.locator('#human-pips .pip')).toHaveCount(1);
  await click(match.white, '#human-bank .bank-piece');
  await click(match.white, '#board .square.target');
  await expect(match.black.locator('#human-pips .pip[data-pip="left"]')).toHaveCount(2);
  await expect(match.black.locator('#human-pips')).toHaveAttribute('aria-label', '2 actions');
  await expect(match.white.locator('#human-pips .pip')).toHaveCount(0);
  await expect(match.white.locator('#opponent-pips .pip[data-pip="left"]')).toHaveCount(2);
  await match.context.close();
});

test('a bot that fails says the game is safe, and carries on when asked', async ({ page }) => {
  await page.addInitScript(() => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      postMessage(message) {
        if (window.repaired) return super.postMessage(message);
        setTimeout(() => this.dispatchEvent(new Event('error')), 50);
      }
    };
  });
  await page.goto(GAME);
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#turn-title')).toHaveText('The bot stopped');
  await page.evaluate(() => { window.repaired = true; });
  await page.locator('#turn-actions button', { hasText: 'Try again' }).click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1, { timeout: 15_000 });
});

test('a puzzle fits the window with its buttons at every size, and answering moves nothing', async ({ page }) => {
  await page.goto('/puzzles.html');
  await expect(page.locator('#puzzle-name')).toHaveText(/^Puzzle \d+$/, { timeout: 15_000 });
  // A phone keeps the links to the other pages, so the smallest one has a smaller board than a match.
  const parts = ['#puzzle-board', '#puzzle-turn', '#puzzle-opp-bank', '#puzzle-you-bank'];
  for (const [width, height] of SIZES) {
    await expectFit(page, width, height, 'puzzle', parts, { ...MINIMUM, 360: 280 });
    const hint = await page.locator('[data-do="hint"]').filter({ visible: true }).boundingBox();
    expect(hint.y + hint.height, `buttons ${width}x${height}`).toBeLessThanOrEqual(height);
  }
  // Another system's font is wider: the links may scroll, the page may not.
  await page.locator('.site-nav').evaluate((nav) => { nav.style.letterSpacing = '1px'; });
  await expectFit(page, 360, 640, 'puzzle in a wide font', parts, { 360: 280 });
  await page.setViewportSize({ width: 390, height: 844 });
  const before = await box(page, '#puzzle-board');
  await page.locator('[data-do="answer"]').filter({ visible: true }).click();
  await expect(page.locator('#puzzle-title')).toHaveText('That was the answer');
  expect(await box(page, '#puzzle-board')).toEqual(before);
  await expect(page.locator('[data-do="next"]').filter({ visible: true })).toBeFocused();
});
