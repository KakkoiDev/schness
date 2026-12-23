import { test, expect } from '@playwright/test';

test.use({ serviceWorkers: 'block' });
// Deep has its own engine; these are about the fixed-depth levels.
test.beforeEach(({ page }) => page.addInitScript(() => localStorage.setItem('schness-difficulty', 'steady')));
const URL_PATH = '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot';

test('the match page answers with the WebAssembly bot under its own CSP', async ({ page }) => {
  // With the JavaScript search broken, only WebAssembly can produce a reply.
  await page.route('**/src/bot.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      'export function analyzeAction(position, options={}) {',
      "export function analyzeAction() { throw new Error('JavaScript search used'); }\nfunction unused(position, options={}) {");
    expect(body).toContain('JavaScript search used');
    await route.fulfill({ response, body });
  });
  const loaded = page.waitForResponse('**/assets/bot.wasm');
  await page.goto(URL_PATH);
  await (await loaded).finished();
  await page.waitForTimeout(500);
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1);
});

test('the bot still plays when WebAssembly fails mid-search', async ({ page }) => {
  await page.route('**/src/wasm-bot.js', (route) => route.fulfill({ contentType: 'text/javascript',
    body: "export const loadWasmBot = async () => ({ choose() { throw new WebAssembly.RuntimeError('unreachable'); } });" }));
  await page.goto(URL_PATH);
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1);
});

test('the bot still plays when WebAssembly cannot load', async ({ page }) => {
  await page.route('**/assets/bot.wasm', (route) => route.abort());
  await page.goto(URL_PATH);
  await page.locator('#board .square.placement').first().click();
  await expect(page.locator('#board .piece-black')).toHaveCount(1);
});
