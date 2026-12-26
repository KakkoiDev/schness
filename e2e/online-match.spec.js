import { test, expect } from '@playwright/test';

/**
 * Whole online matches between two tabs of one browser, over BroadcastChannel.
 * Relays are blocked so the only route is the one this file controls.
 */
async function pair(browser, baseURL, { clock = null, variant = '', link = '', clocks = [] } = {}) {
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
  const url = new URL(`/game.html?game=${crypto.randomUUID()}&mode=online${variant && `&variant=${variant}`}${link}`, baseURL).href;
  const pages = [await context.newPage(), await context.newPage()];
  // Two people have two devices, each with its own last choice.
  for (const [index, mode] of clocks.entries()) {
    await pages[index].addInitScript((own) => {
      const read = Storage.prototype.getItem;
      Storage.prototype.getItem = function getItem(key) { return key === 'schness-clock' ? own : read.call(this, key); };
    }, mode);
  }
  for (const page of pages) await page.goto(url);
  for (const page of pages) await expect(page.locator('#opponent-status')).toHaveText('Connected', { timeout: 20_000 });
  const first = await pages[0].locator('#human-status').textContent();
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
/** Presses one of the turn line's answers, once it is there. */
const answer = async (page, label) => {
  await expect(page.locator('#turn-actions button', { hasText: label })).toBeEnabled({ timeout: 10_000 });
  await page.evaluate((text) => [...document.querySelectorAll('#turn-actions button')].find((button) => button.textContent === text).click(), label);
};
const resign = async (page) => { await click(page, '#resign'); await answer(page, 'Resign'); };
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
  await click(match.black, '#offer-draw');
  await expect(match.white.locator('#turn-actions button', { hasText: 'Accept' })).toHaveCount(1);
  await resign(match.white);
  await expect(match.black.locator('#turn-detail')).toHaveText('Your opponent resigned.');
  await expect(match.white.locator('#turn-actions button')).toHaveText(['Rematch']);
  const before = await match.white.locator('#human-clock').textContent();
  // The clock used to run on and turn this into a loss on time.
  for (const page of [match.white, match.black]) {
    await page.evaluate(() => { const real = Date.now; Date.now = () => real() + 400_000; });
  }
  await match.white.waitForTimeout(800);
  await expect(match.white.locator('#turn-title')).toHaveText('You resigned');
  await expect(match.black.locator('#turn-detail')).toHaveText('Your opponent resigned.');
  expect(await match.white.locator('#human-clock').textContent()).toBe(before);
  await match.context.close();
});

test('leaving after the match does not offer the loser a win', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await resign(match.white);
  await expect(match.black.locator('#turn-detail')).toHaveText('Your opponent resigned.');
  await match.black.close();
  await match.white.waitForTimeout(500);
  await expect(match.white.locator('#turn-title')).toHaveText('You resigned');
  await match.context.close();
});

test('a take-back offer expires once the board moves on', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(2);
  await click(match.white, '#undo');
  await expect(match.black.locator('#turn-actions button', { hasText: 'Allow' })).toHaveCount(1);
  await deploy(match.black);
  await expect(match.black.locator('#turn-actions button')).toHaveCount(0);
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
    await expect(stayed.locator('#turn-title')).toHaveText('Opponent is away');
    await expect(match[side].locator('#board')).toBeVisible({ timeout: 20_000 });
    await expect(match[side].locator('#human-status')).toHaveText(side === 'white' ? 'White' : 'Black');
    await expect(match[side].locator('#board .piece-white')).toHaveCount(2);
    await expect(stayed.locator('#turn-title')).not.toHaveText('Opponent is away');
    await expect(match[side].locator('#turn-title')).not.toHaveText('Rejoining your match');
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
  await expect(match.white.locator('#turn-title')).toHaveText('Opponent is away');
  await expect(match.white.locator('#turn-actions button')).toBeDisabled();
  await match.white.evaluate(() => { const real = Date.now; Date.now = () => real() + 61_000; });
  await expect(match.white.locator('#turn-actions button')).toBeEnabled({ timeout: 5000 });
  await answer(match.white, 'Claim the win');
  await expect(match.white.locator('#turn-title')).toHaveText('You win');
  await expect(match.white.locator('#turn-detail')).toHaveText('Your opponent left.');
  await match.context.close();
});

test('two players offering a draw have agreed to one', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await click(match.white, '#offer-draw');
  await expect(match.black.locator('#turn-actions button', { hasText: 'Accept' })).toHaveCount(1);
  await click(match.black, '#offer-draw');
  for (const page of [match.white, match.black]) await expect(page.locator('#turn-title')).toHaveText('Draw agreed');
  await match.context.close();
});

test('taking back the first king is remembered across a reload', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await click(match.white, '#board .square.placement');
  await expect(match.black.locator('#board .piece-white')).toHaveCount(1);
  await click(match.white, '#undo');
  await answer(match.black, 'Allow');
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
  await expect(match.black.locator('#turn-title')).toHaveText('Rejoining your match');
  await expect(match.black.locator('#network-card')).toBeHidden();
  // Their own board, as they left it, and nothing on it can be moved yet.
  await expect(match.black.locator('#board .piece')).toHaveCount(2);
  await expect(match.black.locator('#human-bank .bank-piece').first()).toBeDisabled();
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
  await expect(match.white.locator('#turn-title')).toHaveText('Game stopped');
  await expect(match.white.locator('body')).toContainText('The saved match is already over.');
  await expect(match.white.locator('#human-status')).toHaveText('White');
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
  await expect(match.black.locator('#turn-actions button', { hasText: 'Allow' })).toHaveCount(1);
  // White's move is on the wire when Allow is pressed.
  await match.white.evaluate(() => {
    const send = window.peer.sendGame;
    window.peer.sendGame = (message) => { window.late = () => send(message); };
  });
  await deploy(match.white);
  await answer(match.black, 'Allow');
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
  await expect(match.white.locator('#turn-title')).toHaveText('You lose on time');
  await expect(match.black.locator('#turn-title')).toHaveText('You win on time');
  await expect(match.white.locator('#human-clock')).toHaveText('0:00');
  // A move after the flag reaches nobody.
  await click(match.white, '#human-bank .bank-piece');
  await expect(match.white.locator('#board .square.target')).toHaveCount(0);
  await expect(match.black.locator('#board .piece-white')).toHaveCount(1);
  await match.context.close();
});

test('Double time gives each player two actions online, and one increment for the turn', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { clock: '3+2', variant: 'mix-dkcx' });
  for (const page of [match.white, match.black]) await expect(page.locator('#match-rules')).toContainText('Two actions every turn');
  await placeKings(match);
  await deploy(match.white);
  await expect(match.black.locator('#human-pips')).toHaveAttribute('aria-label', '2 actions');
  const seconds = async () => {
    const [minutes, rest] = (await match.black.locator('#human-clock').textContent()).split(':').map(Number);
    return minutes * 60 + rest;
  };
  const before = await seconds();
  await deploy(match.black);
  await expect(match.black.locator('#human-pips')).toHaveAttribute('aria-label', 'One action left');
  expect(await seconds()).toBeLessThanOrEqual(before);
  await expect(match.white.locator('#turn-title')).toHaveText('Their turn');
  await deploy(match.black);
  await expect(match.white.locator('#board .piece-black')).toHaveCount(3);
  await expect(match.white.locator('#turn-title')).toHaveText(/Your turn|You are in check/);
  await click(match.black, '#undo');
  await expect(match.white.locator('#turn-actions button', { hasText: 'Allow' })).toHaveCount(1);
  await answer(match.white, 'Allow');
  for (const page of [match.white, match.black]) await expect(page.locator('#board .piece-black')).toHaveCount(2);
  await expect(match.black.locator('#human-pips')).toHaveAttribute('aria-label', 'One action left');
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
  await expect(match.white.locator('#turn-title')).not.toHaveText('Opponent is away', { timeout: 30_000 });
  expect(await armies(match.black)).toEqual(before);
  await match.context.close();
});

test('armies are set up by hand online', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'setup-white-quiet' });
  await placeKings(match);
  await expect(match.white.locator('#turn-title')).toHaveText('Place your army');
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

test('the time is the one in the link, whoever gets White and whatever they played last', async ({ browser, baseURL }) => {
  for (const clocks of [['5+0', 'untimed'], ['untimed', '3+2']]) {
    const match = await pair(browser, baseURL, { link: '&clock=5%2B0', clocks });
    for (const page of [match.white, match.black]) await expect(page.locator('#opponent-clock')).toHaveText(/^[45]:\d\d$/);
    await match.context.close();
  }
});

test('Rematch on both screens is one new match, with the same time', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { link: '&clock=10%2B0' });
  await placeKings(match);
  await resign(match.white);
  await answer(match.white, 'Rematch');
  await expect(match.black.locator('#turn-detail')).toHaveText('Your opponent wants a rematch.');
  await expect(match.white.locator('#turn-title')).toHaveText('Waiting for your opponent');
  await expect(match.white.locator('#invite-url')).not.toHaveValue(/#/);
  await answer(match.black, 'Rematch');
  for (const page of [match.white, match.black]) {
    await expect(page.locator('#opponent-status')).toHaveText('Connected', { timeout: 20_000 });
    await expect(page.locator('#opponent-clock')).toHaveText(/^(10:00|9:\d\d)$/);
  }
  expect(match.white.url()).toBe(match.black.url());
  await match.context.close();
});

test('both asking to undo at once undoes one turn, and the match goes on', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'mix-dkcx' });
  const { white, black } = match;
  await placeKings(match);
  await deploy(white);
  await expect(black.locator('#board .piece-white')).toHaveCount(2);
  // Both messages are on their way before either arrives.
  for (const page of [white, black]) {
    await page.evaluate(() => {
      const { sendControl } = window.peer;
      window.peer.sendControl = (payload) => setTimeout(() => sendControl(payload), payload.kind === 'takeback-request' ? 700 : 0);
    });
  }
  await Promise.all([white, black].map((page) => click(page, '#undo')));
  await answer(black, 'Allow');
  await expect(white.locator('#turn-detail')).toHaveText('They allowed the undo.');
  for (const page of [white, black]) {
    await expect(page.locator('#board .piece-white')).toHaveCount(1);
    await expect(page.locator('#board .piece-black')).toHaveCount(1);
    await expect(page.locator('#turn-actions button')).toHaveCount(0);
  }
  await deploy(white);
  await expect(black.locator('#board .piece-white')).toHaveCount(2);
  await match.context.close();
});

test('a move that crosses a resignation is on both boards', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'mix-dkcx' });
  const { white, black } = match;
  await placeKings(match);
  await white.evaluate(() => { const { sendGame } = window.peer; window.peer.sendGame = (payload) => setTimeout(() => sendGame(payload), 1200); });
  await deploy(white);
  await resign(black);
  await expect(white.locator('#turn-detail')).toHaveText('Your opponent resigned.');
  await expect(black.locator('#board .piece-white')).toHaveCount(2);
  await expect(black.locator('#turn-title')).toHaveText('You resigned');
  await match.context.close();
});

test('two resignations that cross are a draw on both screens', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'mix-dkcx' });
  const pages = [match.white, match.black];
  await placeKings(match);
  for (const page of pages) {
    await page.evaluate(() => { const { sendControl } = window.peer; window.peer.sendControl = (payload) => setTimeout(() => sendControl(payload), 1500); });
    await click(page, '#resign');
  }
  await Promise.all(pages.map((page) => answer(page, 'Resign')));
  for (const page of pages) await expect(page.locator('#turn-detail')).toHaveText('You both resigned.');
  await match.context.close();
});

test('a reload after the match ended does not wait for an opponent again', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await resign(match.white);
  await expect(match.black.locator('#turn-detail')).toHaveText('Your opponent resigned.');
  for (const page of [match.white, match.black]) {
    await page.reload();
    await expect(page.locator('#network-card')).toBeVisible();
    await expect(page.locator('#turn-title')).not.toHaveText('Send this link');
    await expect(page.locator('#invite-url')).toBeHidden();
  }
  await match.context.close();
});

test('a whole turn that never arrived is on both boards after a reload', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL, { variant: 'double-time' });
  const { white, black } = match;
  await placeKings(match);
  await deploy(white);
  await expect(black.locator('#board .piece-white')).toHaveCount(2);
  // The link is dead and nobody has noticed yet.
  await black.evaluate(() => { window.peer.sendGame = () => {}; });
  await deploy(black);
  await deploy(black);
  await expect(black.locator('#board .piece-black')).toHaveCount(3);
  await expect(white.locator('#board .piece-black')).toHaveCount(1);
  await black.reload();
  for (const page of [white, black]) {
    await expect(page.locator('#opponent-status')).toHaveText('Connected', { timeout: 20_000 });
    await expect(page.locator('#board .piece-black')).toHaveCount(3);
    await expect(page.locator('#turn-title')).not.toHaveText('Game stopped');
  }
  await deploy(white);
  await expect(black.locator('#board .piece-white')).toHaveCount(3);
  await match.context.close();
});

test('a match reloaded offline finds its opponent when the network is back', async ({ browser, baseURL }) => {
  const match = await pair(browser, baseURL);
  await placeKings(match);
  await match.white.addInitScript(() => {
    let online = false;
    Object.defineProperty(navigator, 'onLine', { get: () => online });
    window.comeBack = () => { online = true; window.dispatchEvent(new Event('online')); };
  });
  await match.white.reload();
  await expect(match.white.locator('#turn-title')).toHaveText('Rejoining your match');
  await match.white.evaluate(() => window.comeBack());
  await expect(match.white.locator('#opponent-status')).toHaveText('Connected', { timeout: 20_000 });
  await expect(match.white.locator('#board .piece')).toHaveCount(2);
  await match.context.close();
});
