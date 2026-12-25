import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const pieces = (page, side) => page.locator(`#watch-board .piece-${side}`);

async function playDeep(page, variant) {
  await page.addInitScript(() => localStorage.setItem('schness-rules-seen', 'true'));
  await page.goto(`/watch.html?variant=${variant}`);
  await page.locator('#human-side').selectOption('white');
  await page.locator('#black-level').selectOption('deep');
}

for (const variant of ['canonical', 'double-time', 'mix-dkcx']) {
  test(`Deep answers with its own engine: ${variant}`, async ({ page }) => {
    // With the other searches broken, only the deep engine can produce a reply.
    await page.route('**/src/wasm-bot.js', (route) => route.fulfill({ contentType: 'text/javascript', body: 'export const loadWasmBot = async () => { throw new Error(); };' }));
    await page.route('**/src/bot.js', async (route) => {
      const response = await route.fetch();
      const body = (await response.text()).replace('export function analyzeAction(position, options={}) {',
        "export function analyzeAction() { throw new Error('JavaScript search used'); }\nfunction unused(position, options={}) {");
      expect(body).toContain('JavaScript search used');
      await route.fulfill({ response, body });
    });
    await playDeep(page, variant);
    await page.locator('#watch-board .square.placement').first().click();
    await expect(pieces(page, 'black')).not.toHaveCount(0);
    await expect(page.locator('#watch-status')).not.toHaveText('The bot stopped');
  });
}

test('Deep answers as Sharp when its engine cannot load', async ({ page }) => {
  const asked = page.waitForRequest('**/assets/deep.wasm');
  await page.route('**/assets/deep.wasm', (route) => route.abort());
  await playDeep(page, 'canonical');
  await page.locator('#watch-board .square.placement').first().click();
  await asked;
  await expect(pieces(page, 'black')).toHaveCount(1);
});

test('every arena variant offers Deep', async ({ page }) => {
  await playDeep(page, 'canonical');
  const variants = await page.locator('#game-variant option').evaluateAll((all) => all.map((option) => option.value));
  expect(variants.length).toBeGreaterThan(30);
  for (const variant of variants.filter((id) => id !== 'random')) {
    await page.locator('#game-variant').selectOption(variant);
    await expect(page.locator('#black-level'), variant).toHaveValue('deep');
  }
});

test('every bot starts at level 3, and the last level chosen is remembered on every page', async ({ page }) => {
  const match = '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot';
  await page.goto(match);
  await expect(page.locator('#bot-level')).toHaveValue('level 3');
  await page.goto('/watch.html');
  await expect(page.locator('#black-level')).toHaveValue('level 3');
  await page.goto(match);
  // On a phone the level sits in the sheet behind More.
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1);
  if (!await page.locator('#bot-level').isVisible()) await page.locator('#dock-more').click();
  await page.locator('#bot-level').selectOption('level 2');
  await page.reload();
  await expect(page.locator('#bot-level')).toHaveValue('level 2');
  await page.goto('/watch.html');
  await expect(page.locator('#black-level')).toHaveValue('level 2');
  await page.locator('#black-level').selectOption('level 4');
  await page.goto(match);
  await expect(page.locator('#bot-level')).toHaveValue('level 4');
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1);
});

test('an online match offers no bot level', async ({ page }) => {
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=online');
  await expect(page.locator('#bot-level')).toBeHidden();
});
