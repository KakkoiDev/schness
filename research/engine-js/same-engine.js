import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../../src/rules.js';
import {decodeMove, deepEngine, engineRules} from '../../src/deep-engine.js';
import {VARIANT_IDS, variantRules} from '../../src/variants.js';
import * as P from './position.js';
import * as search from './search.js';

const seeded = (s) => () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const wasm = await deepEngine();
const start = (codes) => { wasm.newGame(codes); search.newGame(codes); };
function expand(position) {
  P.load(position);
  return Array.from({length: P.legal(0)}, (_, i) => { P.play(0, P.moves[i], 1); return {action: decodeMove(P.moves[i]), bytes: P.dump(1)}; });
}
/** A random game, as the list of its positions; the last may be won. */
function game(rules, random, length) {
  const line = [R.createInitialPosition(rules)];
  while (line.length <= length && !R.getResult(line.at(-1))) {
    const actions = R.legalActions(line.at(-1));
    line.push(R.applyAction(line.at(-1), actions[Math.floor(random() * actions.length)]));
  }
  return line;
}

for (const id of VARIANT_IDS) test(`the JavaScript port has the rules of the app and of WebAssembly: ${id}`, () => {
  const rules = variantRules(id), random = seeded(7);
  start(engineRules(rules));
  let compared = 0;
  for (let i = 0; i < 5; i++) for (const p of game(rules, random, 50)) {
    if (R.getResult(p)) break;
    const found = expand(p);
    assert.deepEqual(found, wasm.expand(p), 'same actions, in the same order, to the same positions');
    const app = R.legalActions(p).map((a) => { P.load(R.applyAction(p, a)); return `${R.actionKey(a)} ${P.dump(0)}`; });
    assert.deepEqual(found.map((x) => `${R.actionKey(x.action)} ${x.bytes}`).sort(), app.sort());
    compared++;
  }
  assert.ok(compared > 40, `only ${compared} positions compared`);
});

/** Everything `think` answers: action, score, depth, and how many positions it looked at. */
function sameSearch(line, codes, depth) {
  start(codes);
  const answer = search.think(line, 1e9, depth);
  assert.deepEqual(answer, wasm.think(line, 1e9, depth));
  return answer.nodes;
}
test('it searches the same tree as WebAssembly on every ruleset: same score, action and number of positions', () => {
  const random = seeded(5);
  let nodes = 0;
  for (const id of VARIANT_IDS) for (const length of [2, 8, 14, 30]) {
    const rules = variantRules(id), line = game(rules, random, length);
    if (!R.getResult(line.at(-1))) nodes += sameSearch(line, engineRules(rules), 6);
  }
  assert.ok(nodes > 2e6, `only ${nodes} positions searched`);
});
test('and with any combination of switches, named or not', () => {
  const random = seeded(9);
  for (let i = 0; i < 120; i++) {
    const pick = (n) => Math.floor(random() * n), line = game(variantRules('canonical'), random, 4 + pick(12));
    if (R.getResult(line.at(-1))) continue;
    // Different pieces a turn and drop limits share the engine's memory, so they do not go together.
    const flags = pick(8192), limits = flags & 4096 ? 0 : 1 << pick(17) | 1 << pick(17);
    sameSearch(line, {capture: pick(5), flags: flags & 64 && flags & 4096 ? flags & ~64 : flags, tempo: pick(4), limits, capacity: 3 + pick(4)}, 5);
  }
});
