import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { applyAction, createInitialPosition, getResult, legalActions, positionKey } from '../src/rules.js';
import { decodeAction } from '../src/library.js';
import { decodePuzzlePosition, encodePuzzlePosition, forcedMate } from '../src/puzzle.js';
import { slidePosition, viewKey } from '../src/puzzle-view.js';
import { collectionFile } from '../src/variant-catalog.js';
import { DEFAULT_VARIANT, variantRules } from '../src/variants.js';

const read = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
const tested = [];
for (const [name, variant, unchecked] of [['standard', 'mix-dkcx', 0], ['double-time', 'double-time', 754]]) {
  const library = await read(`${name}-games`), corpus = await read(`${name}-puzzles`);
  const rules = variantRules(variant);
  tested.push(variant);


  function replay(game) {
    const line = [createInitialPosition(rules)];
    for (const encoded of game.actions) line.push(applyAction(line.at(-1), decodeAction(encoded)));
    return line;
  }
  const lines = new Map(library.games.map((game) => [game.id, replay(game)]));

  test(`every ${variant} game replays to the result it is listed under`, () => {
    assert.equal(library.games.length, library.uniqueGames);
    assert.equal(new Set(library.games.map(({ actions }) => JSON.stringify(actions))).size, library.uniqueGames);
    for (const { id, result, plies } of library.games) {
      assert.equal(lines.get(id).length - 1, plies);
      assert.equal(getResult(lines.get(id).at(-1)).winner[0], result, `game ${id}`);
    }
  });

  test(`every ${variant} puzzle comes from its game, and each solution mates in the stated actions`, () => {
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

  test(`no ${variant} puzzle is another one seen from a different side`, () => {
    // The first Double time puzzles were gathered before views existed.
    const names = new Set(corpus.puzzles.slice(0, unchecked).map(({ position }) => viewKey(position))), added = corpus.puzzles.slice(unchecked);
    assert.ok(added.length > 1000);
    for (const { id, position } of added) {
      assert.ok(!names.has(viewKey(position)), `puzzle ${id}`);
      names.add(viewKey(position));
    }
  });

  // Proving a mate in 5 or 6 takes up to half a minute, so those rest on the script that found them and on their solutions above.
  test(`a sample of ${variant} puzzles has no faster mate`, () => {
    for (const { id, mate, position } of corpus.puzzles.filter(({ mate }, index) => index % 60 === 0 && mate < 5)) {
      assert.equal(forcedMate(decodePuzzlePosition(position, rules), mate)?.moves, mate, `puzzle ${id}`);
    }
  });

  if (rules.crossing) test('no puzzle asks for mate where the king could cross at once', () => {
    for (const { id, position, solutions } of corpus.puzzles) {
      let current = decodePuzzlePosition(position, rules);
      const solver = current.turn;
      for (const encoded of solutions[0]) {
        if (current.turn === solver) for (const action of legalActions(current)) {
          assert.notEqual(getResult(applyAction(current, action))?.reason, 'crossing', `puzzle ${id}`);
        }
        current = applyAction(current, decodeAction(encoded));
      }
    }
  });
}

test('the game a player gets without choosing has its own games and puzzles', async () => {
  for (const kind of ['games', 'puzzles']) {
    const file = collectionFile(DEFAULT_VARIANT, kind);
    assert.match(file, /standard-/);
    assert.ok(tested.includes(DEFAULT_VARIANT), 'and the tests above replay them');
  }
});
