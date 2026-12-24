import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('schness-language')) localStorage.setItem('schness-language', 'en');
  });
});

test('home keeps the turn line, the board and both reserves in the window', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#lobby-white-reserve .bank-piece')).toHaveCount(3);
  const seen = await page.evaluate(() => ({ top: document.querySelector('#lobby-turn').getBoundingClientRect().top,
    bottom: document.querySelector('#lobby-white-reserve').getBoundingClientRect().bottom, height: innerHeight,
    sideways: document.documentElement.scrollWidth - innerWidth }));
  expect(seen.top).toBeGreaterThanOrEqual(0);
  expect(seen.bottom).toBeLessThanOrEqual(seen.height);
  expect(seen.sideways).toBeLessThanOrEqual(0);
});

test('home starts over after the bot fails, without losing the game', async ({ page }) => {
  let broken = true;
  await page.route('**/src/bot-worker.js', (route) => broken ? route.abort() : route.continue());
  await page.goto('/');
  await expect(page.locator('#lobby-title')).toHaveText('The bot stopped');
  broken = false;
  await page.locator('#lobby-restart').click();
  await expect(page.locator('#lobby-restart')).toBeHidden();
  await page.locator('#lobby-board .square.placement').first().click();
  await expect(page.locator('#lobby-board .piece')).toHaveCount(2, { timeout: 15_000 });
});

test('the library leads with three Double time games and opens them', async ({ page }) => {
  await page.goto('/library.html');
  const picks = page.locator('.library-pick');
  await expect(picks).toHaveCount(3, { timeout: 15_000 });
  await expect(page.locator('#picks')).toContainText('Down four pieces, then mate.');
  await picks.first().click();
  await expect(page.locator('#replay-title')).toHaveText('Game #32');
  await page.locator('#replay-close').click();
  await page.locator('#library-variant').selectOption('canonical');
  await expect(page.locator('#picks')).toBeHidden();
});

test('one switch turns every sound on and off, and each can be heard first', async ({ page }) => {
  await page.addInitScript(() => {
    window.played = 0;
    const start = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) { window.played += 1; return start.apply(this, args); };
  });
  await page.goto('/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot');
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('schness-sound') ?? '{}'));
  if (!await page.locator('[data-open-sound]:visible').count()) await page.locator('#dock-more').click();
  await page.locator('[data-open-sound]:visible').first().click();
  const all = page.locator('#sound-all');
  if (page.viewportSize().width <= 760) {
    const { left, right, width } = await page.locator('#sound-dialog').evaluate((dialog) => ({ ...dialog.getBoundingClientRect().toJSON(), width: innerWidth }));
    expect([left, right]).toEqual([0, width]);
  }
  await expect(all).not.toBeChecked();
  // Hearing a cue does not turn it on.
  await page.getByRole('button', { name: 'Listen: Capture' }).click();
  expect(await page.evaluate(() => window.played)).toBe(1);
  await expect(all).not.toBeChecked();
  await all.check();
  expect(await stored()).toMatchObject({ move: true, capture: true, deploy: true, check: true, haptics: false });
  await page.locator('#cue-move').uncheck();
  await expect(all).toBeChecked();
  await all.uncheck();
  expect(await stored()).toMatchObject({ move: false, capture: false, deploy: false, check: false });
  await expect(page.locator('#cue-check')).not.toBeChecked();
});

// The browser's bars shorten a phone's window and the board narrows. The controls under it must not narrow too.
test('no button, list or name is squeezed on a short phone', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop', 'This test sets its own window sizes');
  const squeezed = () => page.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d');
    return [...document.querySelectorAll('.dock .btn, .rail .btn, .dock select, .rail select, .library-filters select, .who strong, .who small')].filter((element) => {
      if (element.getBoundingClientRect().width < 2 || !element.checkVisibility()) return false;
      const style = getComputedStyle(element);
      if (element.tagName !== 'SELECT') return element.scrollWidth > element.clientWidth + 1;
      pen.font = style.font;
      return pen.measureText(element.selectedOptions[0].text).width > element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 1;
    }).map((element) => `${element.id || element.className} "${element.textContent.trim().slice(0, 20)}"`);
  });
  for (const path of ['/', '/watch.html', '/puzzles.html', '/library.html']) {
    await page.goto(path);
    if (path === '/watch.html') await expect(page.locator('#game-variant option')).not.toHaveCount(1);
    for (const [width, height] of [[412, 664], [390, 600], [360, 560], [768, 600]]) {
      await page.setViewportSize({ width, height });
      expect(await squeezed(), `${path} ${width}x${height}`).toEqual([]);
      if (path !== '/watch.html') continue;
      await page.locator('.dock [data-edit="open"]').click();
      await expect(page.locator('.dock .edit-row')).toBeVisible();
      expect(await squeezed(), `editing ${width}x${height}`).toEqual([]);
      await page.reload();
      await expect(page.locator('#game-variant option')).not.toHaveCount(1);
    }
  }
});
