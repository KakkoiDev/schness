import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createPosition, legalActions } from '../src/rules.js';
import { actionNotation, keptCapture } from '../src/history.js';
import { bankSelection, destinations, refusedDrops } from '../src/interaction.js';
import { playOn, startGame } from '../src/match.js';
import { pipLabel, pipMarks, turnWords, puzzleWords } from '../src/turn-line.js';
import { variantRules } from '../src/variants.js';

/** Plays a line by its notation, so a test reads like a scoresheet. */
function played(variant, ...line) {
  let game = startGame(variantRules(variant));
  for (const wanted of line) {
    const action = legalActions(game.position)
      .find((candidate) => actionNotation(game.position, candidate, applyAction(game.position, candidate)).replace(/[+#]/, '') === wanted);
    assert.ok(action, `${wanted} is legal`);
    game = playOn(game, action, 0);
  }
  return game;
}
const REPORTED = ['@Kb1', '@Kb4', '@Rd2', '@Rd4', 'Rxd2', 'Kc1', 'Kxd2'];
const double = (plies) => played('double-time', ...REPORTED.slice(0, plies));

test('the turn line names the one thing to do next', () => {
  assert.deepEqual(turnWords(double(0), { me: 'white' }), { tone: 'calm', title: 'Place your king', more: 'Pick a square on your bottom row.' });
  assert.deepEqual(turnWords(double(2), { me: 'white' }), { tone: 'calm', title: 'Your turn', more: 'Your first turn has one action.' });
  assert.deepEqual(turnWords(double(3), { me: 'black' }), { tone: 'calm', title: 'Your turn', more: 'Two actions: move, drop, or both.' });
  assert.deepEqual(turnWords(double(4), { me: 'black' }), { tone: 'calm', title: 'One action left', more: 'Move, drop, or both.' });
  assert.equal(turnWords(played('canonical', '@Kb1', '@Kb4'), { me: 'white' }).more, 'Move or drop a piece.');
});

test('waiting says who is awaited', () => {
  assert.equal(turnWords(double(3), { me: 'white', bot: true, loading: true }).title, 'The bot is loading');
  assert.deepEqual(turnWords(double(3), { me: 'white', bot: true }), { tone: 'calm', title: 'Bot is thinking', more: '' });
  assert.deepEqual(turnWords(double(3), { me: 'white' }), { tone: 'calm', title: 'Their turn', more: 'Waiting for their move.' });
});

test('a capture says who has the piece now, to both players', () => {
  assert.equal(turnWords(double(5), { me: 'white' }).more, 'Black took a rook and keeps it.');
  assert.equal(keptCapture(double(4).history, double(4).timeline), null);
  assert.deepEqual(keptCapture(double(5).history, double(5).timeline), { mover: 'black', piece: 'rook' });
  assert.deepEqual(keptCapture(double(7).history, double(7).timeline), { mover: 'white', piece: 'rook' });
});

test('taking a piece with the first action says it can be dropped with the second', () => {
  const open = played('double-time', '@Kb1', '@Kb4', '@Rd2', '@Rd4', 'Ka4', 'Ka1', 'Kb1', 'Rxd2');
  assert.deepEqual(turnWords(open, { me: 'black' }), { tone: 'calm', title: 'You took a rook. It is yours to drop', more: 'One action left' });
});

test('a piece in the hand is named, and a refused drop says why', () => {
  const game = double(3), selection = bankSelection('rook');
  assert.equal(turnWords(game, { me: 'black', selection }).title, 'Rook in hand');
  assert.deepEqual(turnWords(game, { me: 'black', selection, refused: true }),
    { tone: 'alert', title: 'Not there: a drop may not give check', more: 'Your piece is still in your hand.' });
});

test('the marks beside a name count the actions that are left', () => {
  assert.deepEqual(pipMarks(double(0)), { white: null, black: null });
  assert.deepEqual(pipMarks(double(2)), { white: ['left'], black: null });
  assert.deepEqual(pipMarks(double(3)), { white: null, black: ['left', 'left'] });
  assert.deepEqual(pipMarks(double(4)), { white: null, black: ['used', 'left'] });
  assert.deepEqual(pipMarks(played('canonical', '@Kb1', '@Kb4')), { white: null, black: null }, 'one action a turn needs no count');
  assert.equal(pipLabel(['left', 'left']), '2 actions');
  assert.equal(pipLabel(['used', 'left']), 'One action left');
  assert.equal(pipLabel(['left']), 'Your first turn has one action.');
});

test('giving check with the first action strikes out the second, and both players are told', () => {
  let game = null;
  const search = (node, depth) => {
    if (game || !depth) return;
    for (const action of legalActions(node.position)) {
      const next = playOn(node, action, 0), before = node.position;
      if (before.phase === 'play' && before.research.more && next.position.turn !== before.turn && next.history.at(-1).notation.endsWith('+')) { game = next; return; }
      if (next.history.length < 6) search(next, depth - 1);
      if (game) return;
    }
  };
  search(double(3), 4);
  assert.ok(game, 'a first-action check was found');
  const them = game.history.at(-1).mover, me = game.position.turn;
  assert.deepEqual(pipMarks(game)[them], ['used', 'lost']);
  assert.equal(pipLabel(['used', 'lost']), 'Giving check ends your turn');
  assert.deepEqual(turnWords(game, { me }), { tone: 'alert', title: 'You are in check', more: 'Their turn ended when they gave check.' });
});

test('a puzzle says what to find, how it is going and how it ended', () => {
  const say = (state, counted = 'Mate in 2 actions', attacker = 'white') => puzzleWords(state, { attacker, counted });
  assert.deepEqual(say('ready'), { tone: 'calm', title: 'White to move. Mate in 2 actions', more: 'Find the forced mate.' });
  assert.equal(say('ready', null, 'black').title, 'Black to move. Find the mate');
  assert.equal(say('hint').more, 'Start with this piece.');
  assert.equal(say('right').more, 'Right so far. Keep going.');
  assert.deepEqual(say('wrong'), { tone: 'alert', title: 'That does not force mate', more: 'Try another action.' });
  assert.deepEqual(say('solved'), { tone: 'end', title: 'Solved', more: 'Mate in 2 actions.' });
  assert.equal(say('shown').title, 'That was the answer');
});

test('a shove says where the piece went, in both languages', async () => {
  const { captureNotice, shoveWords } = await import('../src/history.js');
  const { translateText } = await import('../src/i18n.js');
  const game = played('mix-2sc', '@Kb1', '@Kb4', '@Rd2', '@Rd3', 'Rxd2');
  assert.equal(captureNotice(game.history, game.timeline), 'Black shoved the rook to d1.');
  assert.equal(turnWords(game, { me: 'white' }).more, 'Black shoved the rook to d1.');
  for (const to of [5, 'home', 'gone']) {
    const text = `You shoved ${shoveWords({ piece: 'rook', owner: 'white', to })}`;
    assert.ok(!/[a-z]{3}/i.test(translateText(text, 'ja')), translateText(text, 'ja'));
  }
});

test('with two different pieces a turn, the one that acted is refused by name', () => {
  // White has dropped a rook; Black drops one and has an action left.
  const game = played('mix-dkcx', '@Kb1', '@Kb4', '@Rd2', '@Rd4');
  assert.equal(turnWords(game, { me: 'black' }).more, 'Use a different piece.');
  assert.deepEqual(turnWords(game, { me: 'black', selection: { type: 'board', square: 3 } }),
    { tone: 'calm', title: 'That piece has acted', more: 'Use a different piece this turn.' });
  assert.equal(turnWords(game, { me: 'black', selection: { type: 'board', square: 1 } }).title, 'King in hand');
  assert.equal(turnWords(played('mix-dkcx', '@Kb1', '@Kb4', '@Rd2'), { me: 'black' }).more, 'Two actions, with two different pieces.');
});

test('a drop that would mate is marked as refused, and one that only checks is not', () => {
  const board = Array(16).fill(null);
  board[0] = { owner: 'black', piece: 'king' }; board[9] = { owner: 'white', piece: 'king' }; board[7] = { owner: 'white', piece: 'rook' };
  const rules = variantRules('mix-dkcx');
  const position = createPosition({ board, banks: { white: ['rook'], black: [] }, turn: 'white', phase: 'play', rules, research: { ...startGame(rules).position.research, more: 1 } });
  const refused = refusedDrops(position, bankSelection('rook')), offered = destinations(position, bankSelection('rook'));
  assert.ok(refused.has(3) && !offered.has(3), 'a rook on d4 mates on the top row');
  assert.ok(offered.has(1) && !refused.has(1), 'the king can take a rook on b4');
  const game = { position, history: [], timeline: [position] };
  assert.equal(turnWords(game, { me: 'white', selection: bankSelection('rook') }).more, 'Striped squares would give checkmate. A drop may not.');
  assert.equal(turnWords(game, { me: 'white', selection: bankSelection('rook'), refused: true }).title, 'Not there: a drop may not give checkmate');
});
