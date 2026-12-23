import test from 'node:test';
import assert from 'node:assert/strict';
import { humanSeatControllers } from '../src/arena.js';
test('switching human sides preserves bot difficulty', () => {
  for (const bot of ['learning', 'level 5', 'deep']) {
    assert.deepEqual(humanSeatControllers('black', 'human', bot), { white: bot, black: 'human' });
    assert.deepEqual(humanSeatControllers('white', bot, 'human'), { white: 'human', black: bot });
    assert.deepEqual(humanSeatControllers('watch', 'human', bot), { white: bot, black: bot });
  }
});
test('two human seats fall back to a level 3 opponent', () => {
  assert.deepEqual(humanSeatControllers('black', 'human', 'human'), { white: 'level 3', black: 'human' });
});

test('watching puts a bot in the human seat and leaves the other bot alone', () => {
  assert.deepEqual(humanSeatControllers('watch', 'human', 'sharp'), { white: 'sharp', black: 'sharp' });
  assert.deepEqual(humanSeatControllers('watch', 'learning', 'human'), { white: 'learning', black: 'learning' });
  assert.deepEqual(humanSeatControllers('watch', 'learning', 'sharp'), { white: 'learning', black: 'sharp' });
});
