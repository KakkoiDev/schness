/**
 * How often each ruleset is won by White, won by Black or drawn when one bot level plays itself.
 * Fixed depth, so the result does not depend on how busy the machine is.
 *   node scripts/measure-variant-results.js [--level 5] [--games 400] [--workers 4] [--only id,id] [--out file]
 *     [--opening 4] random first actions, [--noise 0] the share of later actions that are random
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { VARIANT_IDS, variantRules } from '../src/variants.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { hiddenSetupPlacements } from '../src/tournament.js';

const CAP = 200;

export function randomFrom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playGame(engine, rules, seed, level, opening, noise) {
  const random = randomFrom(seed);
  const line = [R.createInitialPosition(rules)];
  const push = (action) => line.push(R.applyAction(line.at(-1), action));
  while (line.length <= CAP) {
    const position = line.at(-1), result = R.getResult(position);
    if (result) return { winner: result.type === 'win' ? result.winner : 'draw', reason: result.reason, actions: line.length - 1 };
    if (position.phase === 'setup' && rules.hiddenSetup) {
      const king = (owner) => position.board.findIndex((o) => o?.owner === owner && o.piece === 'king');
      const armies = hiddenSetupPlacements({ white: king('white'), black: king('black') }, seed);
      for (let slot = 0; slot < 3; slot += 1) for (const side of ['white', 'black']) push(armies[side][slot]);
      continue;
    }
    if (line.length <= opening || (noise && random() < noise)) {
      const legal = R.legalActions(position);
      push(legal[Math.floor(random() * legal.length)]);
      continue;
    }
    engine.newGame(engineRules(rules));
    push(engine.think(line, 1e9, level).action);
  }
  return { winner: 'draw', reason: 'cap', actions: CAP };
}

const isProgram = process.argv[1] === fileURLToPath(import.meta.url);
if (isProgram && isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const level = Number(args.level ?? 5), games = Number(args.games ?? 400), workers = Number(args.workers ?? 4);
  const opening = Number(args.opening ?? 4), noise = Number(args.noise ?? 0);
  const ids = args.only ? args.only.split(',') : [...VARIANT_IDS];
  const queue = ids.flatMap((id) => Array.from({ length: Math.ceil(games / 20) }, (_, i) => ({ id, from: i * 20, to: Math.min(games, i * 20 + 20), level, opening, noise })));
  const rows = Object.fromEntries(ids.map((id) => [id, { white: 0, black: 0, draw: 0, reasons: {}, lengths: [] }]));
  await Promise.all(Array.from({ length: workers }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = queue.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', ({ id, played }) => {
      for (const { winner, reason, actions } of played) {
        rows[id][winner] += 1;
        rows[id].reasons[reason] = (rows[id].reasons[reason] ?? 0) + 1;
        rows[id].lengths.push(actions);
      }
      next();
    });
    next();
  })));
  const results = Object.fromEntries(ids.map((id) => {
    const { lengths, ...row } = rows[id];
    return [id, { ...row, median: lengths.sort((a, b) => a - b)[lengths.length >> 1] }];
  }));
  const report = { level, games, opening, ...(noise ? { noise } : {}), cap: CAP, results };
  if (args.out) await writeFile(args.out, `${JSON.stringify(report, null, 1)}\n`);
  console.table(Object.fromEntries(Object.entries(results).map(([id, { white, black, draw, median }]) => [id, { white, black, draw, median }])));
} else if (isProgram) {
  const engine = await deepEngine();
  parentPort.on('message', ({ id, from, to, level, opening, noise }) => {
    const played = [];
    for (let seed = from; seed < to; seed += 1) played.push(playGame(engine, variantRules(id), seed + 1, level, opening, noise));
    parentPort.postMessage({ id, played });
  });
}
