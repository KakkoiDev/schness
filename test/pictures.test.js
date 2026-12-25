import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, WHITE, getResult, isInCheck } from '../src/rules.js';
import { EXAMPLES, SHOVES, playExample, shovePosition } from '../src/pictures.js';
import { VARIANT_FAMILIES } from '../src/variant-catalog.js';

test('every game has an example, and its picture shows the rule it is there for', () => {
  assert.deepEqual(Object.keys(EXAMPLES).sort(), [...VARIANT_FAMILIES[0].ids].sort());
  const after = (id) => playExample(id).after;
  for (const id of Object.keys(EXAMPLES)) assert.equal(isInCheck(playExample(id).before, WHITE), false, `${id} starts in check`);
  assert.equal(getResult(after('mix-dkcx')).reason, 'crossing');
  assert.equal(after('double-time').turn, BLACK, 'both actions were played');
  assert.deepEqual(after('double-time').board[9], { owner: WHITE, piece: 'bishop' });
  assert.deepEqual([...after('double-time').banks[WHITE]].sort(), ['bishop', 'knight'], 'White keeps the captured bishop');
  assert.equal(after('turncoat').board.filter((piece) => piece?.owner === WHITE).length > 2, true, 'an attacked piece joined White');
  assert.equal(getResult(after('four-in-line')).winner, WHITE);
  const pieces = ({ board, banks }) => board.filter(Boolean).length + banks[WHITE].length + banks[BLACK].length;
  assert.equal(pieces(after('over-the-edge')), pieces(playExample('over-the-edge').before) - 1, 'the shoved piece is gone');
  assert.ok(after('canonical').banks[BLACK].includes('rook'), 'the captured rook went home');
});

test('the pictured shoves are what the rules do', async () => {
  const { shoved } = await import('../src/history.js');
  const { applyAction, legalActions } = await import('../src/rules.js');
  for (const shove of SHOVES) {
    const before = shovePosition(shove), [from, to] = shove.move;
    const action = legalActions(before).find((each) => each.from === from && each.to === to);
    assert.ok(action, shove.words);
    assert.deepEqual(shoved(before, action, applyAction(before, action)), { ...before.board[to], to: shove.to });
  }
});

test('a knight always shoves a piece off the board, as the rules text says', async () => {
  const { shoved } = await import('../src/history.js');
  const { applyAction, createPosition, legalActions } = await import('../src/rules.js');
  let taken = 0;
  for (let from = 0; from < 16; from += 1) for (let to = 0; to < 16; to += 1) {
    const rows = Math.abs((from >> 2) - (to >> 2)), columns = Math.abs(from % 4 - to % 4);
    if (rows * columns !== 2) continue;
    const free = [...Array(16).keys()].filter((square) => square !== from && square !== to);
    const ends = free.flatMap((white) => free.map((black) => {
      const board = Array(16).fill(null);
      board[from] = { owner: 'white', piece: 'knight' }; board[to] = { owner: 'black', piece: 'rook' };
      board[white] = { owner: 'white', piece: 'king' }; board[black] = { owner: 'black', piece: 'king' };
      const before = createPosition({ ...shovePosition(SHOVES[0]), board }), action = { type: 'move', from, to };
      return white !== black && legalActions(before).some((each) => each.from === from && each.to === to)
        ? shoved(before, action, applyAction(before, action)).to : null;
    })).filter((end) => end !== null);
    assert.deepEqual([...new Set(ends)], ['gone'], `${from} to ${to}`);
    taken += 1;
  }
  assert.equal(taken, 48, 'every knight move on the board');
});
