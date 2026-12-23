import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
const pieces = (page, side) => page.locator(`#watch-board .piece-${side}`);

async function playDeep(page, variant) {
  await page.addInitScript(() => localStorage.setItem('schness-rules-seen', 'true'));
  await page.goto(`/watch.html?variant=${variant}`);
  await page.locator('#human-side').selectOption('white');
  await page.locator('#black-level').selectOption('deep');
}

for (const variant of ['canonical', 'double-time']) {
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
    await expect(page.locator('#watch-status')).not.toContainText('error');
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

test('Deep is not offered for rules its engine does not know', async ({ page }) => {
  await playDeep(page, 'canonical');
  await page.locator('#game-variant').selectOption('cooldown');
  await expect(page.locator('#black-level option[value="deep"]')).toHaveAttribute('disabled', '');
  await expect(page.locator('#black-level')).toHaveValue('sharp');
});
