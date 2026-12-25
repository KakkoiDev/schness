import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyzeAction } from '../src/bot.js';
import { actionKey, applyAction, createInitialPosition, getResult, legalActions, positionKey } from '../src/rules.js';
import { DOUBLE_VARIANTS, HOUSE_VARIANTS, VARIANTS } from '../src/variants.js';
import { loadWasmBot } from '../src/wasm-bot.js';

const bot = await loadWasmBot(new Uint8Array(await readFile(new URL('../assets/bot.wasm', import.meta.url))));

/** Repeatable games that keep near old positions, so repetitions are reached. */
function samplePositions(games) {
  let seed = 7;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const positions = [];
  for (let game = 0; game < games; game += 1) {
    let position = createInitialPosition({ allowCheckingDrops: game % 3 === 2 });
    for (let ply = 0; ply < 60 && !getResult(position); ply += 1) {
      positions.push(position);
      const actions = legalActions(position);
      const pool = random() < 0.35 ? actions.slice(-6) : actions;
      position = applyAction(position, pool[Math.floor(random() * pool.length)]);
    }
  }
  return positions;
}

test('the WebAssembly bot plays the JavaScript bot\'s exact move and score', () => {
  const positions = samplePositions(40);
  for (const [depth, repetitionAversion, every] of [[1, false, 4], [2, false, 7], [3, true, 29], [4, true, 151]]) {
    let compared = 0;
    for (let index = 0; index < positions.length; index += every) {
      const expected = analyzeAction(positions[index], { depth, repetitionAversion });
      const actual = bot.choose(positions[index], { depth, repetitionAversion });
      const where = `depth ${depth}, ${positionKey(positions[index])}`;
      assert.equal(actionKey(actual.action), actionKey(expected.action), where);
      assert.equal(actual.score, expected.score, where);
      compared += 1;
    }
    assert.ok(compared >= 8, `only ${compared} positions at depth ${depth}`);
  }
});

test('it declines what it does not implement, so the JavaScript search answers', () => {
  for (const [id, rules] of Object.entries({ ...VARIANTS, ...HOUSE_VARIANTS, ...DOUBLE_VARIANTS })) {
    const answer = bot.choose(createInitialPosition(rules), { depth: 2 });
    assert.equal(answer === null, Boolean(rules.experiment), id);
  }
  const start = createInitialPosition();
  assert.equal(bot.choose(start, {}), null);
  assert.equal(bot.choose(start, { depth: 9 }), null);
  const crowded = { ...start, banks: { ...start.banks, white: ['rook', 'rook'] } };
  assert.equal(bot.choose(crowded, { depth: 2 }), null);
});
