import { test, expect } from '@playwright/test';

/*
 * A captured piece is seen flying to the reserve that takes it in: solid the
 * whole way, long enough to follow, and landing in its own slot. Every flight
 * is measured, because one that ran and could not be seen has passed here.
 */
test.use({ contextOptions: { reducedMotion: 'no-preference' } });

const watchFlights = (page) => page.addInitScript(() => {
  window.flights = [];
  const animate = Element.prototype.animate;
  Element.prototype.animate = function record(...args) {
    const flight = { frames: [], piece: this.querySelector('.piece')?.getAttribute('src') };
    const sample = () => {
      if (!this.isConnected) { flight.ended = true; return; }
      const { left, top, width, height } = this.getBoundingClientRect();
      flight.frames.push({ x: left + width / 2, y: top + height / 2, width, opacity: Number(getComputedStyle(this).opacity),
        slotHidden: [...document.querySelectorAll('[data-landing]')].length });
      requestAnimationFrame(sample);
    };
    const animation = animate.apply(this, args);
    flight.length = animation.effect.getComputedTiming().endTime;
    if (this.classList.contains('piece-ghost')) { window.flights.push(flight); sample(); }
    return animation;
  };
});

async function expectFlight(page, piece, slot) {
  await expect.poll(() => page.evaluate((name) => window.flights.find((flight) => flight.piece.includes(name) && flight.length > 500)?.ended, piece)).toBe(true);
  const flight = await page.evaluate((name) => window.flights.find((each) => each.piece.includes(name) && each.length > 500), piece);
  expect(Math.min(...flight.frames.map(({ opacity }) => opacity)), 'solid all the way').toBe(1);
  expect(flight.frames[1].slotHidden, 'the slot waits for it').toBe(1);
  const { x, y, width, height } = await page.locator(slot).boundingBox();
  const last = flight.frames.at(-1);
  expect(Math.abs(last.x - x - width / 2)).toBeLessThan(width / 2);
  expect(Math.abs(last.y - y - height / 2)).toBeLessThan(height / 2);
  await expect(page.locator('[data-landing]')).toHaveCount(0);
  await expect(page.locator(`${slot} .piece`)).toBeVisible();
}

// Black took the white rook on d2 and it is White's turn, with the king beside it.
const TAKEN = ['place-king:14', 'place-king:1', 'drop:rook:11', 'drop:rook:3', 'move:3:11'];

test('the arena flies a captured piece to whoever keeps it', async ({ page }) => {
  await watchFlights(page);
  await page.addInitScript((actions) => sessionStorage.setItem('schness-arena-position', JSON.stringify({ variant: 'double-time', actions })), TAKEN);
  await page.goto('/watch.html?position=library');
  await page.locator('#watch-board [data-square="14"]').click();
  await page.locator('#watch-board [data-square="11"]').click();
  await expectFlight(page, 'bR', '#white-reserve [data-piece="rook"]');
});

test('an online match flies it on both screens', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ serviceWorkers: 'block', reducedMotion: 'no-preference' });
  await context.addInitScript(() => { window.WebSocket = class { constructor() { throw new Error('no relays'); } }; });
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) await watchFlights(page);
  const url = new URL(`/game.html?game=${crypto.randomUUID()}&mode=online&variant=double-time`, baseURL).href;
  for (const page of pages) await page.goto(url);
  for (const page of pages) await expect(page.locator('#opponent-status')).toHaveText('Connected', { timeout: 20_000 });
  const [white, black] = await pages[0].locator('#human-status').textContent() === 'White' ? pages : [pages[1], pages[0]];
  const press = async (page, ...targets) => {
    await expect(page.locator('#board .square').first()).toBeEnabled({ timeout: 10_000 });
    for (const target of targets) await page.evaluate((selector) => document.querySelector(selector).click(), target);
  };
  const at = (square) => `#board [data-square="${square}"]`;
  await press(white, at(14));
  await press(black, at(1));
  await press(white, '#human-bank [data-piece="rook"]', at(11));
  await press(black, '#human-bank [data-piece="rook"]', at(3));
  await black.bringToFront();
  await press(black, at(3), at(11));
  await expectFlight(black, 'wR', '#human-bank [data-piece="rook"]');
  await white.bringToFront();
  await expectFlight(white, 'wR', '#opponent-bank [data-piece="rook"]');
  await context.close();
});

test('nothing flies when reduced motion is asked for', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await watchFlights(page);
  await page.addInitScript((actions) => sessionStorage.setItem('schness-arena-position', JSON.stringify({ variant: 'double-time', actions })), TAKEN);
  await page.goto('/watch.html?position=library');
  await page.locator('#watch-board [data-square="14"]').click();
  await page.locator('#watch-board [data-square="11"]').click();
  await expect(page.locator('#white-reserve [data-piece="rook"]')).toBeVisible();
  expect(await page.evaluate(() => window.flights.length)).toBe(0);
});

// White's rook on c3 or d3 takes a rook to its left, with a free square or the edge behind it.
const SHOVES = [
  { name: 'to its next square', actions: ['place-king:12', 'place-king:0', 'drop:rook:7', 'drop:rook:6', 'drop:bishop:1'], from: 7, to: 6, landing: 5, says: 'You shoved the rook to b3' },
  { name: 'over the edge', actions: ['place-king:13', 'place-king:3', 'drop:rook:6', 'drop:rook:4', 'drop:bishop:1'], from: 6, to: 4, landing: null, says: 'You shoved the rook off the board' },
];
for (const { name, actions, from, to, landing, says } of SHOVES) {
  test(`a shoved piece is seen going ${name}`, async ({ page }) => {
    await watchFlights(page);
    await page.addInitScript((saved) => sessionStorage.setItem('schness-arena-position', JSON.stringify(saved)), { variant: 'mix-2sc', actions });
    await page.goto('/watch.html?position=library');
    const at = (square) => page.locator(`#watch-board [data-square="${square}"]`);
    await at(from).click();
    await at(to).click();
    await expect(page.locator('#watch-status')).toHaveText(says);
    const pushed = () => page.evaluate(() => window.flights.find((flight) => flight.piece.includes('bR')));
    await expect.poll(async () => (await pushed())?.ended).toBe(true);
    const { frames } = await pushed(), last = frames.at(-1), target = await at(to).boundingBox();
    expect(frames[1].opacity).toBe(1);
    // One square to the left of where it was taken, on the board or past its edge.
    expect(Math.abs(target.x - target.width / 2 - last.x)).toBeLessThan(target.width / 4);
    expect(Math.abs(target.y + target.height / 2 - last.y)).toBeLessThan(4);
    if (landing === null) expect(last.opacity).toBeLessThan(0.3);
    else await expect(at(landing).locator('.piece')).toBeVisible();
  });
}
