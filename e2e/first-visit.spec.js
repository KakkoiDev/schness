import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

/** What a visitor sees of the header and the opening table, without the marks that say it can be played. */
const seen = (page) => page.evaluate(() => {
  const look = (selector) => [...document.querySelectorAll(selector)].map((element) => {
    const { left, top, width, height } = element.getBoundingClientRect(), style = getComputedStyle(element);
    return [element.getAttribute('aria-label'), [left, top, width, height].map(Math.round), style.backgroundColor, style.color, style.borderTopColor, style.fontSize].join(' | ');
  });
  return ['.brand', '.site-nav a', '#lobby-table .who strong', '#lobby-board', '#lobby-board > .board-row > .square', '#lobby-table .bank-piece', '#lobby-table .bank-piece > .piece'].map(look);
});

test('the board and pieces arrive with the page, exactly as the style sheets and scripts draw them', async ({ browser, baseURL }) => {
  test.skip(test.info().project.name !== 'desktop', 'This test sets its own window sizes');
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ baseURL, colorScheme, serviceWorkers: 'block' });
    const alone = await context.newPage(), whole = await context.newPage();
    await alone.route('**/*', (route) => (route.request().isNavigationRequest() ? route.continue() : route.abort()));
    await alone.goto('/');
    await whole.goto('/');
    await expect(whole.locator('#lobby-board .placement')).toHaveCount(4);
    await expect.poll(() => whole.locator('#lobby-table .piece').evaluateAll((images) => images.length === 6 && images.every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
    await expect(alone.locator('#lobby-title')).toHaveText('Loading the game');
    await expect(alone.locator('#play-title')).toBeHidden();
    await expect(whole.locator('#play-title')).toBeVisible();
    for (const [width, height] of [[412, 664], [360, 560], [768, 1024], [844, 390], [1024, 600], [1440, 900]]) {
      for (const page of [alone, whole]) await page.setViewportSize({ width, height });
      const first = await seen(alone);
      expect(first[4]).toHaveLength(16);
      expect(first[6]).toHaveLength(6);
      // The buttons' own transitions may still run.
      await expect.poll(async () => JSON.stringify(await seen(whole)), { message: `${colorScheme} ${width}x${height}` }).toBe(JSON.stringify(first));
    }
    await context.close();
  }
});

const ROOMS = [
  ['home', '/', '#lobby-board', '#lobby-level', '#lobby-title'],
  ['a match', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot&variant=double-time', '#board', '#opponent-status', '#turn-title'],
  ['the arena', '/watch.html', '#watch-board', '#black-sub', '#watch-status'],
];
for (const [name, path, board, level, title] of ROOMS) {
  test(`${name} says the bot is loading until its engine is there`, async ({ page }) => {
    let release;
    const held = new Promise((resolve) => { release = resolve; });
    await page.route('**/assets/deep.wasm', async (route) => { await held; await route.continue(); });
    await page.goto(path);
    await expect(page.locator(level)).toHaveText('Loading…');
    await page.locator(`${board} .square.placement`).first().click();
    await expect(page.locator(title)).toHaveText('The bot is loading');
    release();
    await expect(page.locator(level)).toHaveText('Level 3');
    await expect(page.locator(`${board} .piece-black`)).toHaveCount(1, { timeout: 15_000 });
  });
}
