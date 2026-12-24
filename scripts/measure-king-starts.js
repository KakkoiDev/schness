/**
 * How fair a ruleset is once players choose well. Plays every one of the 16 king placements, then lets White pick the
 * square whose worst answer costs least and Black pick that answer. After the kings, one action in ten is random, so games differ.
 *   node scripts/measure-king-starts.js [--rules checking] [--levels 5,6] [--games 60] [--workers 4] [--from 0] [--out file]
 */
import { writeFile } from 'node:fs/promises';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { variantRules } from '../src/variants.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { randomFrom } from './measure-variant-results.js';

const CAP = 200, NOISE = 0.1, double = variantRules('double-time');
const checking = { ...double, allowCheckingDrops: true };
// 'two-first' is not a rule of the site: White's first turn has two actions, like every other.
const RULES = { quiet: double, checking, 'checking-two-first': checking };

const withTwo = (position) => ({ ...position, research: { ...position.research, more: 1 } });

function play(engine, id, seed, level, kings) {
  const rules = RULES[id];
  const random = randomFrom(seed), line = [R.createInitialPosition(rules)];
  for (const to of kings) line.push(R.applyAction(line.at(-1), { type: 'place-king', to }));
  if (id.endsWith('two-first')) line.push(withTwo(line.pop()));
  for (;;) {
    const position = line.at(-1), result = R.getResult(position);
    if (result || line.length > CAP) return result?.type === 'win' ? result.winner : 'draw';
    let action;
    if (random() < NOISE) { const legal = R.legalActions(position); action = legal[Math.floor(random() * legal.length)]; }
    else { engine.newGame(engineRules(rules)); action = engine.think(line, 1e9, level).action; }
    line.push(R.applyAction(position, action));
  }
}

if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const levels = (args.levels ?? '5,6').split(',').map(Number), games = Number(args.games ?? 60), first = Number(args.from ?? 0), names = (args.rules ?? 'checking').split(',');
  const jobs = names.flatMap((id) => levels.flatMap((level) => [12, 13, 14, 15].flatMap((white) => [0, 1, 2, 3].map((black) => ({ id, level, kings: [white, black], games, first })))));
  const table = {};
  await Promise.all(Array.from({ length: Number(args.workers ?? 4) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = jobs.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', ({ id, level, kings: [white, black], score }) => { ((table[`${id} level ${level}`] ??= {})[`abcd`[white % 4] + 1] ??= {})[`abcd`[black] + 4] = score; next(); });
    next();
  })));
  const report = {};
  for (const [name, rows] of Object.entries(table).sort()) {
    const cells = Object.values(rows).flatMap((row) => Object.values(row));
    const choices = Object.entries(rows).map(([white, row]) => [white, ...Object.entries(row).sort((a, b) => a[1] - b[1])[0]]).sort((a, b) => b[2] - a[2]);
    report[name] = { white: rows, average: cells.reduce((a, b) => a + b) / cells.length, best: choices[0] };
    console.log(name, `| all starts ${report[name].average.toFixed(1)}% White | best choices: White ${choices[0][0]}, Black ${choices[0][1]}: ${choices[0][2].toFixed(1)}%`);
    console.table(rows);
  }
  if (args.out) await writeFile(args.out, `${JSON.stringify({ games, from: first, noise: NOISE, report }, null, 1)}\n`);
} else {
  const engine = await deepEngine();
  parentPort.on('message', (job) => {
    let score = 0;
    for (let i = 0; i < job.games; i += 1) { const winner = play(engine, job.id, job.first + i + 1, job.level, job.kings); score += winner === 'white' ? 1 : winner === 'draw' ? 0.5 : 0; }
    parentPort.postMessage({ ...job, score: Math.round(1000 * score / job.games) / 10 });
  });
}
