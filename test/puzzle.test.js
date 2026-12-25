import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKey, applyAction, getResult, legalActions } from '../src/rules.js';
import { decodePuzzlePosition, encodePuzzlePosition, forcedMate, forcesMate, lineThrough, solutionLine, winningActions } from '../src/puzzle.js';
import { mateOutlookAtDepth, movesAllowingMate } from '../src/training.js';

const positions = [
  { mate: 1, board: [6,5,0,0,8,0,2,7,0,1,0,0,0,0,4,0] },
  { mate: 2, board: [6,5,0,0,8,4,2,3,0,1,7,0,0,0,0,0] },
  { mate: 3, board: [6,5,0,0,8,4,2,3,1,0,0,0,0,0,0,7] },
  { mate: 4, board: [0,0,0,0,0,0,5,0,3,0,6,4,0,2,7,1] },
];

test('known tournament positions are classified by shortest forced mate', () => {
  for (const example of positions) {
    const position = decodePuzzlePosition({ b: example.board, t: 'w' });
    const result = forcedMate(position, 4);
    assert.equal(result?.moves, example.mate);
    assert.equal(forcedMate(position, example.mate - 1), null);
  }
});

test('every recorded solution line ends in checkmate for the solver', () => {
  const position = decodePuzzlePosition({ b: positions[3].board, t: 'w' });
  const mate = forcedMate(position, 4);
  for (const first of mate.actions) {
    let current = position;
    for (const action of solutionLine(position, first, mate.moves)) current = applyAction(current, action);
    assert.deepEqual(getResult(current), { type: 'win', winner: 'white', reason: 'checkmate' });
  }
});

test('puzzle position encoding preserves board, reserves, and side to move', () => {
  const position = decodePuzzlePosition({ b: positions[0].board, t: 'w' });
  const decoded = decodePuzzlePosition(encodePuzzlePosition(position));
  assert.deepEqual(decoded.board, position.board);
  assert.deepEqual(decoded.banks, position.banks);
  assert.equal(decoded.turn, position.turn);
});

test('a mate that is one move too deep is not claimed, and a finished game proves only its winner', () => {
  const mateInTwo = decodePuzzlePosition({ b: positions[1].board, t: 'w' });
  assert.equal(forcesMate(mateInTwo, 'white', 1), false);
  assert.equal(forcesMate(mateInTwo, 'white', 2), true);
  assert.equal(forcesMate(mateInTwo, 'black', 2), false);
  assert.deepEqual(winningActions(mateInTwo, 'black', 2), [], 'not their turn');
  assert.deepEqual(winningActions(mateInTwo, 'white', 0), []);
  const mateInOne = decodePuzzlePosition({ b: positions[0].board, t: 'w' });
  const mated = applyAction(mateInOne, forcedMate(mateInOne, 1).actions[0]);
  assert.equal(getResult(mated).reason, 'checkmate');
  assert.equal(forcesMate(mated, 'white', 0), true);
  assert.equal(forcesMate(mated, 'black', 4), false);
  assert.equal(mateOutlookAtDepth(mated, 2), null);
  assert.deepEqual(movesAllowingMate(mated, 2), []);
});

test('a solution takes exactly the promised number of the solver\'s moves', () => {
  for (const { mate, board } of positions) {
    const start = decodePuzzlePosition({ b: board, t: 'w' });
    for (const action of forcedMate(start, mate).actions) {
      // The defence holds out as long as it can: a mate in 3 that is over in 2 teaches the wrong thing.
      assert.equal(solutionLine(start, action, mate).length, mate * 2 - 1, `mate in ${mate}`);
    }
  }
});

test('any move that still mates in time has a line, and a slower one has none', () => {
  for (const { mate, board } of positions.slice(1)) {
    const start = decodePuzzlePosition({ b: board, t: 'w' });
    const winning = winningActions(start, 'white', mate).map(actionKey);
    for (const action of legalActions(start)) {
      const line = lineThrough(start, action, mate);
      assert.equal(line !== null, winning.includes(actionKey(action)), actionKey(action));
      assert.equal(lineThrough(start, action, mate - 1), null, 'not in fewer moves than the mate needs');
      if (!line) continue;
      assert.deepEqual(line[0], action);
      assert.equal(getResult(line.reduce(applyAction, start)).winner, 'white');
    }
  }
});
