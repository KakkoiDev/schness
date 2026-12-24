import { test, expect } from '@playwright/test';

const GAME_ID = '00000000-0000-4000-8000-000000000001';
// A cached worker would answer in place of the one a test blocks.
test.use({ serviceWorkers: 'block' });
const place = (page) => page.locator('#board .square.placement').first().click();

/** A worker that never answers on its own; the test releases each reply. */
async function holdBot(page) {
  await page.addInitScript(() => {
    const Real = window.Worker;
    window.heldReplies = [];
    window.Worker = class extends Real {
      constructor(url, options) { super(url, options); this.isBot = String(url).includes('bot-worker'); }
      addEventListener(type, handler, options) {
        if (this.isBot && type === 'message') {
          return super.addEventListener(type, (event) => (event.data.ready ? handler(event) : window.heldReplies.push(() => handler(event))), options);
        }
        return super.addEventListener(type, handler, options);
      }
    };
  });
}

test('Black can place a king and move by clicking the highlighted squares', async ({ page }) => {
  await page.goto(`/game.html?game=${GAME_ID}&mode=bot`);
  if (!await page.locator('#swap-side').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#swap-side').click();
  await expect(page.locator('#board .square.placement')).toHaveCount(4, { timeout: 10_000 });
  const square = await page.locator('#board .square.placement').first().getAttribute('data-square');
  await place(page);
  await expect(page.locator(`#board [data-square="${square}"] .piece-black`)).toHaveCount(1);
  await expect(page.locator('#turn-title')).toHaveText(/Your turn|You are in check/, { timeout: 10_000 });
  await page.locator('#human-bank .bank-piece').first().click();
  await page.locator('#board .square.target').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(2);
});

test('the bot does not move after you resign', async ({ page }) => {
  await holdBot(page);
  await page.goto(`/game.html?game=${GAME_ID}&mode=bot`);
  await place(page);
  await expect.poll(() => page.evaluate(() => window.heldReplies.length)).toBe(1);
  if (!await page.locator('#resign').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#resign').click();
  await page.locator('#turn-actions').getByRole('button', { name: 'Resign' }).click();
  await expect(page.locator('#turn-title')).toHaveText('You resigned');
  await page.evaluate(() => window.heldReplies.forEach((release) => release()));
  await expect(page.locator('#board .piece-black')).toHaveCount(0);
  await expect(page.locator('#undo')).toBeHidden();
});

test('opening an invite offline says so and connects when the network returns', async ({ page, context }) => {
  await page.addInitScript(() => {
    window.pretendOffline = true;
    Object.defineProperty(navigator, 'onLine', { get: () => !window.pretendOffline });
  });
  await page.goto(`/game.html?game=${GAME_ID}&mode=online`);
  await expect(page.locator('#card-waiting')).toBeVisible();
  await expect(page.locator('#search-status')).toHaveText('You are offline. Matching starts when you are back.');
  await page.evaluate(() => { window.pretendOffline = false; window.dispatchEvent(new Event('online')); });
  await expect(page.locator('#search-status')).toHaveText(/listening/i);
});

test('a failed bot worker is reported on the home board and in the arena', async ({ page }) => {
  await page.route('**/src/bot-worker.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#lobby-title')).toHaveText('The bot stopped');
  await page.goto('/watch.html');
  await page.locator('#watch-board .square.placement').first().click();
  await expect(page.locator('#watch-status')).toHaveText('The bot stopped', { timeout: 10_000 });
});
