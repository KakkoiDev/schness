import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { actionKey, applyAction, getResult, legalActions, opponent } from '../src/rules.js';
import { decodeAction, encodeAction } from '../src/library.js';
import { decodePuzzlePosition } from '../src/puzzle.js';
import { VIEWS, slidePosition, viewKey, viewPuzzle, viewsFor } from '../src/puzzle-view.js';
import { variantRules } from '../src/variants.js';

const SETS = [['standard-puzzles', 'mix-dkcx'], ['double-time-puzzles', 'double-time'], ['puzzles', 'canonical']];
const load = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8')).puzzles;
const sample = (puzzles) => puzzles.filter((_, index) => index % 40 === 0);

test('a puzzle has sixteen views: four turns, each mirrored or not, in either colour', async () => {
  assert.equal(VIEWS.length, 16);
  const [puzzle] = (await load('double-time-puzzles')).filter(({ position }) => new Set(position.b).size > 4);
  assert.equal(new Set(VIEWS.map((view) => JSON.stringify(viewPuzzle(puzzle, view).position))).size, 16);
  assert.deepEqual(viewPuzzle(puzzle, VIEWS[0]), puzzle, 'the first view is the puzzle as recorded');
});

for (const [name, variant] of SETS) {
  test(`every view of a ${variant} puzzle allows the same actions, seen from its side`, async () => {
    const rules = variantRules(variant);
    for (const puzzle of sample(await load(name))) {
      const legal = legalActions(decodePuzzlePosition(puzzle.position, rules)).map(encodeAction);
      for (const view of viewsFor(rules)) {
        const seen = viewPuzzle({ ...puzzle, solutions: [legal] }, view);
        const position = decodePuzzlePosition(seen.position, rules);
        assert.deepEqual(legalActions(position).map(actionKey).sort(), seen.solutions[0].map(decodeAction).map(actionKey).sort());
      }
    }
  });

  test(`every solution of a ${variant} puzzle still mates in every view`, async () => {
    const rules = variantRules(variant);
    for (const puzzle of sample(await load(name))) {
      for (const view of viewsFor(rules)) {
        const { position, solutions } = viewPuzzle(puzzle, view), start = decodePuzzlePosition(position, rules);
        for (const line of solutions) {
          const result = getResult(line.map(decodeAction).reduce(applyAction, start));
          assert.equal(result?.reason, 'checkmate');
          assert.equal(result.winner, start.turn);
        }
        const original = decodePuzzlePosition(puzzle.position, rules).turn;
        assert.equal(start.turn, view.swap ? opponent(original) : original);
      }
    }
  });
}

test('a game won by crossing is seen from four sides, each with forward still forward', () => {
  assert.equal(viewsFor(variantRules('double-time')).length, 16);
  const views = viewsFor(variantRules('mix-dkcx'));
  assert.equal(views.length, 4);
  const position = { b: [...Array(12).fill(0), 1, 0, 0, 0], t: 'w' };
  for (const view of views) assert.equal(viewPuzzle({ position, solutions: [] }, view).position.b.findIndex(Boolean) >> 2, view.swap ? 0 : 3);
});

test('a slide moves every piece by the same step, or is refused at the edge', () => {
  const position = { b: [0, 5, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0], t: 'w', r: [3] };
  assert.deepEqual(slidePosition(position, 1, 1), { ...position, b: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 2, 0, 0, 0, 0] });
  assert.equal(slidePosition(position, 0, 2), null);
  assert.equal(slidePosition(position, -1, 0), null);
});

test('every view of a puzzle has one name, and a slide has another', async () => {
  for (const { position, solutions } of sample(await load('double-time-puzzles'))) {
    const names = VIEWS.map((view) => viewKey(viewPuzzle({ position, solutions }, view).position));
    assert.equal(new Set(names).size, 1);
  }
  const position = { b: [1, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0], t: 'w' };
  assert.notEqual(viewKey(slidePosition(position, 1, 0)), viewKey(position));
});
