import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('schness-language')) localStorage.setItem('schness-language', 'en');
  });
});

const inDoubleTime = async (page) => {
  await expect(page).toHaveURL(/watch\.html/);
  await expect(page.locator('#game-variant')).toHaveValue('double-time');
  await page.locator('#watch-board .square.placement').first().click();
  // White's first turn is the only one-action turn, and no other game says so.
  await expect(page.locator('#watch-eyebrow')).toHaveText('Last action this turn', { timeout: 20_000 });
};

test('Double time is one click from home and plays by its own rules', async ({ page }) => {
  await page.goto('/');
  await page.locator('#bot-arena').click();
  await inDoubleTime(page);
});

test('Double time is reachable from the nav, through the variants page', async ({ page }) => {
  await page.goto('/puzzles.html');
  await page.locator('.site-nav').getByRole('link', { name: 'Variants' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pick a game');
  const card = page.getByRole('link', { name: 'Double time: play the bot' });
  await expect(card).toBeInViewport();
  await card.click();
  await inDoubleTime(page);
});

test('the variants page links to every ruleset the arena can play', async ({ page }) => {
  await page.goto('/variants.html');
  await expect(page.locator('main a[href*="watch.html?variant=double-time"]')).toBeVisible();
  const { offered, playable } = await page.evaluate(async () => {
    const { VARIANT_IDS } = await import('/src/variants.js');
    return { playable: ['random', ...VARIANT_IDS].sort(),
      offered: [...document.querySelectorAll('main a[href*="watch.html?variant="]')]
        .map((link) => new URL(link.href).searchParams.get('variant')).sort() };
  });
  expect(offered).toEqual(playable);
  const family = page.locator('details.variant-family').first();
  await family.locator('summary').click();
  await expect(family.getByRole('link').first()).toBeVisible();
});

test('the arena menu is grouped, games first with Classic among them, and links to the full list', async ({ page }) => {
  await page.goto('/watch.html');
  const groups = page.locator('#game-variant optgroup');
  await expect(groups).toHaveCount(4);
  await expect(groups.first().locator('option').first()).toHaveText('Double time');
  await expect(groups.first().locator('option')).toHaveText(['Double time', 'Turncoat', 'Four in line', 'Over the edge', 'Classic']);
  await page.locator('#all-variants').click();
  await expect(page).toHaveURL(/variants\.html$/);
});

test('the arena board and both reserves fit the window', async ({ page }) => {
  for (const path of ['/watch.html', '/watch.html?variant=double-time']) {
    await page.goto(path);
    await expect(page.locator('#white-reserve .bank-piece')).toHaveCount(3);
    const seen = await page.evaluate(() => {
      const box = (selector) => document.querySelector(selector).getBoundingClientRect();
      return { bottom: box('#white-reserve').bottom, top: box('#watch-status').top, width: box('#watch-board').width, height: innerHeight };
    });
    expect(seen.top, path).toBeGreaterThanOrEqual(0);
    expect(seen.bottom, path).toBeLessThanOrEqual(seen.height);
    expect(seen.width, path).toBeGreaterThanOrEqual(300);
    await expect(page.locator('#white-seat-label')).toBeInViewport({ ratio: 1 });
  }
});

test('a turn message that wraps does not move the arena board', async ({ page }) => {
  await page.goto('/watch.html');
  await expect(page.locator('#white-reserve .bank-piece')).toHaveCount(3);
  const [short, long] = await page.evaluate(() => {
    const status = document.querySelector('#watch-status');
    return ['White to move', 'White: choose a reserve piece and place it without check'].map((text) => {
      status.textContent = text;
      const range = document.createRange();
      range.selectNodeContents(status);
      return { lines: new Set([...range.getClientRects()].map((rect) => rect.top)).size, top: document.querySelector('#watch-board').getBoundingClientRect().top };
    });
  });
  expect([short.lines, long.lines]).toEqual([1, 2]);
  expect(long.top).toBe(short.top);
});

test('home shows the game, a friend and the variants beside the board on a wide window', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#facts .mini')).toHaveCount(3);
  await page.locator('.links [data-open-rules]').click();
  await expect(page.locator('#rules-dialog')).toBeVisible();
  expect(errors).toEqual([]);
  await page.keyboard.press('Escape');
  if (page.viewportSize().width <= 760) return;
  for (const door of ['#lobby-turn', '#lobby-white-reserve', '#play-online', '#choose-variant', '.links [data-open-rules]', '#solve-puzzles']) {
    await expect(page.locator(door)).toBeInViewport({ ratio: 1 });
  }
});

test('home speaks of one game; Classic is a card among the variants', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#home')).not.toContainText('Classic');
  await page.locator('#choose-variant').click();
  await expect(page.getByRole('link', { name: 'Classic: play the bot' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'More rules to try' })).toBeVisible();
});

test('each game on the variants page shows a turn before and after', async ({ page }) => {
  await page.goto('/variants.html');
  const cards = page.locator('#new-games .variant-card');
  await expect(cards).toHaveCount(5);
  for (const card of await cards.all()) await expect(card.locator('.mini')).toHaveCount(2);
  const sizes = await page.locator('#new-games .mini .board').evaluateAll((boards) => boards.map((board) => {
    const { width, height } = board.getBoundingClientRect();
    return Math.abs(width - height) <= 1 && width >= 100;
  }));
  expect(sizes.every(Boolean)).toBe(true);
});

test('a friend can be invited to any variant, with its rules and results on show', async ({ page }) => {
  await page.goto('/variants.html');
  await expect(page.locator('.result-bar').first().locator('i').first()).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.getByRole('link', { name: 'Turncoat: invite a friend' }).click();
  const setup = page.locator('#online-setup');
  await expect(setup).toBeVisible();
  await expect(setup.locator('#online-variant')).toHaveValue('turncoat');
  await expect(setup.locator('#online-variant-rules')).toContainText('every enemy piece it attacks joins your side');
  await expect(setup.locator('.variant-results')).toContainText(/White wins \d+%/);
  await setup.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/game\.html\?game=[0-9a-f-]+&mode=online&variant=turncoat$/);
  await expect(page.locator('#card-waiting [data-variant-name]')).toHaveText('Turncoat');
  await expect(page.locator('#card-waiting [data-variant-text]')).toContainText('Nobody captures');
});

test('the arena exports the game', async ({ page }) => {
  await page.goto('/watch.html?variant=double-time');
  await expect(page.locator('#watch-download')).toBeDisabled();
  await page.locator('#watch-board .square.placement').first().click();
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#watch-download').click()]);
  expect(download.suggestedFilename()).toMatch(/^schness-double-time-\d{4}-\d\d-\d\d\.txt$/);
  const { readFile } = await import('node:fs/promises');
  expect(await readFile(await download.path(), 'utf8')).toMatch(/^Schness · Double time\nIn progress\n\n1\. @Ka1/);
});
