import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, WHITE, getResult, isInCheck } from '../src/rules.js';
import { EXAMPLES, playExample } from '../src/pictures.js';
import { VARIANT_FAMILIES } from '../src/variant-catalog.js';

test('every game has an example, and its picture shows the rule it is there for', () => {
  assert.deepEqual(Object.keys(EXAMPLES).sort(), [...VARIANT_FAMILIES[0].ids].sort());
  const after = (id) => playExample(id).after;
  for (const id of Object.keys(EXAMPLES)) assert.equal(isInCheck(playExample(id).before, WHITE), false, `${id} starts in check`);
  assert.equal(after('double-time').turn, BLACK, 'both actions were played');
  assert.deepEqual(after('double-time').board[9], { owner: WHITE, piece: 'bishop' });
  assert.deepEqual([...after('double-time').banks[WHITE]].sort(), ['bishop', 'knight'], 'White keeps the captured bishop');
  assert.equal(after('turncoat').board.filter((piece) => piece?.owner === WHITE).length > 2, true, 'an attacked piece joined White');
  assert.equal(getResult(after('four-in-line')).winner, WHITE);
  const pieces = ({ board, banks }) => board.filter(Boolean).length + banks[WHITE].length + banks[BLACK].length;
  assert.equal(pieces(after('over-the-edge')), pieces(playExample('over-the-edge').before) - 1, 'the shoved piece is gone');
  assert.ok(after('canonical').banks[BLACK].includes('rook'), 'the captured rook went home');
});
