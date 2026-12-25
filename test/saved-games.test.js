import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKey, getResult, legalActions } from '../src/rules.js';
import { chosenActions, playOn, startGame } from '../src/match.js';
import { VARIANT_IDS, variantRules } from '../src/variants.js';
import {
  addGames, checkGame, createKeeper, deleteGame, gamesFile, readGames, replaySaved, storedGames,
} from '../src/saved-games.js';

/** Like localStorage: entries are its own properties, methods are not. */
class Memory {
  #limit;
  constructor(limit = Infinity) { this.#limit = limit; }
  getItem(name) { return this[name] ?? null; }
  setItem(name, value) {
    if (!(name in this) && Object.keys(this).length >= this.#limit) throw new Error('full');
    this[name] = value;
  }
  removeItem(name) { delete this[name]; }
}

/** The first and last legal actions in turn, until the count or the end of the game. */
function played(variant, count, seed = 7) {
  let game = startGame(variantRules(variant));
  for (let index = 0; index < count && !getResult(game.position); index += 1) {
    game = playOn(game, legalActions(game.position).at(index % 2 ? -1 : 0), seed);
  }
  return game;
}

function record(variant, count) {
  return { variant, seed: 7, actions: chosenActions(played(variant, count).history), white: 'You', black: 'Level 3', result: '' };
}

test('a game of every ruleset survives a download and an upload', () => {
  for (const variant of VARIANT_IDS) {
    const storage = new Memory();
    createKeeper(storage).keep(record(variant, 9));
    const [kept] = storedGames(storage);
    const { games, refused } = readGames(gamesFile([kept]));
    assert.equal(refused, 0, variant);
    assert.deepEqual(games[0].actions, kept.actions, variant);
    assert.deepEqual(replaySaved(games[0]).position, played(variant, 9).position, variant);
  }
});

test('one game stays one entry while it is played, and a new one gets its own', () => {
  const storage = new Memory(), keeper = createKeeper(storage);
  keeper.keep(record('double-time', 4));
  keeper.keep(record('double-time', 6));
  assert.deepEqual(storedGames(storage).map(({ actions }) => actions.length), [6]);
  keeper.begin();
  keeper.keep(record('double-time', 4));
  assert.equal(storedGames(storage).length, 2);
});

test('playing on from a finished game does not overwrite it', () => {
  const storage = new Memory(), keeper = createKeeper(storage);
  const finished = { ...record('double-time', 6), result: 'w' };
  keeper.keep(finished);
  keeper.keep(finished);
  assert.equal(storedGames(storage).length, 1);
  keeper.keep(record('double-time', 5));
  assert.deepEqual(storedGames(storage).map(({ result }) => result).sort(), ['', 'w']);
});

test('a file with an illegal move or an unknown ruleset is refused, and the rest is kept', () => {
  const good = { v: 1, id: 'good', at: '2026-12-24T00:00:00.000Z', ...record('double-time', 5) };
  const lines = [
    good,
    { ...good, actions: [...good.actions, 'move:0:99'] },
    { ...good, variant: 'constructor' },
    { ...good, setup: { turn: 'white', board: [{ owner: 'x', piece: 'king' }] } },
  ];
  const { games, refused } = readGames([...lines.map((line) => JSON.stringify(line)), '{broken'].join('\n'));
  assert.deepEqual([games.length, refused], [1, 4]);
});

test('a file cannot claim another winner than the board', () => {
  // 1. @Kc1 @Kb4 2. @Bc2 @Ra2/@Nc3 3. @Rd3/Rd4+ @Bc4/Ra3 4. @Nd2/Rxc4#
  const keys = ['place-king:14', 'place-king:1', 'drop:bishop:10', 'drop:rook:8', 'drop:knight:6', 'drop:rook:7', 'move:7:3',
    'drop:bishop:2', 'move:8:4', 'drop:knight:11', 'move:3:2'];
  let game = startGame(variantRules('double-time'));
  for (const name of keys) game = playOn(game, legalActions(game.position).find((action) => actionKey(action) === name), 0);
  assert.equal(getResult(game.position)?.winner, 'white');
  assert.equal(checkGame({ v: 1, variant: 'double-time', actions: keys, result: 'b' }).result, 'w');
  assert.equal(checkGame({ v: 1, variant: 'double-time', actions: keys.slice(0, 5), result: 'b' }).result, 'b', 'a resignation is not on the board');
});

test('a game from a drawn board keeps that board', () => {
  const board = Array(16).fill(null);
  board[12] = { owner: 'white', piece: 'king' };
  board[3] = { owner: 'black', piece: 'king' };
  const game = checkGame({ v: 1, variant: 'double-time', setup: { board, turn: 'black' }, actions: [] });
  assert.equal(replaySaved(game).position.turn, 'black');
  assert.deepEqual(readGames(gamesFile([game])).games[0].setup, { board, turn: 'black' });
});

test('uploading twice adds nothing, and a full browser says so', () => {
  const storage = new Memory(1);
  const one = checkGame({ v: 1, id: 'one', ...record('double-time', 5) });
  const two = checkGame({ v: 1, id: 'two', ...record('double-time', 6) });
  assert.deepEqual(addGames([one, two], storage), { added: 1, known: 0, full: 1 });
  assert.deepEqual(addGames([one], storage), { added: 0, known: 1, full: 0 });
  deleteGame('one', storage);
  assert.equal(storedGames(storage).length, 0);
});
