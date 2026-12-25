import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/rules.js';
import { chooseAction } from '../src/bot.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { MIX_SWITCHES, VARIANT_LABELS, description, mixChoices, mixClash, mixId, variantName, variantRules } from '../src/variants.js';
import { translateText } from '../src/i18n.js';

const seeded = (s) => () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const MIXES = Object.entries(MIX_SWITCHES).reduce((so, [name, letters]) =>
  so.flatMap((chosen) => [chosen, ...Object.keys(letters).map((letter) => ({ ...chosen, [name]: letter }))]), [{}])
  .filter((chosen) => !mixClash(chosen));
const IDS = MIXES.map(mixId);

test('every combination of switches has one id, and the id gives the switches back', () => {
  assert.equal(MIXES.length, 630);
  assert.equal(new Set(IDS).size, 630);
  MIXES.forEach((chosen, i) => {
    assert.deepEqual(mixChoices(IDS[i]), chosen);
    assert.ok(variantRules(IDS[i]) && variantName(IDS[i]), IDS[i]);
  });
  for (const id of ['mix-', 'mix-k', 'mix-xk2', 'mix-2kk', 'mix-al', 'mix-2w', 'mix-constructor', 'mix']) assert.equal(variantRules(id), undefined, id);
});

test('a mix that already had a name plays by the same rules', () => {
  const same = MIXES.filter((_, i) => VARIANT_LABELS[IDS[i]]);
  assert.equal(same.length, 17);
  for (const chosen of same) {
    const { allowCheckingDrops = false, ...switches } = Object.assign({}, ...Object.entries(chosen).map(([name, letter]) => MIX_SWITCHES[name][letter]));
    assert.deepEqual(engineRules({ allowCheckingDrops, experiment: 'mix', ...switches }), engineRules(variantRules(mixId(chosen))), mixId(chosen));
  }
});

test('JavaScript and the deep engine play every mix alike', async () => {
  const engine = await deepEngine(), random = seeded(5), ends = {};
  for (const id of IDS.filter((x) => x.startsWith('mix-'))) {
    const rules = variantRules(id), seen = new Map(), keys = new Map();
    engine.newGame(engineRules(rules));
    for (let game = 0; game < 3; game++) {
      let p = R.createInitialPosition(rules);
      for (let ply = 0; ply < 40; ply++) {
        const result = R.getResult(p);
        if (result) { ends[result.reason] = (ends[result.reason] ?? 0) + 1; break; }
        const actions = R.legalActions(p);
        assert.deepEqual(engine.expand(p).map((x) => `${R.actionKey(x.action)} ${x.bytes}`).sort(),
          actions.map((a) => `${R.actionKey(a)} ${engine.normal(R.applyAction(p, a))}`).sort(), id);
        const key = R.positionKey(p), bytes = String(engine.normal(p));
        assert.equal(seen.get(key) ?? bytes, bytes, id);
        assert.equal(keys.get(bytes) ?? key, key, id);
        seen.set(key, bytes); keys.set(bytes, key);
        // The bot plays some, so that games come to their ends.
        p = R.applyAction(p, ply % 5 === 4 ? engine.think([p], 1000, 2).action : actions[Math.floor(random() * actions.length)]);
      }
    }
  }
  for (const reason of ['checkmate', 'crossing', 'four-in-line']) assert.ok(ends[reason] > 20, `${reason}: ${ends[reason]}`);
});

test('the search takes back what it tries, under every mix', () => {
  const random = seeded(9);
  for (const id of IDS.filter((_, i) => i % 7 === 0)) {
    let p = R.createInitialPosition(variantRules(id));
    for (let ply = 0; ply < 14 && !R.getResult(p); ply++) {
      const actions = R.legalActions(p), search = R.createSearchPosition(p), before = JSON.stringify(search);
      for (const action of actions) R.unmakeSearchAction(search, R.makeSearchAction(search, action));
      assert.equal(JSON.stringify(search), before, id);
      p = R.applyAction(p, actions[Math.floor(random() * actions.length)]);
    }
  }
});

test('the JavaScript bot can play a mix when the engine does not load', () => {
  for (const id of ['mix-dkcx', 'mix-sxl', 'mix-tma', 'mix-gw']) {
    let p = R.createInitialPosition(variantRules(id));
    for (let ply = 0; ply < 12 && !R.getResult(p); ply++) p = R.applyAction(p, chooseAction(p, { depth: 2 }));
  }
});

const at = (id, squares, extra = {}) => {
  const board = Array(16).fill(null);
  for (const [square, code] of Object.entries(squares)) board[square] = R.occupantOf(code[0] === 'w' ? 'white' : 'black', { K: 'king', R: 'rook', B: 'bishop', N: 'knight' }[code[1]]);
  const start = R.createInitialPosition(variantRules(id));
  return R.createPosition({ ...start, phase: 'play', board, banks: { white: [], black: [] }, ...extra, research: { ...start.research, ...extra.research } });
};

test('a king on the far row wins, and draws can go to Black', () => {
  const near = at('mix-x', { 4: 'wK', 14: 'bK', 7: 'wR' });
  assert.deepEqual(R.getResult(R.applyAction(near, { type: 'move', from: 4, to: 0 })), { type: 'win', winner: 'white', reason: 'crossing' });
  const stuck = { 0: 'bK', 6: 'wR', 9: 'wR', 15: 'wK' };
  assert.deepEqual(R.getResult(at('mix-g'.replace('g', 'gw'), stuck, { turn: 'black' })), { type: 'win', winner: 'black', reason: 'stalemate' });
  assert.deepEqual(R.getResult(at('canonical', stuck, { turn: 'black' })), { type: 'draw', reason: 'stalemate' });
});

test('two different pieces: the one that acted rests until the next turn', () => {
  const p = at('mix-dk', { 13: 'wK', 12: 'wR', 2: 'bK' }, { research: { more: 1 } });
  const next = R.applyAction(p, { type: 'move', from: 12, to: 8 });
  assert.equal(next.turn, 'white');
  assert.ok(R.legalActions(next).length && R.legalActions(next).every((a) => a.from !== 8));
  assert.equal(R.applyAction(next, R.legalActions(next)[0]).research.acted, undefined);
});

test('the rules of a mix are whole sentences, in both languages', () => {
  for (const id of IDS.filter((x) => x.startsWith('mix-'))) {
    const text = description(variantRules(id)), japanese = translateText(text, 'ja');
    assert.ok(!/undefined|true|false/.test(text), text);
    assert.ok(!/[a-z]{3}/i.test(japanese), `${text} → ${japanese}`);
  }
});

test('a mix can be linked, saved, and named in both languages', async () => {
  const { qrMatrix } = await import('../src/qr.js');
  const { gameRoute, gameUrl } = await import('../src/navigation.js');
  const { checkGame } = await import('../src/saved-games.js');
  const ID = '00000000-0000-4000-8000-000000000001';
  for (const id of IDS.filter((_, i) => i % 9 === 0)) {
    const url = gameUrl('https://deploy-preview-127--schness.netlify.app/', 'online', ID, id, '10+0');
    assert.ok(qrMatrix(url), id);
    assert.equal(gameRoute(new URL(url).search).variant, id);
    assert.equal(checkGame({ v: 1, variant: id, actions: [] }).variant, id);
  }
  for (const id of IDS) assert.ok(!/[a-z]{3}/i.test(translateText(variantName(id), 'ja')), variantName(id));
});
