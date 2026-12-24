import { botPause } from './settings.js';

/** Long enough for a captured piece to land before the next action starts. */
const PAUSE = 800;

/**
 * Holds a bot's answer until `PAUSE` has passed since it was asked, so each of its
 * actions can be followed. Time spent thinking counts. `answer` must drop a stale request itself.
 */
export function createPace() {
  let asked = 0;
  return {
    asked() { asked = performance.now(); },
    hold: (answer) => (event) => {
      const left = botPause() ? asked + PAUSE - performance.now() : 0;
      if (left > 0) setTimeout(answer, left, event);
      else answer(event);
    },
  };
}
