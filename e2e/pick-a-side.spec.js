import { test, expect } from '@playwright/test';

const kings = (page) => page.locator('#watch-board .square:has(.piece)').evaluateAll((cells) => cells.map((cell) => Number(cell.dataset.square)).sort((a, b) => a - b));

test('the bot places both kings, you pick a side, and taking White’s trades the files', async ({ page }) => {
  await page.goto('/watch.html?variant=double-fair');
  await page.locator('#human-side').selectOption('black');
  await expect(page.locator('#watch-status')).toHaveText('Pick a side', { timeout: 15000 });
  const [black, white] = await kings(page);
  await page.locator(`#watch-board [data-square="${white}"]`).click();
  await expect(page.locator('#watch-detail')).toHaveText('Your first turn has one action.');
  expect(await kings(page)).toEqual([white - 12, black + 12].sort((a, b) => a - b));
});

test('you place both kings, and the bot picks', async ({ page }) => {
  await page.goto('/watch.html?variant=double-fair');
  await expect(page.locator('#watch-status')).toHaveText('Place your king');
  await page.locator('#watch-board [data-square="13"]').click();
  await expect(page.locator('#watch-status')).toHaveText('Place your opponent’s king');
  await page.locator('#watch-board [data-square="0"]').click();
  await expect(page.locator('#watch-status')).toHaveText('Your turn', { timeout: 15000 });
});

test('the lab lists every tried rule, playable or not', async ({ page }) => {
  await page.goto('/variants.html');
  const fair = page.locator('.variant-family', { hasText: 'A faster Double time' });
  await fair.locator('summary').first().click();
  await expect(fair.locator('.variant-card')).toHaveCount(12);
  await page.locator('#archive summary').first().click();
  await expect(page.locator('#archive .archive-row').first()).toContainText('Reserve of 3 · captures wait 2 turns');
  await expect(page.locator('#archive .archive-row')).toHaveCount(79);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
