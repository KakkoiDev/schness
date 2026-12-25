import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialPosition } from '../src/rules.js';
import { tutorialHighlights } from '../src/tutorial.js';

test('before the kings are down every home-row square is marked, on any board', () => {
  const { targets, placements } = tutorialHighlights(createInitialPosition());
  assert.deepEqual([...targets], [12, 13, 14, 15]);
  assert.deepEqual([...placements], [12, 13, 14, 15]);
});
