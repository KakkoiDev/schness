import { expect, test } from '@playwright/test';
import { openLesson } from './rules-dialog.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('schness-tutorial-seen', '1');
    localStorage.setItem('schness-language', 'en');
  });
});

const GAME = '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot&variant=double-time';
const BOARDS = [
  { name: 'home', path: '/', board: '#lobby-board', reserve: '#lobby-white-reserve' },
  { name: 'arena', path: '/watch.html', board: '#watch-board', reserve: '#white-reserve' },
  { name: 'match', path: GAME, board: '#board', reserve: '#human-bank' },
  // Its first step places the king; its fourth lets any piece go anywhere it may.
  { name: 'rules', path: '/', board: '#demo-board', reserve: '#demo-white-reserve', open: (page) => openLesson(page, 1), placed: (page) => openLesson(page, 4) },
];

// One step in the page: a render between two calls replaces the reserve buttons.
const centre = (locator) => locator.evaluate((element) => {
  element.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  const box = element.getBoundingClientRect();
  return [box.x + box.width / 2, box.y + box.height / 2];
});
const ghost = (page) => page.locator('.drag-ghost');

for (const { name, path, board, reserve, open, placed } of BOARDS) {
  test(`${name}: the king, a chosen piece and a dragged piece all sit under the mouse`, async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Needs a mouse');
    await page.goto(path);
    await open?.(page);
    const placement = page.locator(`${board} .square.placement`).first();
    await expect(placement).toBeEnabled();

    // The king to place shows over the board, and only there.
    const [x, y] = await centre(placement);
    await page.mouse.move(x, y);
    await expect(ghost(page)).toHaveAttribute('src', /wK\.svg/);
    const box = await ghost(page).boundingBox();
    expect(Math.abs(box.x + box.width / 2 - x)).toBeLessThan(2);
    expect(Math.abs(box.y + box.height / 2 - y)).toBeLessThan(2);
    await page.mouse.move(2, 2);
    await expect(ghost(page)).toHaveCount(0);
    await placement.click();
    await placed?.(page);
    const pieces = page.locator(`${reserve} button`);
    await expect(pieces.first()).toBeEnabled({ timeout: 15_000 });
    await expect(ghost(page)).toHaveCount(0);

    // A clicked piece follows the mouse until it is let go.
    const chosen = await pieces.first().getAttribute('data-piece');
    const letter = { rook: 'R', bishop: 'B', knight: 'N' }[chosen];
    await pieces.first().click();
    await expect(ghost(page)).toHaveAttribute('src', new RegExp(`w${letter}\\.svg`));
    await page.mouse.move(...await centre(page.locator(`${board} .square.target`).first()));
    await expect(ghost(page)).toHaveCount(1);
    await pieces.first().click();
    await expect(ghost(page)).toHaveCount(0);

    // Dragging the same piece onto the board plays it.
    await page.mouse.move(...await centre(pieces.first()));
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 5 });
    await expect(ghost(page)).toHaveCount(1);
    const target = page.locator(`${board} .square.target`).first();
    const square = await target.getAttribute('data-square');
    await page.mouse.move(...await centre(target), { steps: 5 });
    // Watched, not read afterwards: the bot may take the piece at once.
    await page.evaluate(({ cell, piece }) => {
      window.landed = false;
      new MutationObserver(() => { window.landed ||= Boolean(document.querySelector(`${cell} ${piece}`)); })
        .observe(document.querySelector(cell), { childList: true });
    }, { cell: `${board} [data-square="${square}"]`, piece: `.piece-white.piece-${chosen}` });
    await page.mouse.up();
    await expect.poll(() => page.evaluate(() => window.landed)).toBe(true);
  });
}

test('the king can be dragged to its square', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Needs a mouse');
  await page.goto('/');
  await page.mouse.move(...await centre(page.locator('#lobby-board [data-square="5"]')));
  await page.mouse.down();
  await page.mouse.move(...await centre(page.locator('#lobby-board [data-square="14"]')), { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('#lobby-board [data-square="14"] .piece-king')).toHaveCount(1);
});

test('a chosen puzzle piece follows the mouse', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Needs a mouse');
  await page.goto('/puzzles.html');
  const seat = page.locator('#puzzle-you-name');
  await expect(seat).toHaveText(/White|Black/);
  const side = (await seat.textContent()).toLowerCase();
  await page.locator(`#puzzle-board .square:has(.piece-${side}.piece-king)`).click();
  await expect(ghost(page)).toHaveAttribute('src', new RegExp(`${side[0]}K\\.svg`));
  await page.keyboard.press('Shift');
  await expect(ghost(page)).toHaveCount(0);
});

test('a tap leaves no piece hanging over the board', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Needs touch');
  await page.goto('/');
  await page.locator('#lobby-board .square.placement').first().tap();
  const piece = page.locator('#lobby-white-reserve button').first();
  await expect(piece).toBeEnabled({ timeout: 15_000 });
  await piece.tap();
  // A finger always slides a little; a synthetic tap does not.
  await page.locator('body').dispatchEvent('pointermove', {
    pointerId: 1, pointerType: 'touch', isPrimary: true, clientX: 150, clientY: 400,
  });
  await expect(piece).toHaveClass(/selected/);
  await expect(ghost(page)).toHaveCount(0);
});

for (const { name, path, board, reserve, open, placed } of BOARDS) {
  test(`${name}: pressing a piece shows its moves before it is moved or let go`, async ({ page }, testInfo) => {
    await page.goto(path);
    await open?.(page);
    await page.locator(`${board} .square.placement`).first().click();
    await placed?.(page);
    const pieces = page.locator(`${reserve} button`);
    await expect(pieces.first()).toBeEnabled({ timeout: 15_000 });
    const targets = page.locator(`${board} .square.target`);
    await expect(targets).toHaveCount(0);

    const touch = testInfo.project.name === 'mobile' && await page.context().newCDPSession(page);
    const press = async ([x, y]) => {
      if (touch) return touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      await page.mouse.move(x, y);
      return page.mouse.down();
    };
    const release = () => touch
      ? touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      : page.mouse.up();

    // From the reserve, then from the board, which also replaces the first choice.
    for (const piece of [pieces.first(), page.locator(`${board} .square:has(.piece-white.piece-king)`)]) {
      await press(await centre(piece));
      await expect(piece).toHaveClass(/selected/);
      await expect(targets).not.toHaveCount(0);
      await release();
      // Letting go keeps the choice: the click that follows must not undo it.
      await page.waitForTimeout(400);
      await expect(piece).toHaveClass(/selected/);
    }

    // A second press on a chosen reserve piece still puts it back.
    await press(await centre(pieces.first()));
    await release();
    await page.waitForTimeout(400);
    await press(await centre(pieces.first()));
    await release();
    await expect(targets).toHaveCount(0);
  });
}

test('the arena does not swap the reserve under a player who is about to press it', async ({ page }) => {
  await page.goto('/watch.html');
  await page.locator('#watch-board .square.placement').first().click();
  const piece = page.locator('#white-reserve button').first();
  await expect(piece).toBeEnabled({ timeout: 15_000 });
  const button = await piece.elementHandle();
  await page.waitForTimeout(1000);
  expect(await button.evaluate((element) => element.isConnected)).toBe(true);
});
