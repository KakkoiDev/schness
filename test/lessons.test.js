import test from 'node:test';
import assert from 'node:assert/strict';
import { BLACK, WHITE, actionKey, getResult, legalActions } from '../src/rules.js';
import { LESSONS, LESSON_BOT, lessonPosition, lessonState, lessonWords } from '../src/lessons.js';
import { bankSelection, boardSelection } from '../src/interaction.js';
import { controllerSearch } from '../src/arena.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { playOn } from '../src/match.js';
import { finishLesson, finishedLessons } from '../src/settings.js';
import { translateText } from '../src/i18n.js';

const engine = await deepEngine(), { deepDepth } = controllerSearch(LESSON_BOT);
const lessonOf = (id) => LESSONS.find((lesson) => lesson.id === id);
const started = (lesson) => { const position = lessonPosition(lesson); return { position, history: [], timeline: [position] }; };
/** What the bot worker does with the same request. */
function answered(lesson, game) {
  while (game.position.turn === BLACK && lessonState(lesson, game) === 'open') {
    engine.newGame(engineRules(game.position.rules));
    game = playOn(game, engine.think(game.timeline, 10_000, deepDepth).action);
  }
  return game;
}
const act = (lesson, game, key) => {
  const action = legalActions(game.position).find((each) => actionKey(each) === key);
  assert.ok(action, `${lesson.id}: ${key} is legal`);
  return answered(lesson, playOn(game, action));
};
const played = (id, ...keys) => keys.reduce((game, key) => act(lessonOf(id), game, key), started(lessonOf(id)));

/** One way through each exercise, against the real bot. */
const WAYS = {
  king: ['place-king:13'], cross: ['move:12:8', 'move:8:4', 'move:4:0'], drop: ['drop:rook:9', 'drop:knight:11'],
  keep: ['move:8:11', 'drop:bishop:9'], two: ['move:8:10', 'drop:knight:11'], check: ['move:8:10'], mate: ['move:14:2'],
};

test('every exercise opens with White to act, unfinished, and says what to do', () => {
  assert.equal(new Set(LESSONS.map(({ id }) => id)).size, LESSONS.length);
  for (const lesson of LESSONS) {
    const game = started(lesson);
    assert.equal(game.position.turn, WHITE, lesson.id);
    assert.equal(lessonState(lesson, game), 'open', lesson.id);
    assert.deepEqual(lessonWords(lesson, game), [lesson.words]);
  }
});

test('the plain way through an exercise finishes it, and the bot has answered', () => {
  for (const [id, keys] of Object.entries(WAYS)) {
    const game = played(id, ...keys), lesson = lessonOf(id);
    assert.equal(lessonState(lesson, game), 'done', id);
    assert.deepEqual(lessonWords(lesson, game), ['Good.', lesson.learned]);
    if (!getResult(game.position)) assert.equal(game.history.at(-1).mover, BLACK, id);
  }
});

test('a learner who looks two actions ahead passes every exercise most of the time', () => {
  let seed = 3;
  const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const lesson of LESSONS) {
    let passed = 0;
    for (let round = 0; round < 20; round += 1) {
      let game = answered(lesson, started(lesson));
      while (lessonState(lesson, game) === 'open' && game.history.length < 150) {
        const actions = legalActions(game.position);
        engine.newGame(engineRules(game.position.rules));
        const action = game.position.phase !== 'play' || random() < .2 ? actions[Math.floor(random() * actions.length)] : engine.think(game.timeline, 10_000, 2).action;
        game = answered(lesson, playOn(game, action));
      }
      passed += lessonState(lesson, game) === 'done';
    }
    assert.ok(passed >= 12, `${lesson.id}: ${passed} of 20`);
  }
});

test('an exercise that went wrong says why', () => {
  const mate = lessonOf('mate'), away = played('mate', 'move:7:3');
  assert.equal(lessonState(mate, away), 'missed');
  assert.deepEqual(lessonWords(mate, away), [mate.missed]);
  const cross = lessonOf('cross');
  let game = started(cross);
  while (lessonState(cross, game) === 'open') game = act(cross, game, actionKey(legalActions(game.position).reduce((low, each) => (each.to > low.to ? each : low))));
  assert.equal(lessonState(cross, game), 'lost');
  assert.deepEqual(lessonWords(cross, game), ['The bot’s king crossed first.', 'Try it again.']);
});

test('what stands in the way is said while it does', () => {
  const two = lessonOf('two'), game = played('two', 'move:8:10');
  assert.deepEqual(lessonWords(two, game), ['One action left.', 'Use a different piece.']);
  assert.equal(lessonWords(two, game, { selection: boardSelection(10) })[0], 'That piece has acted.');
  assert.deepEqual(lessonWords(two, game, { selection: bankSelection('knight') }), [two.words]);
  assert.equal(lessonWords(two, game, { selection: bankSelection('knight'), refused: true })[0], 'Not there: a drop may not give checkmate.');
});

test('the captured bishop waits to be dropped, and the words say so', () => {
  const keep = lessonOf('keep'), game = played('keep', 'move:8:11');
  assert.deepEqual(game.position.banks[WHITE], ['bishop']);
  assert.deepEqual(lessonWords(keep, game), keep.then);
});

test('a check that cuts the two actions short is explained', () => {
  const two = lessonOf('two'), game = played('two', 'move:8:0');
  assert.equal(lessonState(two, game), 'open');
  assert.ok([...two.again, 'You are in check.'].includes(lessonWords(two, game)[0]));
});

test('finished exercises are remembered by name, and private storage is no error', () => {
  const kept = new Map(), storage = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value) };
  finishLesson('king', storage); finishLesson('drop', storage); finishLesson('king', storage);
  assert.deepEqual([...finishedLessons(storage)], ['king', 'drop']);
  const closed = { getItem() { throw new Error(); }, setItem() { throw new Error(); } };
  finishLesson('king', closed);
  assert.equal(finishedLessons(closed).size, 0);
});

test('every exercise is translated', () => {
  const words = LESSONS.flatMap(({ title, words, learned, missed, again, then }) => [title, words, learned, ...(missed ? [missed] : []), ...(again ?? []), ...(then ?? [])]);
  for (const text of [...words, 'Good.', 'Try it again.', 'Nobody wins this one.', 'The bot’s king crossed first.', 'The bot gave checkmate.', 'The bot wins this one.']) assert.notEqual(translateText(text, 'ja'), text);
});
