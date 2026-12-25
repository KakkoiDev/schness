import test from 'node:test';
import assert from 'node:assert/strict';
import { WHITE, createInitialPosition, getResult, legalActions } from '../src/rules.js';
import { LESSONS, lessonPosition, lessonState, tutorialHighlights } from '../src/tutorial.js';
import { playOn } from '../src/match.js';
import { translateText } from '../src/i18n.js';

const started = (lesson) => { const position = lessonPosition(lesson); return { position, history: [], timeline: [position] }; };
const allowed = (lesson, { position }) => legalActions(position).filter(lesson.allows);

test('every step opens with White to act and something it allows', () => {
  assert.equal(LESSONS.length, 6);
  for (const lesson of LESSONS) {
    const game = started(lesson);
    assert.equal(game.position.turn, WHITE, lesson.title);
    assert.equal(lessonState(lesson, game), 'open');
    assert.ok(allowed(lesson, game).length > 0, lesson.title);
  }
});

test('whatever a step allows ends that step, and only the last can win, by crossing', () => {
  for (const lesson of LESSONS) {
    let games = [started(lesson)];
    for (let action = 0; action < lesson.count; action += 1) {
      games = games.flatMap((game) => (lessonState(lesson, game) === 'open' ? allowed(lesson, game).map((next) => playOn(game, next)) : [game]));
    }
    for (const game of games) {
      assert.notEqual(lessonState(lesson, game), 'open', lesson.title);
      assert.equal(getResult(game.position)?.reason, lesson === LESSONS.at(-1) ? 'crossing' : undefined, lesson.title);
    }
  }
});

test('giving check with the first of two actions ends the turn there', () => {
  const lesson = LESSONS[3], game = playOn(started(lesson), { type: 'move', from: 8, to: 0 });
  assert.equal(lessonState(lesson, game), 'cut');
});

test('the captured bishop joins the reserve, beside the one already there', () => {
  const lesson = LESSONS[4], game = started(lesson), taking = allowed(lesson, game);
  assert.deepEqual(taking.map(({ from, to }) => [from, to]), [[8, 11]]);
  assert.equal(playOn(game, taking[0]).position.banks[WHITE].filter((piece) => piece === 'bishop').length, 2);
});

test('before the kings are down every home-row square is marked, on any board', () => {
  const { targets, placements } = tutorialHighlights(createInitialPosition());
  assert.deepEqual([...targets], [12, 13, 14, 15]);
  assert.deepEqual([...placements], [12, 13, 14, 15]);
});

test('every step is translated', () => {
  for (const text of LESSONS.flatMap(({ title, words }) => [title, words])) assert.notEqual(translateText(text, 'ja'), text);
});
