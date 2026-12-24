import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLACK, KING, KNIGHT, WHITE,
  actionKey, applyAction, createInitialPosition, createPosition, getResult, legalActions, positionKey,
} from '../src/rules.js';
import { recordAction } from '../src/history.js';
import { applyActionMessage, makeActionMessage, missedDefence, outcomeSummary } from '../src/game-message.js';
import { squareName } from '../src/notation.js';

function game() {
  const board = Array(16).fill(null);
  board[15] = { owner: WHITE, piece: KING };
  board[0] = { owner: BLACK, piece: KING };
  return createPosition({ board, banks: { [WHITE]: [KNIGHT], [BLACK]: [] }, turn: WHITE });
}

test('a legal action message reproduces the same position on a peer', () => {
  const position = game();
  const message = makeActionMessage(position, { type: 'drop', piece: KNIGHT, to: 10 });
  const next = applyActionMessage(position, message);
  assert.equal(message.before, positionKey(position));
  assert.equal(message.after, positionKey(next));
  assert.deepEqual(next.board[10], { owner: WHITE, piece: KNIGHT });
});

test('malformed, illegal, stale, and forged messages are rejected', () => {
  const position = game();
  assert.throws(() => applyActionMessage(position, null), /Malformed/);
  assert.throws(() => makeActionMessage(position, { type: 'drop', piece: KNIGHT, to: 6 }), /illegal/);
  const valid = makeActionMessage(position, { type: 'drop', piece: KNIGHT, to: 10 });
  assert.throws(() => applyActionMessage(position, { ...valid, before: 'old' }), /out of sync/);
  assert.throws(() => applyActionMessage(position, { ...valid, after: 'forged' }), /does not match/);
});

test('a win names the mating piece, its square and the counts', () => {
  // White's rook steps off c2, mating with c4 while discovering the d1 bishop.
  const board = Array(16).fill(null);
  board[0] = { owner: 'black', piece: 'king' };
  board[10] = { owner: 'white', piece: 'rook' };
  board[15] = { owner: 'white', piece: 'bishop' };
  board[13] = { owner: 'white', piece: 'knight' };
  board[14] = { owner: 'white', piece: 'king' };
  const start = createPosition({ board, banks: { white: [], black: [] } });
  assert.equal(getResult(start), null);
  const mate = { type: 'move', from: 10, to: 2 };
  const after = applyAction(start, mate);
  assert.equal(getResult(after)?.reason, 'checkmate');
  const history = recordAction([], start, mate, after);
  const summary = outcomeSummary({
    position: after, timeline: [start, after], history, humanColor: 'white',
  });
  assert.equal(summary.headline, 'You win');
  assert.equal(summary.tone, 'win');
  assert.equal(summary.eyebrow, 'Checkmate');
  assert.match(summary.detail, /The rook on c4 closed off the last square/);
  assert.match(summary.detail, /1 moves, 0 deployments/);
});

test('a loss names the square and what would have held', () => {
  const board = Array(16).fill(null);
  board[0] = { owner: 'black', piece: 'king' };
  board[10] = { owner: 'white', piece: 'rook' };
  board[15] = { owner: 'white', piece: 'bishop' };
  board[13] = { owner: 'white', piece: 'knight' };
  board[14] = { owner: 'white', piece: 'king' };
  const start = createPosition({ board, banks: { white: [], black: [] } });
  const after = applyAction(start, { type: 'move', from: 10, to: 2 });
  const history = recordAction([], start, { type: 'move', from: 10, to: 2 }, after);
  const summary = outcomeSummary({
    position: after, timeline: [start, after], history, humanColor: 'black',
  });
  assert.equal(summary.headline, 'White wins');
  assert.equal(summary.tone, 'neutral');
  assert.match(summary.detail, /Your king ran out of squares on a4/);
});

test('stalemate says why it is a draw, including the reserve', () => {
  // Black king on a4 with every flight square covered, and nothing to deploy.
  const board = Array(16).fill(null);
  board[0] = { owner: 'black', piece: 'king' };
  board[8] = { owner: 'white', piece: 'knight' };
  board[7] = { owner: 'white', piece: 'rook' };
  board[15] = { owner: 'white', piece: 'king' };
  const position = createPosition({ board, banks: { white: [], black: [] }, turn: 'black' });
  assert.equal(getResult(position)?.reason, 'stalemate');
  const summary = outcomeSummary({ position, humanColor: 'white', history: [] });
  assert.equal(summary.headline, 'Stalemate');
  assert.match(summary.detail, /Black has no legal move and is not in check/);
  assert.match(summary.detail, /reserve/);
});

test('a resignation reports the move it ended on', () => {
  const summary = outcomeSummary({
    position: createInitialPosition(), history: [], humanColor: 'white',
    ending: { reason: 'resign', loser: 'black' }, opponentName: 'Mira',
  });
  assert.equal(summary.headline, 'Mira resigned');
  assert.match(summary.detail, /You can still walk back through it/);
});

test('losing on the clock is not reported as resigning', () => {
  // The clock flag reuses the resignation state machine; the words must not.
  const mine = outcomeSummary({
    position: createInitialPosition(), history: [], humanColor: 'white',
    ending: { reason: 'time', loser: 'white' },
  });
  assert.equal(mine.eyebrow, 'Time');
  assert.equal(mine.headline, 'You ran out of time');
  assert.doesNotMatch(mine.headline + mine.detail, /resign/i);
  const theirs = outcomeSummary({
    position: createInitialPosition(), history: [], humanColor: 'white',
    ending: { reason: 'time', loser: 'black' }, opponentName: 'Mira',
  });
  assert.equal(theirs.headline, 'Mira ran out of time');
  assert.equal(theirs.tone, 'win');
});

test('an agreed draw is distinct from a stalemate', () => {
  const summary = outcomeSummary({
    position: createInitialPosition(), history: [], humanColor: 'white', ending: { reason: 'draw', loser: null },
  });
  assert.equal(summary.headline, 'Draw agreed');
});

test('an unfinished game has no summary', () => {
  assert.equal(outcomeSummary({ position: createInitialPosition(), humanColor: 'white' }), null);
});

/** Repeatable random games, so real losses are examined rather than one arranged board. */
function lostGames(count) {
  let seed = 11;
  const random = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const games = [];
  while (games.length < count) {
    const timeline = [createInitialPosition()];
    let history = [];
    while (!getResult(timeline.at(-1)) && history.length < 80) {
      const before = timeline.at(-1), actions = legalActions(before);
      const action = actions[Math.floor(random() * actions.length)];
      timeline.push(applyAction(before, action));
      history = recordAction(history, before, action, timeline.at(-1));
    }
    if (getResult(timeline.at(-1))?.type === 'win') games.push({ timeline, history });
  }
  return games;
}

test('the advice after a loss is a move that really avoided it, and is never withheld', () => {
  let advised = 0, hopeless = 0;
  for (const { timeline, history } of lostGames(120)) {
    const node = timeline.at(-3), loser = node.turn;
    const played = actionKey(history.at(-2).action);
    const saves = legalActions(node).filter((action) => {
      if (actionKey(action) === played) return false;
      const next = applyAction(node, action);
      if (getResult(next)) return true; // Any other ending beats losing.
      return !legalActions(next).some((reply) => getResult(applyAction(next, reply))?.reason === 'checkmate');
    }).map(actionKey);
    const advice = missedDefence(timeline, history, loser);
    const { detail } = outcomeSummary({ position: timeline.at(-1), timeline, history, humanColor: loser });
    if (!saves.length) {
      hopeless += 1;
      assert.equal(advice, null);
      assert.match(detail, /Nothing on the board or in your reserve could have stopped it/);
      continue;
    }
    advised += 1;
    assert.ok(advice && saves.includes(actionKey(advice)), `${advice && actionKey(advice)} is one of ${saves}`);
    const where = squareName(advice.to);
    assert.match(detail, advice.type === 'drop'
      ? new RegExp(`A deployment on ${where} would have blocked it`)
      : new RegExp(`Moving the ${node.board[advice.from].piece} to ${where} would have blocked it`));
  }
  assert.ok(advised > 10 && hopeless > 0, `both kinds were examined: ${advised} advised, ${hopeless} hopeless`);
});

test('a mate by a piece that came from the reserve says it was deployed', () => {
  const board = Array(16).fill(null);
  board[0] = { owner: BLACK, piece: KING };
  board[15] = { owner: WHITE, piece: 'bishop' };
  board[13] = { owner: WHITE, piece: KNIGHT };
  board[14] = { owner: WHITE, piece: KING };
  const start = createPosition({ board, banks: { [WHITE]: ['rook'], [BLACK]: [] } });
  const drop = { type: 'drop', piece: 'rook', to: 10 };
  const mate = { type: 'move', from: 10, to: 2 };
  const deployed = applyAction(start, drop);
  // Black's reply does not matter to the sentence; the rook then moves to mate.
  const ready = createPosition({ board: deployed.board, banks: { [WHITE]: [], [BLACK]: [] } });
  const after = applyAction(ready, mate);
  assert.equal(getResult(after)?.reason, 'checkmate');
  const history = [{ ply: 1, action: drop }, { ply: 2, action: { type: 'move', from: 1, to: 0 } }, { ply: 3, action: mate }];
  const detail = (entries) => outcomeSummary({ position: after, history: entries, humanColor: WHITE }).detail;
  assert.match(detail(history), /The deployed rook on c4 closed off the last square\. 2 moves, 1 deployments/);
  assert.match(detail([{ action: { type: 'place-king', to: 10 } }, ...history.slice(1)]), /The rook on c4/);
  // Another piece's deployment is not this one's.
  assert.match(detail([{ action: { ...drop, to: 5 } }, ...history.slice(1)]), /The rook on c4/);
});

test('an opponent who left, and a repeated position, each get their own sentence', () => {
  const position = createInitialPosition();
  assert.equal(outcomeSummary({ position, humanColor: WHITE, ending: { reason: 'left' } }).headline, 'You win');
  const quiet = game();
  const drawn = { ...quiet, repetitions: { [positionKey(quiet)]: 3 } };
  assert.equal(getResult(drawn)?.reason, 'threefold-repetition');
  assert.equal(outcomeSummary({ position: drawn, humanColor: WHITE }).headline, 'Threefold repetition');
});

test('each missing field of a peer message is refused as malformed', () => {
  const position = game();
  const valid = makeActionMessage(position, { type: 'drop', piece: KNIGHT, to: 10 });
  for (const bad of [undefined, { ...valid, type: 'chat' }, { ...valid, before: 1 }, { ...valid, after: undefined }, { ...valid, action: null }]) {
    assert.throws(() => applyActionMessage(position, bad), /Malformed/);
  }
});
