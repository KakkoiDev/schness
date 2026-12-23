import { test, expect } from '@playwright/test';

/**
 * Whole online matches between two tabs of one browser, over BroadcastChannel.
 * Relays are blocked so the only route is the one this file controls.
 */
async function pair(browser, baseURL, { clock = null } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => { window.WebSocket = class { constructor() { throw new Error('no relays'); } }; });
  if (clock) await context.addInitScript((mode) => localStorage.setItem('schness-clock', mode), clock);
  const url = new URL(`/game.html?game=${crypto.randomUUID()}&mode=online`, baseURL).href;
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) await page.goto(url);
  for (const page of pages) await expect(page.locator('#board')).toBeVisible({ timeout: 20_000 });
  const first = await pages[0].locator('#human-name').textContent();
  const [white, black] = first === 'White' ? pages : [pages[1], pages[0]];
  return { context, white, black, url };
}

/** Clicks through the DOM: only the front tab gets the frames a real click waits for. */
const click = (page, selector) => page.evaluate((target) => document.querySelector(target).click(), selector);
const placeKings = async ({ white, black }) => {
  await click(white, '#board .square.placement');
  await expect(black.locator('#board .square.placement')).toHaveCount(4, { timeout: 10_000 });
  await click(black, '#board .square.placement');
  await expect(white.locator('#board .piece-black')).toHaveCount(1, { timeout: 10_000 });
};
const deploy = async (page) => {
  await click(page, '#human-bank .bank-piece');
  await click(page, '#board .square.target');
};

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'The protocol does not depend on the viewport');
  test.setTimeout(60_000);
});

test('both colours play by clicking and see the same board', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await match.context.close();
});

test('a resignation stays a resignation: no flag, no draw', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2' });
  await placeKings(match);
  await match.black.evaluate(() => document.querySelector('[data-quick-action="draw"]').click());
  await expect(match.white.locator('.chat-event button', { hasText: 'Accept' })).toHaveCount(1);
  await click(match.white, '#resign');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  await expect(match.white.locator('.chat-event button')).toHaveCount(0);
  const before = await match.white.locator('#human-clock').textContent();
  // The clock used to run on and turn this into a loss on time.
  for (const page of [match.white, match.black]) {
    await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 400_000; });
  }
  await match.white.waitForTimeout(800);
  await expect(match.white.locator('#result-headline')).toHaveText('You resigned');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  expect(await match.white.locator('#human-clock').textContent()).toBe(before);
  await match.context.close();
});

test('leaving after the match does not offer the loser a win', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await click(match.white, '#resign');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  await match.black.close();
  await match.white.waitForTimeout(500);
  await expect(match.white.locator('#card-reconnect')).toBeHidden();
  await expect(match.white.locator('#result-headline')).toHaveText('You resigned');
  await match.context.close();
});

test('a take-back offer expires once the board moves on', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await click(match.white, '#undo');
  await expect(match.black.locator('.chat-event button', { hasText: 'Allow' })).toHaveCount(1);
  await deploy(match.black);
  await expect(match.black.locator('.chat-event button')).toHaveCount(0);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await expect(match.white.locator('#undo')).toBeEnabled();
  await match.context.close();
});

for (const side of ['white', 'black']) {
  test(`${side} reloading mid-game returns to the same match`, async ({ browser, baseURL }) => {
    const match = await pair(browser, baseURL, { clock: '10+0' });
    await placeKings(match);
    await deploy(match.white);
    await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
    const stayed = side === 'white' ? match.black : match.white;
    await match[side].reload();
    await expect(stayed.locator('#card-reconnect')).toBeVisible();
    await expect(match[side].locator('#board')).toBeVisible({ timeout: 20_000 });
    await expect(match[side].locator('#human-name')).toHaveText(side === 'white' ? 'White' : 'Black');
    await expect(match[side].locator('#board .piece-white')).toHaveCount(2);
    await expect(stayed.locator('#card-reconnect')).toBeHidden();
    await expect(match[side].locator('#human-clock')).toHaveText(/^(10:00|9:\d\d)$/);
    await deploy(match.black);
    await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
    await deploy(match.white);
    await expect(match.black.locator('#board .piece-white')).toHaveCount(3);
    await match.context.close();
  });
}

test('an opponent who never returns can be claimed against', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.black.close();
  await expect(match.white.locator('#card-reconnect')).toBeVisible();
  await expect(match.white.locator('#claim-win')).toBeDisabled();
  await match.white.evaluate(() => { const real = Date.now; Date.now = () => real() + 61_000; });
  await expect(match.white.locator('#claim-win')).toBeEnabled({ timeout: 5000 });
  await click(match.white, '#claim-win');
  await expect(match.white.locator('#result-headline')).toHaveText('You win');
  await expect(match.white.locator('#result-eyebrow')).toHaveText('Opponent left');
  await match.context.close();
});
