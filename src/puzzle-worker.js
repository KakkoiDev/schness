import { deepEngine, engineRules } from './deep-engine.js';
import { lineThrough } from './puzzle.js';

/**
 * Finds out whether an unlisted action still mates in time, off the page's thread. The engine takes a
 * moment. JavaScript gives the same answer without it, but can take seconds.
 */
self.onmessage = async ({ data: { position, action, moves } }) => {
  let line;
  try {
    const engine = await deepEngine(await (await fetch(new URL('../assets/deep.wasm', import.meta.url))).arrayBuffer());
    engine.newGame(engineRules(position.rules));
    line = engine.lineThrough(position, action, moves);
  } catch { line = lineThrough(position, action, moves); }
  self.postMessage(line);
};
