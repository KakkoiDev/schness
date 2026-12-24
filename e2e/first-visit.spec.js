import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

/** What a visitor sees of the opening table, without the marks that say it can be played. */
const table = (page) => page.evaluate(() => {
  const seen = (element) => ({ name: element.getAttribute('aria-label'), text: element.textContent, piece: element.querySelector('img')?.getAttribute('src') ?? null });
  const box = document.querySelector('#lobby-board').getBoundingClientRect();
  return {
    squares: [...document.querySelectorAll('#lobby-board > .board-row > .square')].map((square) => ({ ...seen(square), at: square.dataset.square, colour: getComputedStyle(square).backgroundColor })),
    black: [...document.querySelectorAll('#lobby-black-reserve > .bank-piece')].map(seen),
    white: [...document.querySelectorAll('#lobby-white-reserve > .bank-piece')].map(seen),
    box: [box.left, box.top, box.width, box.height],
  };
});

test('the board and pieces are there before any script, exactly as the scripts draw them', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lobby-board .placement')).toHaveCount(4);
  const drawn = await table(page);
  await page.route('**/src/**', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#lobby-title')).toHaveText('Loading the game');
  expect(await page.locator('#lobby-white-reserve img').evaluateAll((images) => images.every((image) => image.complete && image.naturalWidth > 0))).toBe(true);
  const written = await table(page);
  expect(written.squares).toHaveLength(16);
  expect(written).toEqual(drawn);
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
