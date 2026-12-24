import test from 'node:test';
import assert from 'node:assert/strict';
import { botRequest, controllerSearch } from '../src/arena.js';
import { LEVEL_DEPTH, levelDepth } from '../src/watch.js';
import { TOURNAMENT_AI } from '../src/tournament.js';
import {
  AI_DEPTHS, DEFAULT_SOUND, botDifficulty, clockMode, difficultyDepth, normalizeSound,
  rulesSeen, setBotDifficulty, setClockMode, setRulesSeen, setSoundSettings,
  soundSettings,
} from '../src/settings.js';

function fakeStorage(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, value),
  };
}

const hostile = {
  getItem() { throw new Error('blocked'); },
  setItem() { throw new Error('blocked'); },
};

test('the rules flag round-trips and defaults to unseen', () => {
  const storage = fakeStorage();
  assert.equal(rulesSeen(storage), false);
  setRulesSeen(true, storage);
  assert.equal(rulesSeen(storage), true);
});

test('bot strength defaults to level 3 and rejects nonsense', () => {
  const storage = fakeStorage();
  assert.equal(botDifficulty(storage), 'level 3');
  setBotDifficulty('level 5', storage);
  assert.equal(botDifficulty(storage), 'level 5');
  setBotDifficulty('wizard', storage);
  assert.equal(botDifficulty(storage), 'level 3');
});

test('strength maps to a search depth, with learning shallowest', () => {
  assert.ok(difficultyDepth('learning') < difficultyDepth('steady'));
  assert.ok(difficultyDepth('steady') < difficultyDepth('sharp'));
  assert.equal(difficultyDepth(undefined), difficultyDepth('steady'));
});

test('live, spectator, editor, and tournament agree on each AI depth', () => {
  assert.equal(LEVEL_DEPTH, AI_DEPTHS);
  for (const [name, depth] of Object.entries(AI_DEPTHS)) {
    assert.equal(difficultyDepth(name), depth);
    assert.equal(levelDepth(name), depth);
    assert.equal(controllerSearch(name).depth, depth);
    assert.equal(TOURNAMENT_AI[name].depth, depth);
  }
});

test('the clock defaults to untimed', () => {
  const storage = fakeStorage();
  assert.equal(clockMode(storage), 'untimed');
  setClockMode('3+2', storage);
  assert.equal(clockMode(storage), '3+2');
});

test('every sound cue is off until it is asked for', () => {
  const storage = fakeStorage();
  assert.deepEqual(soundSettings(storage), DEFAULT_SOUND);
  setSoundSettings({ move: true, capture: 'yes' }, storage);
  assert.deepEqual(soundSettings(storage), { ...DEFAULT_SOUND, move: true });
  assert.deepEqual(normalizeSound(null), DEFAULT_SOUND);
});

test('unreadable storage falls back to defaults rather than throwing', () => {
  assert.equal(rulesSeen(hostile), false);
  assert.equal(botDifficulty(hostile), 'level 3');
  assert.equal(clockMode(hostile), 'untimed');
  assert.deepEqual(soundSettings(hostile), DEFAULT_SOUND);
  assert.equal(setRulesSeen(true, hostile), true);
});

test('corrupt stored sound settings fall back to defaults', () => {
  assert.deepEqual(soundSettings(fakeStorage({ 'schness-sound': '{oh no' })), DEFAULT_SOUND);
});

test('the bot plays level 3 until another level is chosen, and Deep is told the whole game', () => {
  const storage = fakeStorage();
  assert.equal(botDifficulty(storage), 'level 3');
  setBotDifficulty('level 1', storage);
  assert.equal(botDifficulty(storage), 'level 1');
  const [first, second, last] = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(botRequest('deep', [first, second, last]).past, [first, second]);
  assert.equal(botRequest('deep', [first, second, last]).position, last);
  assert.equal('past' in botRequest('sharp', [first, last]), false);
  assert.equal(botRequest('human', [first]), null);
});
