import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyAction, createInitialPosition, getResult, positionKey } from '../src/rules.js';
import { decodeAction } from '../src/library.js';
import { decodePuzzlePosition, encodePuzzlePosition, forcedMate } from '../src/puzzle.js';
import { slidePosition, viewKey } from '../src/puzzle-view.js';
import { variantRules } from '../src/variants.js';

const read = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const library = await read('double-time-games'), corpus = await read('double-time-puzzles');
const rules = variantRules('double-time');

function replay(game) {
  const line = [createInitialPosition(rules)];
  for (const encoded of game.actions) line.push(applyAction(line.at(-1), decodeAction(encoded)));
  return line;
}
const lines = new Map(library.games.map((game) => [game.id, replay(game)]));

test('every Double time game replays to the result it is listed under', () => {
  assert.equal(library.games.length, library.uniqueGames);
  assert.equal(new Set(library.games.map(({ actions }) => JSON.stringify(actions))).size, library.uniqueGames);
  for (const { id, result, plies } of library.games) {
    assert.equal(lines.get(id).length - 1, plies);
    assert.equal(getResult(lines.get(id).at(-1)).winner[0], result, `game ${id}`);
  }
});

test('every Double time puzzle comes from its game, and each solution mates in the stated actions', () => {
  for (const { id, mate, position, solutions, sources, slid } of corpus.puzzles) {
    const start = decodePuzzlePosition(position, rules);
    for (const [game, ply] of sources) {
      const played = lines.get(game)[ply];
      if (slid) assert.deepEqual(slidePosition(encodePuzzlePosition(played), ...slid).b, position.b, `puzzle ${id}`);
      else assert.equal(positionKey(played), positionKey(start), `puzzle ${id}`);
    }
    for (const solution of solutions) {
      let current = start, own = 0;
      for (const encoded of solution) {
        if (current.turn === start.turn) own += 1;
        current = applyAction(current, decodeAction(encoded));
      }
      assert.equal(getResult(current).winner, start.turn, `puzzle ${id}`);
      assert.equal(own, mate, `puzzle ${id}`);
    }
  }
});

test('no added puzzle is another one seen from a different side', () => {
  const added = corpus.puzzles.slice(754), names = new Set(corpus.puzzles.slice(0, 754).map(({ position }) => viewKey(position)));
  assert.ok(added.length > 1000);
  for (const { id, position } of added) {
    assert.ok(!names.has(viewKey(position)), `puzzle ${id}`);
    names.add(viewKey(position));
  }
});

// Proving a mate in 5 or 6 takes up to half a minute, so those rest on the script that found them and on their solutions above.
test('a sample of Double time puzzles has no faster mate', () => {
  for (const { id, mate, position } of corpus.puzzles.filter(({ mate }, index) => index % 60 === 0 && mate < 5)) {
    assert.equal(forcedMate(decodePuzzlePosition(position, rules), mate)?.moves, mate, `puzzle ${id}`);
  }
});
