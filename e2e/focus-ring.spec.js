import { expect, test } from '@playwright/test';

/** Every control whose focus ring is cut by a box that hides or scrolls what leaves it. */
const cropped = () => {
  const found = new Set();
  for (const details of document.querySelectorAll('details')) details.open = true;
  for (const control of (document.querySelector('dialog[open]') ?? document).querySelectorAll('a[href],button,input,select,textarea,summary')) {
    if (control.disabled || !control.getClientRects().length) continue;
    control.focus({ focusVisible: true });
    control.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const ringed = [control, control.closest('label')].find((element) => element && getComputedStyle(element).outlineStyle !== 'none');
    if (!ringed) continue;
    const { outlineWidth, outlineOffset } = getComputedStyle(ringed), reach = parseFloat(outlineWidth) + parseFloat(outlineOffset);
    const ring = ringed.getBoundingClientRect();
    // An input drawn as something else is one hidden pixel.
    if (ring.width < 3) continue;
    for (let box = ringed.parentElement; box && box !== document.body; box = box.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(box);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const edge = box.getBoundingClientRect(), left = edge.left + box.clientLeft, top = edge.top + box.clientTop;
      const cuts = [left - ring.left, ring.right - left - box.clientWidth, top - ring.top, ring.bottom - top - box.clientHeight].map((gap) => gap + reach);
      // Cut by more than the ring itself means the control is scrolled away, not cropped.
      if (cuts.some((cut) => cut > 0.5 && cut <= reach + 2)) found.add(`${box.className || box.tagName} cuts ${control.id || control.className || control.textContent.trim()}`);
    }
  }
  return [...found];
};

for (const path of ['/', '/watch.html', '/variants.html', '/library.html', '/puzzles.html', '/game.html?game=00000000-0000-4000-8000-000000000001&mode=bot']) {
  test(`no focus ring is cropped on ${path.split('?')[0]}`, async ({ page }) => {
    await page.goto(path);
    if (path !== '/library.html' && path !== '/variants.html') await expect(page.locator('.board .square')).not.toHaveCount(0, { timeout: 15_000 });
    await page.keyboard.press('Tab');
    expect(await page.evaluate(cropped)).toEqual([]);
    if (path !== '/library.html') return;
    await page.locator('.library-pick').first().click();
    await expect(page.locator('#replay-dialog .square')).toHaveCount(16);
    expect(await page.evaluate(cropped)).toEqual([]);
  });
}
