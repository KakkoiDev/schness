import test from 'node:test';
import assert from 'node:assert/strict';
import { actionKey, createInitialPosition, isInCheck, legalActions, applyAction } from '../src/rules.js';
import { createClock } from '../src/clock.js';
import {
  chosenActions, forgetMatch, loadMatch, matchRecord, parseMatchRecord, playOn, reconcileActions, replayActions, saveMatch, startGame,
} from '../src/match.js';
import { DEFAULT_VARIANT, variantRules } from '../src/variants.js';

function play(plies) {
  let position = createInitialPosition();
  const keys = [];
  for (let ply = 0; ply < plies; ply += 1) {
    const action = legalActions(position)[0];
    keys.push(actionKey(action));
    position = applyAction(position, action);
  }
  return keys;
}
const memory = () => {
  const items = new Map();
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key) };
};

test('a saved match replays to the same game', () => {
  const keys = play(6);
  const { history, timeline, position } = replayActions(keys);
  assert.deepEqual(history.map(({ action }) => actionKey(action)), keys);
  assert.equal(timeline.length, 7);
  assert.equal(timeline.at(-1), position);
  const storage = memory();
  const record = matchRecord({ color: 'black', history, clock: createClock('3+2') });
  saveMatch('g', record, storage);
  assert.deepEqual(loadMatch('g', storage), record);
  assert.equal(loadMatch('other', storage), null);
  forgetMatch('g', storage);
  assert.equal(loadMatch('g', storage), null);
});

test('an illegal or malformed record is refused', () => {
  assert.throws(() => replayActions(['place-king:0']), /illegal/);
  const good = matchRecord({ color: 'white', history: replayActions(play(2)).history, clock: createClock('5+0') });
  assert.ok(parseMatchRecord(good));
  for (const bad of [null, 'x', { ...good, v: 2 }, { ...good, color: 'red' }, { ...good, actions: [] },
    { ...good, actions: [{}] }, { ...good, actions: Array(2001).fill('move:1:2') },
    { ...good, clock: { mode: '1+0', white: 1, black: 1 } }, { ...good, clock: { mode: '5+0', white: -1, black: 1 } }]) {
    assert.equal(parseMatchRecord(bad), null);
  }
});

test('a returning peer can add only the one move we never received', () => {
  const keys = play(5); // The fifth ply is White's.
  const four = keys.slice(0, 4);
  assert.deepEqual(reconcileActions(four, four, 'white'), four);
  assert.deepEqual(reconcileActions(four, keys, 'black'), keys, 'their move, which we missed');
  assert.deepEqual(reconcileActions(keys, four, 'white'), keys, 'our move, which they missed');
  assert.equal(reconcileActions(four, keys, 'white'), null, 'a move of ours that we never made');
  assert.equal(reconcileActions(keys.slice(0, 3), keys, 'black'), null, 'two extra plies, one of them ours');
  assert.equal(reconcileActions(['place-king:12', keys[1]], keys.slice(0, 2).map((k, i) => i ? k : 'place-king:13'), 'white'), null);
});

test('the longest record and the longest key that storage may hold', () => {
  const good = matchRecord({ color: 'white', history: replayActions(play(2)).history, clock: createClock('5+0') });
  assert.ok(parseMatchRecord({ ...good, actions: Array(2000).fill('move:1:2') }));
  assert.ok(parseMatchRecord({ ...good, actions: ['x'.repeat(31)] }));
  assert.equal(parseMatchRecord({ ...good, actions: ['x'.repeat(32)] }), null);
});

test('both actions of a turn can be what the other side never received', () => {
  const rules = variantRules(DEFAULT_VARIANT);
  let game = startGame(rules);
  // Kings, White's single action, then two by Black that do not give check.
  while (game.history.length < 5) {
    const quiet = legalActions(game.position).find((action) => {
      const next = applyAction(game.position, action);
      return action.type !== 'move' && !isInCheck(next, next.turn);
    });
    game = playOn(game, quiet, 0);
  }
  assert.deepEqual(game.history.slice(-3).map(({ mover }) => mover), ['white', 'black', 'black']);
  const all = chosenActions(game.history);
  assert.deepEqual(reconcileActions(all.slice(0, 3), all, 'white', rules, 0), all, 'their whole turn, which we missed');
  assert.deepEqual(reconcileActions(all, all.slice(0, 3), 'black', rules, 0), all, 'our whole turn, which they missed');
  assert.equal(reconcileActions(all.slice(0, 3), all, 'black', rules, 0), null, 'actions of ours that we never took');
  assert.equal(reconcileActions(all.slice(0, 2), all, 'white', rules, 0), null, 'more than a turn');
});
