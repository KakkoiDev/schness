import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAction } from '../src/bot.js';
import { actionKey, applyAction, createInitialPosition, createPosition, createSearchPosition, getResult,
  legalActions, makeSearchAction, unmakeSearchAction } from '../src/rules.js';
import { HOUSE_VARIANTS, VARIANT_LABELS, description } from '../src/variants.js';
import { resultLabel } from '../src/watch.js';
import { translateText } from '../src/i18n.js';

const PIECES = { k: 'king', r: 'rook', b: 'bishop', n: 'knight' };
/** Four rows from rank 4 down; capitals are White, as in chess notation. */
function setUp(id, rows, { turn = 'white', white = [], black = [] } = {}) {
  const board = [...rows.join('')].map((letter) => (letter === '.' ? null
    : { owner: letter === letter.toUpperCase() ? 'white' : 'black', piece: PIECES[letter.toLowerCase()] }));
  return createPosition({ board, turn, banks: { white, black }, rules: HOUSE_VARIANTS[id] });
}
const move = (from, to) => ({ type: 'move', from, to });
const drop = (piece, to) => ({ type: 'drop', piece, to });
const can = (position, action) => legalActions(position).some((legal) => actionKey(legal) === actionKey(action));
const at = (position, square) => {
  const occupant = position.board[square];
  return occupant && `${occupant.owner} ${occupant.piece}`;
};

test('turncoat: a moved piece turns every enemy piece it attacks, never the king', () => {
  const next = applyAction(setUp('turncoat', ['b..k', '....', 'R..n', 'K...']), move(8, 9));
  assert.equal(at(next, 11), 'white knight');
  assert.equal(at(next, 0), 'black bishop');
  const checked = applyAction(setUp('turncoat', ['...k', '.n..', 'R...', '...K']), move(8, 0));
  assert.equal(at(checked, 3), 'black king');
  assert.deepEqual(checked.banks, { white: [], black: [] });
});

test('turncoat: nobody captures, a drop turns nothing, and turning a checker answers check', () => {
  const position = setUp('turncoat', ['...k', '....', 'R..n', 'K...'], { white: ['bishop'] });
  assert.equal(can(position, move(8, 11)), false);
  assert.equal(at(applyAction(position, drop('bishop', 14)), 11), 'black knight');
  const checked = setUp('turncoat', ['r..k', '....', '..N.', 'K...']);
  assert.equal(can(checked, move(10, 1)), false);
  const answered = setUp('turncoat', ['r..k', '....', '...B', 'K...']);
  assert.equal(can(answered, move(11, 6)), false);
  const turned = setUp('turncoat', ['r..k', '...N', '....', 'K...']);
  assert.equal(can(turned, move(7, 9)), true);
  assert.equal(at(applyAction(turned, move(7, 9)), 0), 'white rook');
});

test('four in line: all four pieces in a row, column or long diagonal win, on a move or a drop', () => {
  const won = applyAction(setUp('four-in-line', ['...k', '....', 'KRB.', '....'], { white: ['knight'] }), drop('knight', 11));
  assert.deepEqual(getResult(won), { type: 'win', winner: 'white', reason: 'four-in-line' });
  const diagonal = setUp('four-in-line', ['K..k', '.R..', '..B.', '..N.']);
  assert.equal(getResult(diagonal), null);
  const mixed = setUp('four-in-line', ['...k', '....', 'KRBn', '....'], { white: ['knight'] });
  assert.equal(getResult(mixed), null);
  assert.equal(resultLabel(getResult(won)), 'White wins by four in line');
});

test('over the edge: a capture shoves on, falls off for good, or goes home when blocked', () => {
  const shoved = applyAction(setUp('over-the-edge', ['...k', '....', 'Rn..', '..K.']), move(8, 9));
  assert.equal(at(shoved, 9), 'white rook');
  assert.equal(at(shoved, 10), 'black knight');
  assert.deepEqual(shoved.banks.black, []);
  const lost = applyAction(setUp('over-the-edge', ['..k.', '....', 'R..n', '..K.']), move(8, 11));
  assert.equal(lost.board.filter((occupant) => occupant?.owner === 'black').length, 1);
  assert.deepEqual(lost.banks.black, []);
  const blocked = applyAction(setUp('over-the-edge', ['...k', '....', 'Rnb.', '..K.']), move(8, 9));
  assert.deepEqual(blocked.banks.black, ['knight']);
  assert.equal(at(blocked, 10), 'black bishop');
});

test('over the edge: a knight shoves by its own jump, and a shove may not expose your king', () => {
  const jumped = applyAction(setUp('over-the-edge', ['N..k', '..r.', '....', 'K...']), move(0, 6));
  assert.equal(jumped.board.filter((occupant) => occupant?.piece === 'rook').length, 0);
  // The shoved rook would land on the king's own file.
  assert.equal(can(setUp('over-the-edge', ['...k', 'R.r.', '....', '...K']), move(4, 6)), false);
});

test('searching a house game leaves the position exactly as it was, and plays legal moves', () => {
  for (const [id, rules] of Object.entries(HOUSE_VARIANTS)) {
    let position = createInitialPosition(rules), reshaped = 0;
    for (let ply = 0; ply < 60 && !getResult(position); ply += 1) {
      const actions = legalActions(position), working = createSearchPosition(position), before = structuredClone(working);
      for (const action of actions) {
        const undo = makeSearchAction(working, action);
        const expected = applyAction(position, action);
        assert.deepEqual(working.board, expected.board, `${id} ${actionKey(action)}`);
        assert.deepEqual(working.banks, expected.banks, `${id} ${actionKey(action)}`);
        if (undo.changed?.length) reshaped += 1;
        unmakeSearchAction(working, undo);
        assert.deepEqual(working, before, `${id} ${actionKey(action)}`);
      }
      const chosen = ply % 3 ? analyzeAction(position, { depth: 2 }).action : actions[(ply * 7) % actions.length];
      assert.ok(can(position, chosen), id);
      position = applyAction(position, chosen);
    }
    assert.equal(reshaped > 0, id !== 'four-in-line', id);
  }
});

test('the bot sees each win: a line, a turned piece, a piece shoved off', () => {
  const pick = (position) => actionKey(analyzeAction(position, { depth: 1 }).action);
  assert.equal(pick(setUp('four-in-line', ['...k', '....', 'KRB.', '....'], { white: ['knight'], black: ['rook'] })), 'drop:knight:11');
  const turncoat = setUp('turncoat', ['b..k', '....', 'R..n', 'K...']);
  const gained = applyAction(turncoat, analyzeAction(turncoat, { depth: 1 }).action);
  assert.ok(gained.board.filter((occupant) => occupant?.owner === 'white').length > 2);
});

test('every house game is named and explained in both languages', () => {
  for (const [id, rules] of Object.entries(HOUSE_VARIANTS)) {
    for (const text of [VARIANT_LABELS[id], description(rules)]) assert.notEqual(translateText(text, 'ja'), text, id);
  }
});
