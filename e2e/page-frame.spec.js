import { expect, test } from '@playwright/test';

/* Every page has the same frame: one header, one width, one scale of text. */
const PAGES = ['/', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot', '/watch.html', '/variants.html', '/puzzles.html', '/library.html'];
const SIZES = [12, 14, 16, 20, 28, 40];

test('the logo stays in one place on every page', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'Sets its own window size');
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const path of PAGES) {
    await page.goto(path);
    const left = await page.locator('main .brand').first().evaluate((logo) => logo.getBoundingClientRect().left);
    expect(left, path).toBe(144);
  }
});

for (const path of ['/variants.html', '/library.html']) {
  test(`${path} uses the text sizes of the scale and no spaced capitals`, async ({ page }) => {
    await page.goto(path);
    if (path === '/library.html') await expect(page.locator('#game-list .library-game').first()).toBeVisible({ timeout: 15_000 });
    await page.locator('main details').evaluateAll((folds) => folds.forEach((fold) => { fold.open = true; }));
    const odd = await page.locator('main').evaluate((main, sizes) => [...main.querySelectorAll('*')].flatMap((element) => {
      const words = [...element.childNodes].some((node) => node.nodeType === 3 && node.data.trim());
      if (!words || !element.checkVisibility() || element.closest('.brand')) return [];
      const { fontSize, textTransform, letterSpacing } = getComputedStyle(element);
      const fine = sizes.includes(parseFloat(fontSize)) && textTransform === 'none' && (letterSpacing === 'normal' || parseFloat(letterSpacing) <= 0);
      return fine ? [] : [`${element.tagName}.${element.className} ${fontSize} ${textTransform} ${letterSpacing}`];
    }), SIZES);
    expect([...new Set(odd)]).toEqual([]);
    await expect(page.locator('main h1')).toHaveCSS('font-size', '40px');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('a game can be opened from the first screen of the library', async ({ page }) => {
  await page.goto('/library.html');
  await expect(page.locator('.library-pick').first()).toBeInViewport({ ratio: 1, timeout: 15_000 });
});

test('the library shows two menus and folds the others', async ({ page }) => {
  await page.goto('/library.html');
  const menus = page.locator('.library-filters select');
  await expect(menus.filter({ visible: true })).toHaveCount(2);
  await page.locator('#more-filters > summary').click();
  await expect(page.locator('#filter-white')).toBeVisible();
  await expect(page.locator('#library-variant')).toBeHidden();
});

test('a variant card says who is favoured in words and folds the rest', async ({ page }) => {
  await page.goto('/variants.html');
  const cards = page.locator('#new-games .variant-card');
  await expect(cards.locator('.variant-verdict')).toHaveText(['Favours White', 'Even sides', 'Favours White', 'Mostly draws', 'Mostly draws', 'Mostly draws']);
  await expect(cards.first().locator('.variant-results')).toBeHidden();
  await cards.first().locator('summary').click();
  await expect(cards.first().locator('.variant-results')).toContainText(/White wins \d+%/);
  await expect(page.locator('#results-note')).toBeHidden();
});
