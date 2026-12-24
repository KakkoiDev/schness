import { expect, test } from '@playwright/test';
import { closeRules } from './rules-dialog.js';
async function dismissRules(page) { if (await page.locator('#rules-dialog').evaluate(d => d.open)) await closeRules(page); }

test('random variant resolves once and survives a reload',async({page})=>{
  await page.goto('/watch.html?variant=random');
  await dismissRules(page);
  await expect(page.locator('#game-variant')).toHaveValue('random');
  const url=page.url();
  expect(new URL(url).searchParams.get('variant')).not.toBe('random');
  await expect(page.locator('#variant-description')).not.toBeEmpty();
  await page.reload();
  await dismissRules(page);
  expect(page.url()).toBe(url);
  await expect(page.locator('#game-variant')).toHaveValue(new URL(url).searchParams.get('variant'));
});

test('full setup allows the human to select and drop a reserve piece',async({page})=>{
  await page.goto('/watch.html?variant=setup-white-quiet');
  await dismissRules(page);
  await page.locator('#watch-board [data-square="12"]').click();
  await expect(page.locator('#watch-status')).toHaveText('Place your army',{timeout:20000});
  await page.locator('#white-reserve [data-piece="rook"]').click();
  // Inspect rendered legal targets, then verify a real piece leaves reserve.
  const choices=await page.evaluate(async()=>{
    const {createInitialPosition,applyAction,legalActions}=await import('/src/rules.js');
    const {VARIANTS}=await import('/src/variants.js');
    // The actual Black king is visible; choose a legal White rook deployment for that board.
    const kingCell=[...document.querySelectorAll('#watch-board .square')].find(c=>c.getAttribute('aria-label')?.toLowerCase().includes('black king'));
    if(!kingCell) throw Error('Black king missing');
    let p=createInitialPosition(VARIANTS['setup-white-quiet']);
    p=applyAction(p,{type:'place-king',to:12});p=applyAction(p,{type:'place-king',to:Number(kingCell.dataset.square)});
    return legalActions(p).find(a=>a.type==='drop'&&a.piece==='rook').to;
  });
  await page.locator(`#watch-board [data-square="${choices}"]`).click();
  await expect(page.locator('#white-reserve [data-piece="rook"]')).toHaveCount(0);
  await expect(page.locator(`#watch-board [data-square="${choices}"] img`)).toHaveCount(1);
});

test('hidden setup reveals all eight pieces and returns normal play to White',async({page})=>{
  await page.goto('/watch.html?variant=hidden-quiet&seed=123');
  await dismissRules(page);
  await page.locator('#watch-board [data-square="12"]').click();
  await expect(page.locator('#watch-board .piece')).toHaveCount(8,{timeout:20000});
  await expect(page.locator('#watch-status')).toHaveText('Your turn');
  await expect(page.locator('#white-reserve .bank-piece')).toHaveCount(0);
});

test('captured duplicate pieces remain visible and usable in the reserve',async({page})=>{
  await page.goto('/watch.html?variant=capture-bank-4-quiet');
  await dismissRules(page);
  await expect(page.locator('#game-variant')).toHaveValue('capture-bank-4-quiet');
  await page.evaluate(async()=>{
    const {renderReserve}=await import('/src/board-ui.js');
    renderReserve(document.querySelector('#white-reserve'),['rook','rook','bishop','knight'],'white',{interactive:true,onSelect:piece=>document.querySelector('#watch-status').textContent=piece});
  });
  const rook=page.locator('#white-reserve [data-piece="rook"]');
  await expect(rook).toHaveCount(1);
  await expect(rook).toHaveAccessibleName('white rook in reserve, 2 copies');
  await expect(rook.locator('.bank-count')).toHaveText('2');
  await rook.click();await expect(page.locator('#watch-status')).toHaveText('rook');
});

// Each count is impossible in Classic, where both armies always hold four pieces.
for (const [id, name, happened] of [
  ['turncoat', 'Turncoat', ({ white, black }) => white + black === 8 && white !== 4],
  ['over-the-edge', 'Over the edge', ({ white, black }) => white + black < 8],
]) {
  test(`${name}: bots play it on the page and its rule takes effect`, async ({ page }) => {
    const armies = () => page.evaluate(() => Object.fromEntries(['white', 'black'].map((side) => [side,
      document.querySelectorAll(`#watch-board .piece-${side}, #${side}-reserve .piece-${side}`).length])));
    await page.goto(`/watch.html?variant=${id}`);
    await dismissRules(page);
    await expect(page.locator('#variant-description')).toContainText(name);
    await page.locator('#human-side').selectOption('watch');
    await expect.poll(async () => {
      if (/wins|Draw/.test(await page.locator('#watch-status').textContent())) await page.locator('#watch-restart').click();
      return happened(await armies());
    }, { timeout: 60_000, intervals: [100] }).toBe(true);
  });
}

test('Double time: a person takes one action, then two after the bot has taken its two', async ({ page }) => {
  await page.addInitScript(() => {
    const replies = [{ type: 'place-king', to: 3 }, { type: 'drop', piece: 'knight', to: 0 }, { type: 'drop', piece: 'bishop', to: 1 }];
    const Real = window.Worker;
    window.Worker = function (url, options) {
      const worker = new Real(url, options);
      if (String(url).includes('bot-worker')) {
        worker.postMessage = ({ request }) => {
          if (replies.length) worker.dispatchEvent(new MessageEvent('message', { data: { action: replies.shift(), request } }));
        };
      }
      return worker;
    };
  });
  await page.goto('/watch.html?variant=double-time');
  await dismissRules(page);
  await page.locator('#human-side').selectOption('white');
  const detail = page.locator('#watch-detail');
  const square = (n) => page.locator(`#watch-board [data-square="${n}"]`).first();
  const deploy = async (piece, to) => {
    await page.locator(`#white-reserve [data-piece="${piece}"]`).click();
    await square(to).click();
  };
  await square(12).click();
  await expect(detail).toHaveText('Your first turn has one action.');
  await deploy('knight', 13);
  await expect(page.locator('#watch-board .piece-black')).toHaveCount(3);
  await expect(detail).toHaveText('Two actions: move, drop, or both.');
  await deploy('bishop', 14);
  await expect(page.locator('#watch-status')).toHaveText('One action left');
  await deploy('rook', 8);
  await expect(page.locator('#watch-board .piece-white')).toHaveCount(4);
  await expect(page.locator('#watch-status')).toHaveText('Black is thinking');
});
