/**
 * Adds bot games to the Double time library. `extend-puzzles.js` then finds the puzzles in them.
 * Every ordered pair of levels 3 to 6 plays the same number of games, each after four random opening actions.
 * A game without a winner after 200 actions is left out. Games already there keep their numbers: puzzles, links and the library's picks point at them.
 *   node scripts/build-double-time-study.js [--games 40] [--workers 4]
 */
import { isMainThread, parentPort } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { encodeAction } from '../src/library.js';
import { inWorkers, options, read, rules, write } from './double-time-puzzles.js';
import { randomFrom } from './measure-variant-results.js';

const LEVELS = [3, 4, 5, 6], PAIRS = LEVELS.flatMap((white) => LEVELS.map((black) => ({ white, black })));
const OPENING = 4, CAP = 200;

function playGame(engine, { seed, white, black }) {
  const random = randomFrom(seed);
  const line = [R.createInitialPosition(rules)], actions = [];
  while (actions.length < CAP) {
    const position = line.at(-1), result = R.getResult(position);
    if (result) return { result: result.winner[0], actions };
    const legal = R.legalActions(position);
    let action = legal[Math.floor(random() * legal.length)];
    if (actions.length >= OPENING) {
      engine.newGame(engineRules(rules));
      action = engine.think(line, 1e9, position.turn === R.WHITE ? white : black).action;
    }
    actions.push(encodeAction(action));
    line.push(R.applyAction(position, action));
  }
  return { actions };
}

if (isMainThread) {
  const args = options(), library = await read('double-time-games'), first = library.records;
  // The seed is the game's place in the record, so a second run plays new games and never the old ones.
  const jobs = Array.from({ length: Number(args.games ?? 40) * PAIRS.length }, (_, index) => ({ ...PAIRS[index % PAIRS.length], index: first + index, seed: 10_000 + first + index }));
  const played = await inWorkers(import.meta.url, jobs, Number(args.workers ?? 4));
  const unique = new Map(library.games.map((game) => [JSON.stringify(game.actions), game]));
  let id = library.games.at(-1).id, duplicatesRemoved = library.duplicatesRemoved;
  for (const { index, white, black, result, actions } of played) {
    if (!result) continue;
    const key = JSON.stringify(actions), source = [1, index, `Level ${white}`, `Level ${black}`];
    if (unique.has(key)) { unique.get(key).sources.push(source); duplicatesRemoved += 1; continue; }
    unique.set(key, { id: id += 1, result, plies: actions.length, actions, sources: [source] });
  }
  const games = [...unique.values()], records = first + played.length;
  await write('double-time-games', { ...library, records, uniqueGames: games.length, duplicatesRemoved, games });
  console.log(records, 'games', games.length, 'unique');
} else {
  const engine = await deepEngine();
  parentPort.on('message', (job) => parentPort.postMessage({ ...job, ...playGame(engine, job) }));
}
