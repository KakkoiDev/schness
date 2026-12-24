/**
 * The Double time games and puzzles behind the library and puzzle pages.
 * Every ordered pair of levels 3 to 6 plays the same number of games, each after four random opening actions.
 *   node scripts/build-double-time-study.js [--games 40] [--workers 4]
 */
import { writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { variantRules } from '../src/variants.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { encodeAction } from '../src/library.js';
import { decodePuzzlePosition, encodePuzzlePosition, forcedMate, solutionLine } from '../src/puzzle.js';
import { randomFrom } from './measure-variant-results.js';

const VARIANT = 'double-time', LEVELS = [3, 4, 5, 6], OPENING = 4, CAP = 200, DEPTH = 3;
const rules = variantRules(VARIANT);

function playGame(engine, { seed, white, black }) {
  const random = randomFrom(seed);
  const line = [R.createInitialPosition(rules)], actions = [];
  while (actions.length < CAP) {
    const position = line.at(-1), result = R.getResult(position);
    if (result) return { result: result.type === 'win' ? result.winner[0] : 'p', actions, line };
    const legal = R.legalActions(position);
    let action = legal[Math.floor(random() * legal.length)];
    if (actions.length >= OPENING) {
      engine.newGame(engineRules(rules));
      action = engine.think(line, 1e9, position.turn === R.WHITE ? white : black).action;
    }
    actions.push(encodeAction(action));
    line.push(R.applyAction(position, action));
  }
  return { result: 'p', actions, line };
}

/** Forced mates at the start of a turn, from the moments before the game was won. */
function puzzlesIn(line) {
  const found = [], memo = new Map();
  for (let ply = line.length - 2; ply >= OPENING && ply >= line.length - 10; ply -= 1) {
    if (!line[ply].research.more) continue;
    const position = decodePuzzlePosition(encodePuzzlePosition(line[ply]), rules);
    const mate = forcedMate(position, DEPTH, memo);
    if (!mate) continue;
    found.push({
      ply, key: R.positionKey(position), mate: mate.moves, position: encodePuzzlePosition(position),
      solutions: mate.actions.map((action) => solutionLine(position, action, mate.moves, memo).map(encodeAction)),
    });
  }
  return found;
}

if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const each = Number(args.games ?? 40), workers = Number(args.workers ?? 4);
  const jobs = LEVELS.flatMap((white) => LEVELS.flatMap((black) => Array.from({ length: each }, () => ({ white, black }))))
    .map((job, index) => ({ ...job, index, seed: 10_000 + index }));
  const queue = [...jobs], played = [];
  await Promise.all(Array.from({ length: workers }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = queue.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', (game) => { played[game.index] = game; next(); });
    next();
  })));

  const unique = new Map();
  for (const game of played) {
    const key = JSON.stringify(game.actions), source = [1, game.index, `Level ${game.white}`, `Level ${game.black}`];
    if (unique.has(key)) unique.get(key).sources.push(source);
    else unique.set(key, { id: unique.size + 1, result: game.result, plies: game.actions.length, actions: game.actions, sources: [source], puzzles: game.puzzles });
  }
  const byKey = new Map();
  for (const { id, puzzles } of unique.values()) {
    for (const { key, ply, ...puzzle } of puzzles) {
      if (byKey.has(key)) byKey.get(key).sources.push([id, ply]);
      else byKey.set(key, { ...puzzle, sources: [[id, ply]] });
    }
  }
  const games = [...unique.values()].map(({ puzzles, ...game }) => game);
  const puzzles = [...byKey.values()].sort((a, b) => a.mate - b.mate).map((puzzle, index) => ({ id: index + 1, ...puzzle }));
  const counts = Object.fromEntries([1, 2, 3, 4].map((mate) => [mate, puzzles.filter((puzzle) => puzzle.mate === mate).length]));
  await writeFile('data/double-time-games.json', `${JSON.stringify({ schema: 1, variant: VARIANT, records: played.length, uniqueGames: games.length, duplicatesRemoved: played.length - games.length, games })}\n`);
  await writeFile('data/double-time-puzzles.json', `${JSON.stringify({ schema: 1, variant: VARIANT, counts, puzzles })}\n`);
  console.log(played.length, 'games', games.length, 'unique', counts);
} else {
  const engine = await deepEngine();
  parentPort.on('message', (job) => {
    const { line, ...game } = playGame(engine, job);
    parentPort.postMessage({ ...job, ...game, puzzles: game.result === 'p' ? [] : puzzlesIn(line) });
  });
}
