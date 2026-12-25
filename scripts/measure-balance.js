/**
 * Which rule makes checking drops fair once players choose their king squares well? Plays all 16 king placements and
 * pools mirror images, which are the same game. Squares are chosen on half of the games and scored on the other half.
 *   node scripts/measure-balance.js [--rules checking,one-one] [--level 5] [--games 80] [--workers 4] [--from 0] [--out file]
 */
import { writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { variantRules } from '../src/variants.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { randomFrom } from './measure-variant-results.js';

const CAP = 200, NOISE = 0.1, quiet = variantRules('double-time'), checking = { ...quiet, allowCheckingDrops: true };
// Only `quiet` is a rule of the site. `limits` is a switch of the engine; `more` is how many extra actions Black's first turn has.
const RULES = {
  quiet: { rules: quiet }, checking: { rules: checking }, 'one-one': { rules: checking, more: 0 },
  'first-action-quiet': { rules: checking, limits: 1 << 7 }, 'after-enemy-drop': { rules: checking, limits: 1 << 9 },
  'after-two-drops-each': { rules: checking, limits: 1 << 11 }, 'one-check-each': { rules: checking, limits: 1 << 12 },
  'no-drop-mate': { rules: checking, limits: 1 << 14 },
  'no-drop-mate-once': { rules: checking, limits: 1 << 14 | 1 << 12 }, 'no-drop-mate-after-two': { rules: checking, limits: 1 << 14 | 1 << 11 },
};

function play(engine, id, seed, level, kings) {
  const { rules, limits = 0, more } = RULES[id], codes = { ...engineRules(rules), limits };
  const random = randomFrom(seed), line = [R.createInitialPosition(rules)];
  for (const to of kings) line.push(R.applyAction(line.at(-1), { type: 'place-king', to }));
  for (;;) {
    const position = line.at(-1), result = R.getResult(position), over = (winner) => ({ winner, length: line.length - 3 });
    if (result || line.length > CAP) return over(result?.type === 'win' ? result.winner : 'draw');
    engine.newGame(codes);
    // The engine's own list: `rules.js` does not know these limits.
    const legal = engine.expand(position);
    if (!legal.length) return over(R.isInCheck(position, position.turn) ? (position.turn === 'white' ? 'black' : 'white') : 'draw');
    const action = random() < NOISE ? legal[Math.floor(random() * legal.length)].action : engine.think(line, 1e9, level).action;
    const next = R.applyAction(position, action);
    line.push(line.length === 3 && more !== undefined ? { ...next, research: { ...next.research, more } } : next);
  }
}

/** Picks squares on `known`, reports White's share on `fresh`. Tables are [white file][black file]. */
function protocols(known, fresh) {
  const files = [0, 1, 2, 3], best = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a));
  const answer = (w) => best(files, (b) => -known[w][b]), reply = (b) => best(files, (w) => known[w][b]);
  const w = best(files, (x) => known[x][answer(x)]), b = best(files, (x) => -known[reply(x)][x]);
  const [cw, cb] = best(files.flatMap((x) => files.map((y) => [x, y])), ([x, y]) => -Math.abs(known[x][y] - 50));
  return { whiteFirst: fresh[w][answer(w)], blackFirst: fresh[reply(b)][b], chooser: known[cw][cb] >= 50 ? fresh[cw][cb] : 100 - fresh[cw][cb] };
}

if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const level = Number(args.level ?? 5), games = Number(args.games ?? 80), from = Number(args.from ?? 0), names = (args.rules ?? 'checking').split(',');
  const jobs = names.flatMap((id) => [0, 1, 2, 3].flatMap((w) => [0, 1, 2, 3].map((b) => ({ id, level, w, b, games, from: from + (w * 4 + b) * 100000 }))));
  const sums = Object.fromEntries(names.map((id) => [id, { halves: [0, 1].map(() => Array.from({ length: 4 }, () => [0, 0, 0, 0])), lengths: [] }]));
  await Promise.all(Array.from({ length: Number(args.workers ?? 4) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = jobs.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', ({ id, w, b, score, lengths }) => {
      score.forEach((points, half) => { sums[id].halves[half][w][b] += points; sums[id].halves[half][3 - w][3 - b] += points; });
      sums[id].lengths.push(...lengths);
      next();
    });
    next();
  })));
  const report = {};
  for (const id of names) {
    const share = sums[id].halves.map((table) => table.map((row) => row.map((points) => 100 * points / games)));
    const both = share[0].map((row, w) => row.map((x, b) => (x + share[1][w][b]) / 2));
    const [one, two] = [protocols(share[0], share[1]), protocols(share[1], share[0])], round = (x) => Math.round(x * 10) / 10;
    report[id] = {
      average: round(both.flat().reduce((a, b) => a + b) / 16), lowest: round(Math.min(...both.flat())), highest: round(Math.max(...both.flat())),
      ...Object.fromEntries(Object.keys(one).map((key) => [key, round((one[key] + two[key]) / 2)])),
      median: sums[id].lengths.sort((a, b) => a - b)[sums[id].lengths.length >> 1], table: both.map((row) => row.map(round)),
    };
  }
  console.log(`Level ${level}, ${games * 2} games a start. White's share; for "chooser", the share of who picks a side.`);
  console.table(Object.fromEntries(Object.entries(report).map(([id, { table, ...rest }]) => [id, rest])));
  if (args.out) await writeFile(args.out, `${JSON.stringify({ level, gamesPerPlacement: games, from, noise: NOISE, report }, null, 1)}\n`);
} else {
  const engine = await deepEngine();
  parentPort.on('message', (job) => {
    const score = [0, 0], lengths = [];
    for (let i = 0; i < job.games; i += 1) {
      const { winner, length } = play(engine, job.id, job.from + i + 1, job.level, [12 + job.w, job.b]);
      score[i % 2] += winner === 'white' ? 1 : winner === 'draw' ? 0.5 : 0;
      lengths.push(length);
    }
    parentPort.postMessage({ ...job, score, lengths });
  });
}
