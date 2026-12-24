import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createInitialPosition, getResult, legalActions } from '../src/rules.js';
import { createClock } from '../src/clock.js';
import { gameRoute, gameUrl, matchSeed } from '../src/navigation.js';
import { matchRecord, parseMatchRecord, playOn, reconcileActions, replayActions, startGame } from '../src/match.js';
import { applyActionMessage, makeActionMessage, outcomeSummary } from '../src/game-message.js';
import { actionNotation, captureNotice, gameRecord, moveCount, pliesToUndo } from '../src/history.js';
import { VARIANT_IDS, variantRules } from '../src/variants.js';
import { qrMatrix } from '../src/qr.js';

const ID = '7e42a0a1-710c-4d91-b753-4a18d7fec92f';
const seed = matchSeed(ID);

/** Plays pseudo-random legal actions as two peers do: one sends, the other checks. */
function playPair(id, plies, step = 7) {
  let mine = startGame(variantRules(id)), theirs = startGame(variantRules(id));
  for (let i = 0; i < plies && !getResult(mine.position); i += 1) {
    const legal = legalActions(mine.position);
    const action = legal[(i * step) % legal.length];
    const message = JSON.parse(JSON.stringify(makeActionMessage(mine.position, action)));
    applyActionMessage(theirs.position, message);
    mine = playOn(mine, action, seed);
    theirs = playOn(theirs, message.action, seed);
    assert.deepEqual(theirs.position, mine.position);
  }
  return mine;
}
const keysOf = (game) => matchRecord({ color: 'white', history: game.history, clock: createClock('5+0') }).actions;

test('an invitation carries its variant, and Classic links stay as they were', () => {
  const url = gameUrl('https://schness.com/', 'online', ID, 'double-time');
  assert.deepEqual(gameRoute(new URL(url).search), { gameId: ID, mode: 'online', variant: 'double-time' });
  assert.equal(gameUrl('https://schness.com/', 'online', ID), `https://schness.com/game.html?game=${ID}&mode=online`);
  assert.equal(gameUrl('https://schness.com/', 'online', ID, 'canonical'), `https://schness.com/game.html?game=${ID}&mode=online`);
  assert.equal(gameRoute(`?game=${ID}&mode=online&variant=chess`), null);
  for (const id of VARIANT_IDS) assert.ok(qrMatrix(gameUrl('https://deploy-preview-127--schness.netlify.app/', 'online', ID, id)), id);
});

test('two peers stay on one board in every variant, and a saved match replays to it', () => {
  for (const id of VARIANT_IDS) for (const step of [7, 11]) {
    const game = playPair(id, 24, step);
    assert.deepEqual(replayActions(keysOf(game), variantRules(id), seed).position, game.position, id);
  }
});

test('hidden armies are dealt to both players as soon as the kings are down, and nobody can undo that', () => {
  const game = playPair('hidden-quiet', 2);
  assert.equal(game.position.phase, 'play');
  assert.equal(game.position.board.filter(Boolean).length, 8);
  assert.equal(keysOf(game).length, 2, 'only what a player chose is saved');
  for (const side of ['white', 'black']) assert.equal(pliesToUndo(game.history, game.timeline, side), 0);
});

test('in Double time a resumed match may add either action of a turn, from its owner only', () => {
  const rules = variantRules('double-time');
  const game = playPair('double-time', 5); // White king, Black king, White, Black, Black.
  assert.deepEqual(game.history.map(({ mover }) => mover), ['white', 'black', 'white', 'black', 'black']);
  const keys = keysOf(game), short = keys.slice(0, 4);
  assert.deepEqual(reconcileActions(short, keys, 'white', rules, seed), keys);
  assert.equal(reconcileActions(short, keys, 'black', rules, seed), null);
  assert.equal(pliesToUndo(game.history, game.timeline, 'black'), 1);
});

test('move numbers count turns the way the move table does', () => {
  const game = playPair('double-time', 5);
  assert.equal(moveCount(game.history), 2);
  assert.equal(moveCount(playPair('canonical', 5).history), 3);
});

test('a finished variant says how it was really won', () => {
  const summary = (position, humanColor) => outcomeSummary({ position, timeline: [position], history: [], humanColor });
  const line = createInitialPosition(variantRules('four-in-line'));
  line.phase = 'play'; line.turn = 'black';
  ['king', 'rook', 'bishop', 'knight'].forEach((piece, i) => { line.board[8 + i] = { owner: 'white', piece }; });
  line.board[0] = { owner: 'black', piece: 'king' };
  assert.deepEqual([summary(line, 'white').eyebrow, summary(line, 'white').headline], ['Four in line', 'You win']);
  assert.deepEqual([summary(line, 'black').eyebrow, summary(line, 'black').headline], ['Four in line', 'White wins']);
  assert.doesNotMatch(summary(line, 'black').detail, /king ran out/);
});

test('a match record remembers nothing it was not given', () => {
  const game = playPair('turncoat', 4);
  assert.ok(parseMatchRecord(matchRecord({ color: 'white', history: game.history, clock: createClock('untimed') })));
});

/** A game a player reported: White looked for the rook lost on d2 in their own reserve. */
function reported(plies) {
  let game = startGame(variantRules('double-time'));
  for (const wanted of ['@Kb1', '@Kb4', '@Rd2', '@Rd4', 'Rxd2', 'Kc1', 'Kxd2', '@Bb3', '@Ra1'].slice(0, plies)) {
    const action = legalActions(game.position)
      .find((candidate) => actionNotation(game.position, candidate, applyAction(game.position, candidate)).replace(/[+#]/, '') === wanted);
    game = playOn(game, action, 0);
  }
  return game;
}

test('a capture that the capturer keeps is announced to the player it was taken from', () => {
  const notice = (plies) => { const { history, timeline } = reported(plies); return captureNotice(history, timeline); };
  assert.deepEqual(reported(5).position.banks, { white: ['bishop', 'knight'], black: ['bishop', 'knight', 'rook'] });
  assert.equal(notice(4), '');
  assert.equal(notice(5), 'Black took a rook and keeps it.');
  assert.equal(notice(6), '', 'White has acted since');
  assert.ok(reported(7).position.banks.white.includes('rook'), 'White’s own capture arrives at once');
  assert.equal(notice(7), 'White took a rook and keeps it.');
});

test('an exported game names its variant and keeps both actions of a turn together', () => {
  assert.equal(gameRecord({ variant: 'Double time', result: 'In progress', history: reported(9).history }),
    ['Schness · Double time', 'In progress', '', '1. @Kb1 @Kb4', '2. @Rd2 @Rd4/Rxd2', '3. Kc1/Kxd2 @Bb3/@Ra1', ''].join('\n'));
});
