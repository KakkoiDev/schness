import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, KING, ROOK, WHITE } from '../src/rules.js';
import { boardInventory, buildEditedPosition, controllerSearch, putEditorPiece } from '../src/arena.js';
import { DEFAULT_VARIANT, variantRules } from '../src/variants.js';

test('two configurable seats map human to no search and bots to their strength', () => {
  assert.equal(controllerSearch('human'), null);
  assert.deepEqual(controllerSearch('learning'), { depth: 2, repetitionAversion: false });
  assert.deepEqual(controllerSearch('sharp'), { depth: 4, repetitionAversion: true });
});

test('the editor moves an owned piece instead of cloning it', () => {
  let board = Array(16).fill(null);
  board = putEditorPiece(board, 12, { owner: WHITE, piece: KING });
  board = putEditorPiece(board, 13, { owner: WHITE, piece: KING });
  assert.equal(board[12], null);
  assert.deepEqual(board[13], { owner: WHITE, piece: KING });
});

test('pieces omitted from an edited board return to their own reserve', () => {
  const board = Array(16).fill(null);
  board[12] = { owner: WHITE, piece: KING };
  board[0] = { owner: BLACK, piece: KING };
  board[9] = { owner: WHITE, piece: ROOK };
  const banks = boardInventory(board);
  assert.ok(!banks[WHITE].includes(ROOK));
  assert.ok(banks[BLACK].includes(ROOK));
  const position = buildEditedPosition(board, WHITE);
  assert.equal(position.repetitions[Object.keys(position.repetitions)[0]], 1);
});

test('the editor rejects incomplete or impossible side-to-move positions', () => {
  const board = Array(16).fill(null);
  board[12] = { owner: WHITE, piece: KING };
  assert.throws(() => buildEditedPosition(board, WHITE), /Black needs one king/);
  board[0] = { owner: BLACK, piece: KING };
  board[4] = { owner: WHITE, piece: ROOK };
  assert.throws(() => buildEditedPosition(board, WHITE), /Black is in check, so Black must move/);
});

test('the editor refuses a board of the wrong size, a doubled piece and two kings', () => {
  const board = Array(16).fill(null);
  board[12] = { owner: 'white', piece: 'king' };
  board[3] = { owner: 'black', piece: 'king' };
  assert.throws(() => buildEditedPosition(board.slice(1), 'white'), /16 squares/);
  assert.throws(() => buildEditedPosition(null, 'white'), /16 squares/);
  const doubled = [...board];
  doubled[13] = doubled[14] = { owner: 'white', piece: 'knight' };
  assert.throws(() => buildEditedPosition(doubled, 'white'), /have only one knight/);
  assert.equal(putEditorPiece(board, 0, null).length, 16);
});

test('a drawn board that is already won cannot be started', () => {
  const rules = variantRules(DEFAULT_VARIANT), board = Array(16).fill(null);
  board[0] = { owner: 'white', piece: 'king' };
  board[7] = { owner: 'black', piece: 'king' };
  for (const turn of ['white', 'black']) assert.throws(() => buildEditedPosition(board, turn, rules), /already decided/);
  assert.equal(buildEditedPosition(board, 'white', variantRules('double-time')).turn, 'white');
});
