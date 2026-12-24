import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, WHITE, applyAction, legalActions } from '../src/rules.js';
import { lessonPosition, tutorialHighlights } from '../src/tutorial.js';

test('every tutorial opens as a legal position with White able to act', () => {
  for (const lesson of ['kings', 'deploy', 'capture']) {
    const position = lessonPosition(lesson);
    assert.equal(position.turn, WHITE);
    assert.ok(legalActions(position).length > 0, lesson);
  }
});

test('king tutorial marks every legal home-row square like the real game', () => {
  const position = lessonPosition('kings');
  const { targets, placements } = tutorialHighlights(position);
  assert.deepEqual([...targets], [12, 13, 14, 15]);
  assert.deepEqual([...placements], [12, 13, 14, 15]);
});

test('the capture tutorial gives the piece to its captor, with an action left to deploy it', () => {
  const position = lessonPosition('capture');
  const capture = legalActions(position).find((action) => action.type === 'move' && action.from === 9 && action.to === 5);
  assert.ok(capture);
  const after = applyAction(position, capture);
  assert.ok(after.banks[WHITE].includes('knight'));
  assert.equal(after.turn, WHITE);
  assert.ok(legalActions(after).some((action) => action.type === 'drop' && action.piece === 'knight'));
  assert.equal(after.board[5].owner, WHITE);
  assert.equal(after.board[5].piece, 'rook');
});
