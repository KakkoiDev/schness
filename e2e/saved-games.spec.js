import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const cards = (page) => page.locator('#yours-list .library-game');

/** Places the king, then drops a piece, on any page with a board against a bot. */
async function openGame(page, board, reserve) {
  await page.locator(`${board} .square.placement, ${board} .square.target`).first().click();
  await expect(page.locator(`${reserve} button`).first()).toBeEnabled({ timeout: 20_000 });
  await page.locator(`${reserve} button`).first().click();
  await page.locator(`${board} .square.target`).first().click();
}

for (const [name, path, board, reserve] of [
  ['the home board', '/', '#lobby-board', '#lobby-white-reserve'],
  ['the arena', '/watch.html', '#watch-board', '#white-reserve'],
  ['a bot match', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot&variant=mix-dkcx', '#board', '#human-bank'],
]) {
  test(`a game on ${name} is in the library without pressing anything`, async ({ page }) => {
    await page.goto(path);
    await openGame(page, board, reserve);
    await page.goto('/library.html');
    await expect(cards(page)).toHaveCount(1);
    await expect(cards(page)).toContainText('Unfinished');
    await expect(cards(page)).toContainText('You vs Level 3');
  });
}

test('an unfinished game goes on in the arena as the same game', async ({ page }) => {
  await page.goto('/watch.html');
  await openGame(page, '#watch-board', '#white-reserve');
  await page.goto('/library.html');
  await cards(page).first().click();
  await expect(page.locator('#replay-status')).toHaveText('Where you stopped');
  const pieces = await page.locator('#replay-board .piece').count();
  await page.locator('#replay-play-here').click();
  await expect(page).toHaveURL(/watch\.html/);
  await expect.poll(() => page.locator('#watch-board .piece').count()).toBeGreaterThanOrEqual(pieces);
  await expect(page.locator('#white-reserve button:enabled').first()).toBeVisible({ timeout: 20_000 });
  await page.locator('#white-reserve button:enabled').first().click();
  await page.locator('#watch-board .square.target').first().click();
  await page.goto('/library.html');
  await expect(cards(page)).toHaveCount(1);
});

test('games download, delete and upload again', async ({ page }) => {
  await page.goto('/watch.html');
  await openGame(page, '#watch-board', '#white-reserve');
  await page.goto('/library.html');
  const names = await cards(page).first().innerText();
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#yours-download').click()]);
  const text = await readFile(await file.path(), 'utf8');
  expect(text).toContain('White: You');

  await cards(page).first().click();
  await page.locator('#replay-delete').click();
  await expect(page.locator('#replay-delete')).toHaveText('Delete for good?');
  await page.locator('#replay-delete').click();
  await expect(cards(page)).toHaveCount(0);

  const upload = (buffer) => page.locator('#yours-file').setInputFiles({ name: 'games.txt', mimeType: 'text/plain', buffer: Buffer.from(buffer) });
  await upload(text);
  await expect(page.locator('#yours-note')).toHaveText('1 game added.');
  expect(await cards(page).first().innerText()).toBe(names);
  await upload(text);
  await expect(page.locator('#yours-note')).toHaveText('1 already here.');
  await upload('1. @Kb1 @Kb4');
  await expect(page.locator('#yours-note')).toHaveText('No game found. Upload a file made with Download.');
  await expect(cards(page)).toHaveCount(1);
});

test('two bots playing each other are not your game', async ({ page }) => {
  await page.goto('/watch.html');
  await page.locator('#human-side').selectOption('watch');
  await expect(page.locator('#watch-moves .move-cell').nth(5)).toBeAttached({ timeout: 40_000 });
  await page.goto('/library.html');
  await expect(page.locator('#picks .library-pick')).toHaveCount(3);
  await expect(cards(page)).toHaveCount(0);
});
