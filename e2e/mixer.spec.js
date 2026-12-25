import { test, expect } from '@playwright/test';

const rule = (page, name) => page.locator(`#mix input[name="${name}"]`);

test('rules switch on and off, and the game they make can be played', async ({ page }) => {
  await page.goto('/variants.html');
  await expect(rule(page, 'two')).toBeChecked();
  await expect(page.locator('#mix-name')).toHaveText('Standard');
  await expect(rule(page, 'crossing')).toBeChecked();
  await rule(page, 'different').uncheck();
  await rule(page, 'mates').check();
  await expect(rule(page, 'checks')).toBeChecked();
  await expect(page.locator('#mix-name')).toHaveText('Two actions · Keep captures · Drops may mate · King crossing');
  await expect(page.locator('#mix-rules')).toContainText('So does a king that reaches the far row.');
  await page.reload();
  await expect(rule(page, 'crossing')).toBeChecked();

  await page.locator('#mix-bot').click();
  await expect(page).toHaveURL(/watch\.html\?variant=mix-2kmx/);
  await expect(page.locator('#game-variant')).toHaveValue('mix-2kmx');
  await expect(page.locator('#variant-description')).toContainText('King crossing');
});

test('two rules that cannot go together swap places, and the page says why', async ({ page }) => {
  await page.goto('/variants.html');
  await rule(page, 'line').check();
  await rule(page, 'army').check();
  await expect(rule(page, 'line')).not.toBeChecked();
  await expect(page.locator('#mix-note')).toHaveText('A placed army is already four in a line.');
  await rule(page, 'blackDraws').check();
  await expect(rule(page, 'two')).not.toBeChecked();
  await rule(page, 'blackKing').check();
  await expect(rule(page, 'blackDraws')).not.toBeChecked();
});

test('a measured mix says who it favours, and from how many games', async ({ page }) => {
  await page.goto('/variants.html?variant=mix-x');
  await expect(page.locator('#mix-verdict')).toHaveText(/White|Black|Even|draws/);
  await expect(page.locator('#mix-results')).toContainText(/\d+ games at level \d\. About \d+ actions a game\./);
});

test('a fair mix loads with one tap, and an invitation keeps it', async ({ page }) => {
  await page.goto('/variants.html');
  const chip = page.locator('#fair-mixes button').first();
  await expect(page.locator('#fair-title')).toBeVisible();
  const id = await chip.getAttribute('value');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#mix-friend').click();
  await expect(page.locator('#online-variant')).toHaveValue(id);
  await expect(page.locator('#online-variant-rules')).not.toBeEmpty();
});

test('the bot answers in a mix', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('schness-rules-seen', 'true'));
  await page.goto('/watch.html?variant=mix-dkcx');
  await page.locator('#human-side').selectOption('white');
  await page.locator('#watch-board .square.placement').first().click();
  await expect(page.locator('#watch-board .piece-black')).not.toHaveCount(0);
  await expect(page.locator('#watch-status')).not.toHaveText('The bot stopped');
});

test('shoving is shown in pictures while it is on', async ({ page }) => {
  await page.goto('/variants.html?variant=mix-2scxb');
  await expect(page.locator('#mix-pictures figure')).toHaveCount(4);
  await expect(page.locator('#mix-pictures')).toBeVisible();
  await page.locator('label', { hasText: 'Joins your reserve' }).first().click();
  await expect(page.locator('#mix-pictures')).toBeHidden();
});
