import { test, expect } from '@playwright/test';

/**
 * Whole online matches between two tabs of one browser, over BroadcastChannel.
 * Relays are blocked so the only route is the one this file controls.
 */
async function pair(browser, baseURL, { clock = null, variant = '' } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(() => { window.WebSocket = class { constructor() { throw new Error('no relays'); } }; });
  if (clock) await context.addInitScript((mode) => localStorage.setItem('schness-clock', mode), clock);
  // Hands each page its own network object, so a test can speak as a modified or slow peer.
  await context.route('**/src/main.js', async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace('network = joinMatchmaking(gameId);', 'network = window.peer = joinMatchmaking(gameId);');
    expect(body).toContain('window.peer');
    await route.fulfill({ response, body });
  });
  const url = new URL(`/game.html?game=${crypto.randomUUID()}&mode=online${variant && `&variant=${variant}`}`, baseURL).href;
  const pages = [await context.newPage(), await context.newPage()];
  for (const page of pages) await page.goto(url);
  for (const page of pages) await expect(page.locator('#board')).toBeVisible({ timeout: 20_000 });
  const first = await pages[0].locator('#human-name').textContent();
  const [white, black] = first === 'White' ? pages : [pages[1], pages[0]];
  return { context, white, black, url };
}

/** Clicks through the DOM: only the front tab gets the frames a real click waits for. */
const click = (page, selector) => page.evaluate((target) => document.querySelector(target).click(), selector);
const placeKings = async ({ white, black }) => {
  await click(white, '#board .square.placement');
  await expect(black.locator('#board .square.placement')).toHaveCount(4, { timeout: 10_000 });
  await click(black, '#board .square.placement');
  await expect(white.locator('#board .piece-black')).toHaveCount(1, { timeout: 10_000 });
};
const deploy = async (page) => {
  await click(page, '#human-bank .bank-piece');
  await click(page, '#board .square.target');
};

test.beforeEach(() => {
  test.skip(test.info().project.name !== 'desktop', 'The protocol does not depend on the viewport');
  test.setTimeout(60_000);
});

test('both colours play by clicking and see the same board', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await match.context.close();
});

test('a resignation stays a resignation: no flag, no draw', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2' });
  await placeKings(match);
  await match.black.evaluate(() => document.querySelector('[data-quick-action="draw"]').click());
  await expect(match.white.locator('.chat-event button', { hasText: 'Accept' })).toHaveCount(1);
  await click(match.white, '#resign');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  await expect(match.white.locator('.chat-event button')).toHaveCount(0);
  const before = await match.white.locator('#human-clock').textContent();
  // The clock used to run on and turn this into a loss on time.
  for (const page of [match.white, match.black]) {
    await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 400_000; });
  }
  await match.white.waitForTimeout(800);
  await expect(match.white.locator('#result-headline')).toHaveText('You resigned');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  expect(await match.white.locator('#human-clock').textContent()).toBe(before);
  await match.context.close();
});

test('leaving after the match does not offer the loser a win', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await click(match.white, '#resign');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player resigned');
  await match.black.close();
  await match.white.waitForTimeout(500);
  await expect(match.white.locator('#card-reconnect')).toBeHidden();
  await expect(match.white.locator('#result-headline')).toHaveText('You resigned');
  await match.context.close();
});

test('a take-back offer expires once the board moves on', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await click(match.white, '#undo');
  await expect(match.black.locator('.chat-event button', { hasText: 'Allow' })).toHaveCount(1);
  await deploy(match.black);
  await expect(match.black.locator('.chat-event button')).toHaveCount(0);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await expect(match.white.locator('#undo')).toBeEnabled();
  await match.context.close();
});

for (const side of ['white', 'black']) {
  test(`${side} reloading mid-game returns to the same match`, async ({ browser, baseURL }) => {
    const match = await pair(browser, baseURL, { clock: '10+0' });
    await placeKings(match);
    await deploy(match.white);
    await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
    const stayed = side === 'white' ? match.black : match.white;
    await match[side].reload();
    await expect(stayed.locator('#card-reconnect')).toBeVisible();
    await expect(match[side].locator('#board')).toBeVisible({ timeout: 20_000 });
    await expect(match[side].locator('#human-name')).toHaveText(side === 'white' ? 'White' : 'Black');
    await expect(match[side].locator('#board .piece-white')).toHaveCount(2);
    await expect(stayed.locator('#card-reconnect')).toBeHidden();
    await expect(match[side].locator('#human-clock')).toHaveText(/^(10:00|9:\d\d)$/);
    await deploy(match.black);
    await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
    await deploy(match.white);
    await expect(match.black.locator('#board .piece-white')).toHaveCount(3);
    await match.context.close();
  });
}

test('an opponent who never returns can be claimed against', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.black.close();
  await expect(match.white.locator('#card-reconnect')).toBeVisible();
  await expect(match.white.locator('#claim-win')).toBeDisabled();
  await match.white.evaluate(() => { const real = Date.now; Date.now = () => real() + 61_000; });
  await expect(match.white.locator('#claim-win')).toBeEnabled({ timeout: 5000 });
  await click(match.white, '#claim-win');
  await expect(match.white.locator('#result-headline')).toHaveText('You win');
  await expect(match.white.locator('#result-eyebrow')).toHaveText('Opponent left');
  await match.context.close();
});

test('two players offering a draw have agreed to one', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await click(match.white, '[data-quick-action="draw"]');
  await expect(match.black.locator('.chat-event button', { hasText: 'Accept' })).toHaveCount(1);
  await click(match.black, '[data-quick-action="draw"]');
  for (const page of [match.white, match.black]) await expect(page.locator('#result-headline')).toHaveText('Draw agreed');
  await match.context.close();
});

test('taking back the first king is remembered across a reload', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await click(match.white, '#board .square.placement');
  await expect(match.black.locator('#board .piece-white')).toHaveCount(1);
  await click(match.white, '#undo');
  await click(match.black, '.chat-event button');
  for (const page of [match.white, match.black]) await expect(page.locator('#board .piece-white')).toHaveCount(0);
  const saved = () => Object.keys(sessionStorage).filter((key) => key.startsWith('schness-match-')).length;
  for (const page of [match.white, match.black]) expect(await page.evaluate(saved)).toBe(0);
  await match.context.close();
});

test('coming back to an interrupted match says so instead of inviting a stranger', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.white.close();
  await match.black.reload();
  await expect(match.black.locator('#card-waiting')).toContainText('Rejoining your match');
  await expect(match.black.locator('#card-waiting')).toContainText('claim the win');
  await match.context.close();
});

const saved = (page) => page.evaluate(() => JSON.parse(sessionStorage.getItem(
  Object.keys(sessionStorage).find((key) => key.startsWith('schness-match-')))));
const seconds = async (page, selector) => {
  const [minutes, rest] = (await page.locator(selector).textContent()).split(':');
  return Number(minutes) * 60 + Number(rest);
};

test('a peer cannot refill its clock by resuming again and again', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2' });
  await placeKings(match);
  const record = await saved(match.black);
  const before = await seconds(match.white, '#opponent-clock');
  await match.black.evaluate((sent) => {
    for (let step = 1; step <= 20; step += 1) {
      window.peer.sendControl({ kind: 'resume', match: { ...sent, clock: { ...sent.clock, black: sent.clock.black + step * 3 } } });
    }
  }, record);
  await match.white.waitForTimeout(500);
  const after = await seconds(match.white, '#opponent-clock');
  // The first report counts, within the tolerance; the other nineteen do not.
  expect(after).toBeGreaterThan(before);
  expect(after).toBeLessThan(190);
  await match.context.close();
});

test('a peer cannot open the match with a finished game', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  const actions = await match.black.evaluate(async () => {
    const R = await import('/src/rules.js');
    let seed = 5;
    for (;;) {
      let position = R.createInitialPosition();
      const keys = [];
      while (!R.getResult(position) && keys.length < 200) {
        const legal = R.legalActions(position);
        const mate = legal.find((action) => R.getResult(R.applyAction(position, action))?.type === 'win');
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const action = mate ?? legal[seed % legal.length];
        keys.push(R.actionKey(action));
        position = R.applyAction(position, action);
      }
      if (R.getResult(position)?.winner === 'black') return keys;
    }
  });
  await match.black.evaluate((keys) => window.peer.sendControl({
    kind: 'resume', match: { v: 1, color: 'black', actions: keys, clock: { mode: 'untimed', white: 0, black: 0 } },
  }), actions);
  await expect(match.white.locator('#result-headline')).not.toHaveText(/wins/);
  await expect(match.white.locator('body')).toContainText('The saved match is already over.');
  await expect(match.white.locator('#human-name')).toHaveText('White');
  await match.context.close();
});

test('a draw nobody offered cannot be accepted', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.black.evaluate(() => window.peer.sendControl({ kind: 'draw-accept' }));
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await match.context.close();
});

test('a move that crosses an allowed take-back wins, and both boards agree', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await deploy(match.black).catch(() => {});
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await click(match.white, '#undo');
  await expect(match.black.locator('.chat-event button', { hasText: 'Allow' })).toHaveCount(1);
  // White's move is on the wire when Allow is pressed.
  await match.white.evaluate(() => {
    const send = window.peer.sendGame;
    window.peer.sendGame = (message) => { window.late = () => send(message); };
  });
  await deploy(match.white);
  await click(match.black, '.chat-event button');
  await match.black.waitForTimeout(300);
  await match.white.evaluate(() => window.late());
  for (const page of [match.white, match.black]) {
    await expect(page.locator('#board .piece-white')).toHaveCount(3);
    await expect(page.locator('#board .piece-black')).toHaveCount(2);
  }
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(3);
  await match.context.close();
});

test('chat reaches the opponent as text, never as markup', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  const text = '<img src=x onerror="window.hacked=1"> good move';
  await match.white.evaluate((message) => {
    document.querySelector('#chat-message').value = message;
    document.querySelector('#chat-form').requestSubmit();
  }, text);
  await expect(match.white.locator('.chat-own .chat-bubble')).toHaveText(text);
  await expect(match.black.locator('.chat-peer .chat-bubble')).toHaveText(text);
  await expect(match.black.locator('.chat-bubble img')).toHaveCount(0);
  expect(await match.black.evaluate(() => window.hacked)).toBeUndefined();
  await match.white.evaluate(() => window.peer.sendChat({ v: 9, text: 'malformed' }));
  await click(match.black, '[data-quick-message]');
  await expect(match.white.locator('.chat-peer')).toHaveCount(1);
  await expect(match.black.locator('.chat-peer')).toHaveCount(1);
  await match.context.close();
});

test('running out of time ends the match once, the same way on both screens', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2' });
  await placeKings(match);
  await match.white.evaluate(() => { const real = Date.now; Date.now = () => real() + 400_000; });
  await expect(match.white.locator('#result-headline')).toHaveText('You ran out of time');
  await expect(match.black.locator('#result-headline')).toHaveText('Online player ran out of time');
  await expect(match.white.locator('#human-clock')).toHaveText('0:00');
  // A move after the flag reaches nobody.
  await click(match.white, '#human-bank .bank-piece');
  await expect(match.white.locator('#board .square.target')).toHaveCount(0);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(1);
  await match.context.close();
});

test('Double time gives each player two actions online, and one increment for the turn', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2', variant: 'double-time' });
  for (const page of [match.white, match.black]) await expect(page.locator('#match-rules')).toContainText('Two actions every turn');
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#turn-detail')).toHaveText('First of two actions');
  const seconds = async () => {
    const [minutes, rest] = (await match.black.locator('#human-clock').textContent()).split(':').map(Number);
    return minutes * 60 + rest;
  };
  const before = await seconds();
  await deploy(match.black);
  await expect(match.black.locator('#turn-detail')).toHaveText('Last action this turn');
  expect(await seconds()).toBeLessThanOrEqual(before);
  await expect(match.white.locator('#turn-title')).toHaveText('Opponent’s turn');
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(3);
  await expect(match.white.locator('#turn-title')).toHaveText(/Your turn|CHECK/);
  await click(match.black, '#undo');
  await expect(match.white.locator('.chat-event button', { hasText: 'Allow' })).toHaveCount(1);
  await match.white.evaluate(() => [...document.querySelectorAll('.chat-event button')].find((button) => button.textContent === 'Allow').click());
  for (const page of [match.white, match.black]) await expect(page.locator('#board .piece-black')).toHaveCount(2);
  await expect(match.black.locator('#turn-detail')).toHaveText('Last action this turn');
  await match.context.close();
});

test('hidden armies are the same on both screens, and a reload rejoins them', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'hidden-quiet' });
  await click(match.white, '#board .square.placement');
  await expect(match.black.locator('#board .square.placement')).toHaveCount(4);
  await click(match.black, '#board .square.placement');
  const armies = (page) => page.locator('#board .square').evaluateAll((squares) => squares
    .map((square) => `${square.dataset.square}:${square.getAttribute('aria-label')}`).filter((name) => !name.includes('Empty')).sort());
  for (const page of [match.white, match.black]) await expect(page.locator('#board .piece')).toHaveCount(8);
  expect(await armies(match.white)).toEqual(await armies(match.black));
  const before = await armies(match.white);
  await match.black.reload();
  await expect(match.black.locator('#board .piece')).toHaveCount(8, { timeout: 30_000 });
  await expect(match.white.locator('#card-reconnect')).toBeHidden({ timeout: 30_000 });
  expect(await armies(match.black)).toEqual(before);
  await match.context.close();
});

test('armies are set up by hand online', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'setup-white-quiet' });
  await placeKings(match);
  await expect(match.white.locator('#turn-title')).toHaveText('Set up your army');
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(2);
  await match.context.close();
});

test('Double time says who keeps a captured rook, at the moment it is captured', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'double-time' });
  const { white, black } = match;
  const at = (name) => `#board [data-square="${(4 - Number(name[1])) * 4 + 'abcd'.indexOf(name[0])}"]`;
  const play = async (page, other, ...squares) => {
    if (squares.length === 1) await click(page, '#human-bank .bank-piece');
    for (const square of squares) await click(page, at(square));
    await expect(other.locator(`${at(squares.at(-1))} .piece`)).toHaveCount(1);
  };
  await click(white, at('b1'));
  await expect(black.locator('#board .square.placement')).toHaveCount(4);
  await click(black, at('b4'));
  await expect(white.locator('#board .piece-black')).toHaveCount(1);
  await play(white, black, 'd2');
  await play(black, white, 'd4');
  await play(black, white, 'd4', 'd2');
  await expect(white.locator('#turn-detail')).toHaveText('Black took a rook and keeps it.');
  await expect(black.locator('#human-bank .bank-piece')).toHaveCount(3);
  await expect(white.locator('#human-bank .bank-piece')).toHaveCount(2);
  await play(white, black, 'b1', 'c1');
  await play(white, black, 'c1', 'd2');
  await expect(black.locator('#turn-detail')).toHaveText('White took a rook and keeps it.');
  await expect(white.locator('#human-bank .bank-piece')).toHaveCount(3);
  await match.context.close();
});
