import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeAction } from '../src/bot.js';
import { actionKey, applyAction, createInitialPosition, createSearchPosition, getResult, isInCheck, kingSquare,
  legalActions, makeSearchAction, unmakeSearchAction } from '../src/rules.js';
import { settingKings, setupDestinations, pieceInHand } from '../src/interaction.js';
import { decodeAction, encodeAction } from '../src/library.js';
import { chosenActions, playOn, replayActions, startGame } from '../src/match.js';
import { pipMarks, turnWords } from '../src/turn-line.js';
import { VARIANT_ARCHIVE } from '../src/variant-archive.js';
import { DOUBLE_VARIANTS, HOUSE_VARIANTS, description } from '../src/variants.js';
import { translateText } from '../src/i18n.js';

const king = (to) => ({ type: 'place-king', to }), side = (to) => ({ type: 'choose-side', to });
const drop = (piece, to) => ({ type: 'drop', piece, to }), move = (from, to) => ({ type: 'move', from, to });
const play = (id, ...actions) => actions.reduce((game, action) => playOn(game, action), startGame(DOUBLE_VARIANTS[id]));
const can = ({ position }, action) => legalActions(position).some((legal) => actionKey(legal) === actionKey(action));
const kings = ({ position }) => [kingSquare(position, 'white'), kingSquare(position, 'black')];

test('pick a side: White places both kings, and Black keeps their own side', () => {
  const placed = play('double-fair', king(13), king(3));
  assert.deepEqual([placed.position.phase, placed.position.turn, kings(placed)], ['choose-side', 'black', [13, 3]]);
  assert.deepEqual([...setupDestinations(placed.position)].sort((a, b) => a - b), [3, 13]);
  assert.equal(settingKings(placed.position), true);
  const kept = playOn(placed, side(3));
  assert.deepEqual([kept.position.phase, kept.position.turn, kings(kept), kept.position.research.more], ['play', 'white', [13, 3], 0]);
});

test('pick a side: taking White’s side trades the files and gives Black the first turn', () => {
  const taken = play('double-fair', king(13), king(3), side(13));
  assert.deepEqual([taken.position.turn, kings(taken)], ['black', [15, 1]]);
  assert.deepEqual(pipMarks(taken), { white: null, black: ['left'] });
  const same = play('double-fair', king(12), king(0), side(12));
  assert.deepEqual([same.position.turn, kings(same)], ['black', [12, 0]]);
  assert.equal(turnWords(taken, { me: 'black' }).more, 'Your first turn has one action.');
  assert.equal(playOn(taken, drop('knight', 0)).position.turn, 'white');
  assert.equal(playOn(taken, drop('knight', 0)).position.research.more, 1);
});

test('White is told whose king to place, and holds that king', () => {
  const start = startGame(DOUBLE_VARIANTS['double-fair']), next = playOn(start, king(12));
  assert.deepEqual([pieceInHand(start.position).owner, pieceInHand(next.position).owner], ['white', 'black']);
  assert.equal(turnWords(start, { me: 'white' }).title, 'Place your king');
  assert.equal(turnWords(next, { me: 'white' }).title, 'Place your opponent’s king');
  assert.equal(turnWords(playOn(next, king(0)), { me: 'black' }).title, 'Pick a side');
});

test('a drop may check but not mate where the rule says so', () => {
  let mates = 0;
  for (const id of ['double-checks', 'double-no-mate', 'double-fair']) {
    let seed = 5, checks = 0;
    const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let game = 0; game < 60; game += 1) {
      let position = createInitialPosition(DOUBLE_VARIANTS[id]);
      for (let i = 0; i < 40 && !getResult(position); i += 1) {
        const all = legalActions(position), action = all[Math.floor(random() * all.length)], next = applyAction(position, action);
        if (action.type === 'drop' && isInCheck(next, next.turn)) {
          checks += 1;
          if (getResult(next)?.reason === 'checkmate') { mates += 1; assert.equal(id, 'double-checks'); }
        }
        position = next;
      }
    }
    assert.ok(checks > 20, id);
  }
  assert.ok(mates > 0);
});

test('Black’s king first, one action each, and two actions each', () => {
  const first = startGame(DOUBLE_VARIANTS['double-checks-black-first']);
  assert.deepEqual([first.position.turn, first.position.phase], ['black', 'place-black-king']);
  const placed = playOn(playOn(first, king(1)), king(13));
  assert.deepEqual([placed.position.turn, placed.position.phase], ['white', 'play']);
  const turns = (id, ...actions) => { let game = play(id, king(12), king(3)); return actions.map((action) => { const { turn } = game.position; game = playOn(game, action); return turn; }); };
  const quiet = [move(12, 13), move(3, 2), move(13, 12), move(12, 13), move(2, 3)];
  assert.deepEqual(turns('double-checks-one-each', ...quiet), ['white', 'black', 'white', 'white', 'black']);
  assert.deepEqual(turns('double-checks-two-each', move(12, 13), move(13, 12), move(3, 2)), ['white', 'white', 'black']);
});

test('checking drops wait for what each rule names', () => {
  const checking = drop('rook', 0);
  assert.equal(can(play('double-checks', king(12), king(3)), checking), true);
  assert.equal(can(play('double-checks-quiet-start', king(12), king(3)), checking), false);
  assert.equal(can(play('double-checks-after-drop', king(12), king(3)), checking), false);
  assert.equal(can(play('double-checks-after-drop', king(12), king(3), move(12, 13), drop('knight', 2)), drop('rook', 15)), false);
  assert.equal(can(play('double-checks-after-two', king(12), king(3)), checking), false);
  const once = play('double-checks-once', king(12), king(3), checking, move(3, 6), move(6, 7));
  assert.equal(once.position.turn, 'white');
  assert.equal(legalActions(once.position).some((action) => action.type === 'drop' && isInCheck(applyAction(once.position, action), 'black')), false);
});

test('every action survives a saved match, a library record and an undone search', () => {
  for (const [id, rules] of Object.entries(DOUBLE_VARIANTS)) {
    let game = startGame(rules), seed = 9;
    for (let i = 0; i < 24 && !getResult(game.position); i += 1) {
      const all = legalActions(game.position), search = createSearchPosition(game.position), before = structuredClone(search);
      for (const action of all) {
        assert.deepEqual(decodeAction(encodeAction(action)), { ...action }, id);
        unmakeSearchAction(search, makeSearchAction(search, action));
        assert.deepEqual(structuredClone(search), before, `${id} ${actionKey(action)}`);
      }
      const position = JSON.stringify(game.position);
      assert.ok(all.some((action) => actionKey(action) === actionKey(analyzeAction(game.position, { depth: 1 }).action)), id);
      assert.equal(JSON.stringify(game.position), position);
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      game = playOn(game, all[seed % all.length]);
    }
    assert.deepEqual(replayActions(chosenActions(game.history), rules).position, game.position, id);
    for (const { note, sentence } of game.history.slice(0, 3)) assert.notEqual(translateText(sentence, 'ja'), sentence, note);
  }
});

test('an unknown Double time option is refused, and Double time itself reads as before', () => {
  assert.throws(() => createInitialPosition({ ...HOUSE_VARIANTS['double-time'], kings: 'both' }), /option/);
  assert.throws(() => createInitialPosition({ allowCheckingDrops: true, experiment: 'cooldown', dropLimit: 'no-drop-mate' }), /option/);
  assert.match(description({ ...HOUSE_VARIANTS['double-time'] }), /^Two actions every turn/);
});

test('the archive has a name in Japanese for every rule, and full counts', () => {
  for (const { title, blurb, rows } of VARIANT_ARCHIVE) {
    for (const text of [title, blurb]) assert.notEqual(translateText(text, 'ja'), text, text);
    for (const [rule, counts] of rows) {
      for (const part of rule) assert.notEqual(translateText(part, 'ja'), part, part);
      assert.ok([48, 96].includes(counts.reduce((a, b) => a + b)), rule.join());
    }
  }
});
