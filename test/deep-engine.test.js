import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as R from '../src/rules.js';
import {decodePuzzlePosition, lineThrough} from '../src/puzzle.js';
import {deepEngine, engineRules} from '../src/deep-engine.js';
import {VARIANT_IDS, variantRules} from '../src/variants.js';

const seeded = (s) => () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

for (const id of VARIANT_IDS) {
  test(`deep engine has the same legal actions and resulting positions as JavaScript: ${id}`, async () => {
    const engine = await deepEngine(), rules = variantRules(id), random = seeded(7);
    engine.newGame(engineRules(rules));
    let compared = 0;
    const seen = new Map(), keys = new Map();
    for (let game = 0; game < 25; game++) {
      let p = R.createInitialPosition(rules);
      for (let ply = 0; ply < 60 && !R.getResult(p); ply++) {
        const actions = R.legalActions(p);
        const expected = actions.map((a) => `${R.actionKey(a)} ${engine.normal(R.applyAction(p, a))}`).sort();
        assert.deepEqual(engine.expand(p).map((x) => `${R.actionKey(x.action)} ${x.bytes}`).sort(), expected);
        // Both must agree on what counts as the same position, or repetitions differ.
        const key = R.positionKey(p), bytes = String(engine.normal(p));
        assert.equal(seen.get(key) ?? bytes, bytes);
        assert.equal(keys.get(bytes) ?? key, key);
        seen.set(key, bytes);
        keys.set(bytes, key);
        compared++;
        p = R.applyAction(p, actions[Math.floor(random() * actions.length)]);
      }
    }
    assert.ok(compared > 150, `only ${compared} positions compared`);
  });
}

test('the deep engine finds a mate that needs both Double time actions, and a mate in one', async () => {
  const engine = await deepEngine();
  for (const [id, plan] of [['double-time', 2], ['canonical', 1]]) {
    const rules = variantRules(id);
    const board = [...(plan === 2 ? '...k.Rn.......K.' : 'k......RK.......')].map((c) => c === '.' ? null
      : {owner: c < 'a' ? 'white' : 'black', piece: {k: 'king', r: 'rook', n: 'knight'}[c.toLowerCase()]});
    let p = {...R.createInitialPosition(rules), phase: 'play', board, turn: 'white',
      banks: plan === 2 ? {white: ['bishop', 'rook', 'bishop'], black: ['knight']} : {white: [], black: []}};
    if (plan === 2) p = {...p, research: {...p.research, more: 1}};
    engine.newGame(engineRules(rules));
    const line = [p];
    for (let action = 0; action < plan; action++) line.push(R.applyAction(line.at(-1), engine.think(line, 300).action));
    assert.equal(R.getResult(line.at(-1))?.reason, 'checkmate', id);
  }
});

test('Deep is a level of the arena, and its rules decline what the engine cannot play', async () => {
  const {controllerSearch, normalizeController} = await import('../src/arena.js');
  assert.equal(normalizeController('deep'), 'deep');
  assert.deepEqual(controllerSearch('deep'), {...controllerSearch('sharp'), deepMillis: 1000});
  assert.equal(controllerSearch('sharp').deepMillis, undefined);
  assert.deepEqual(controllerSearch('level 7'), {depth: 4, repetitionAversion: false, deepMillis: 10000, deepDepth: 7});
  assert.equal(engineRules({allowCheckingDrops: true, experiment: 'not-invented-yet'}), null);
  for (const id of VARIANT_IDS) assert.ok(engineRules(variantRules(id)), id);
});

test('a level searches exactly as many actions ahead as its number, and repeats itself', async () => {
  const engine = await deepEngine(), random = seeded(3);
  let p = R.createInitialPosition(variantRules('canonical'));
  for (let i = 0; i < 6; i++) { const all = R.legalActions(p); p = R.applyAction(p, all[Math.floor(random() * all.length)]); }
  const ask = (level) => { engine.newGame(engineRules(p.rules)); return engine.think([p], 10_000, level); };
  for (const level of [1, 2, 3, 4, 5, 6]) {
    const first = ask(level);
    assert.equal(first.completedDepth, level);
    assert.deepEqual(ask(level), first);
  }
});

test('the engine proves the same mates as JavaScript, and its line mates in time', async () => {
  const engine = await deepEngine();
  for (const [name, id] of [['standard-', 'mix-dkcx'], ['double-time-', 'double-time'], ['', 'canonical']]) {
    const rules = variantRules(id), {puzzles} = JSON.parse(await readFile(new URL(`../data/${name}puzzles.json`, import.meta.url), 'utf8'));
    engine.newGame(engineRules(rules));
    let mates = 0;
    const short = puzzles.filter(({mate}) => mate <= 3);
    for (let index = 0; index < 150; index++) {
      const {position, mate} = short[index * 41 % short.length], start = decodePuzzlePosition(position, rules);
      const actions = R.legalActions(start), action = actions[index * 7 % actions.length];
      const line = engine.lineThrough(start, action, mate);
      assert.equal(Boolean(line), Boolean(lineThrough(start, action, mate)), `${id} ${index}`);
      if (!line) continue;
      mates++;
      let current = start, own = 0;
      for (const step of line) { own += current.turn === start.turn; current = R.applyAction(current, step); }
      assert.deepEqual([R.getResult(current).reason, R.getResult(current).winner], ['checkmate', start.turn]);
      assert.ok(own <= mate);
    }
    assert.ok(mates > 5, `${id}: only ${mates} mates`);
  }
});
