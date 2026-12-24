import { expect, test } from '@playwright/test';

const BOARDS = [
  { name: 'match', path: '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot&variant=double-time', board: '#board' },
  { name: 'arena', path: '/watch.html', board: '#watch-board' },
  { name: 'home', path: '/', board: '#lobby-board' },
];

/** How long the bot's first two actions each take to appear after the board last changed. */
async function gaps(page, { path, board }) {
  await page.goto(path);
  await page.evaluate((selector) => {
    const root = document.querySelector(selector), seen = window.seen = [];
    let count = 0;
    new MutationObserver(() => {
      const now = root.querySelectorAll('.piece').length;
      if (now > count) seen.push(performance.now());
      count = now;
    }).observe(root, { childList: true, subtree: true });
  }, board);
  await page.locator(`${board} .square.placement`).first().click();
  await expect.poll(() => page.evaluate(() => window.seen.length), { timeout: 20_000 }).toBeGreaterThan(1);
  return page.evaluate(() => window.seen.slice(1).map((time, index) => time - window.seen[index]));
}

for (const place of BOARDS) {
  test(`${place.name}: the bot waits a moment before it acts, unless the pause is off`, async ({ page }) => {
    for (const gap of await gaps(page, place)) expect(gap).toBeGreaterThan(700);
    await page.evaluate(() => localStorage.setItem('schness-bot-pause', 'false'));
    expect((await gaps(page, place))[0]).toBeLessThan(700);
  });
}

test('the pause can be turned off beside the bot level, and stays off', async ({ page }) => {
  await page.goto(BOARDS[0].path);
  if (!await page.locator('#bot-pause').isVisible()) await page.locator('#dock-more').click();
  await expect(page.locator('#bot-pause')).toBeChecked();
  await page.locator('#bot-pause').uncheck();
  await page.goto('/watch.html');
  await expect(page.locator('#bot-pause')).not.toBeChecked();
  await page.locator('#bot-pause').check();
  await page.reload();
  await expect(page.locator('#bot-pause')).toBeChecked();
});
