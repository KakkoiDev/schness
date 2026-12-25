/**
 * How fair a ruleset is once players choose well. Plays every one of the 16 king placements, then lets whoever places
 * first pick the square whose worst answer costs least, and the other pick that answer. The chosen placement is played
 * again (`--again`) with other seeds: picking the extremes of noisy scores flatters them. After the kings, one action in
 * ten is random, so games differ. A rule is one of `RULES` or any variant id, mixes included.
 *   node scripts/measure-king-starts.js [--rules checking,mix-2kcx] [--again 200] [--levels 5,6] [--games 60] [--workers 4] [--from 0] [--orders both] [--out file]
 * The same 16 placements answer for either player placing first: `--orders both` reports both.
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

const rulesOf = (id) => RULES[id] ?? variantRules(id);
const withTwo = (position) => ({ ...position, research: { ...position.research, more: 1 } });

function play(engine, id, seed, level, kings) {
  const rules = rulesOf(id);
  const random = randomFrom(seed), line = [R.createInitialPosition(rules)];
  while (line.at(-1).phase.startsWith('place-')) {
    line.push(R.applyAction(line.at(-1), { type: 'place-king', to: kings[line.at(-1).phase === 'place-white-king' ? 0 : 1] }));
  }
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

/** The placement two good players reach, and White's score there. */
function chosenWell(rows, blackFirst) {
  const cells = Object.entries(rows).flatMap(([white, row]) => Object.entries(row).map(([black, score]) => [white, black, score]));
  const first = blackFirst ? 1 : 0, sign = blackFirst ? -1 : 1;
  const answers = [...new Set(cells.map((cell) => cell[first]))].map((square) => cells.filter((cell) => cell[first] === square).sort((a, b) => sign * (a[2] - b[2]))[0]);
  return answers.sort((a, b) => sign * (b[2] - a[2]))[0];
}

if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const levels = (args.levels ?? '5,6').split(',').map(Number), games = Number(args.games ?? 60), first = Number(args.from ?? 0), names = (args.rules ?? 'checking').split(',');
  const jobs = names.flatMap((id) => levels.flatMap((level) => [12, 13, 14, 15].flatMap((white) => [0, 1, 2, 3].map((black) => ({ id, level, kings: [white, black], games, first })))));
  const table = {}, again = {};
  const run = (jobs, keep) => Promise.all(Array.from({ length: Number(args.workers ?? 4) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = jobs.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', (job) => { keep(job); next(); });
    next();
  })));
  await run(jobs, ({ id, level, kings: [white, black], score }) => {
    ((table[`${id} level ${level}`] ??= {})[`abcd`[white % 4] + 1] ??= {})[`abcd`[black] + 4] = score;
  });
  const orders = (name) => (args.orders === 'both' ? [false, true] : [rulesOf(name.split(' ')[0]).kings === 'black-first']);
  const well = Object.fromEntries(Object.entries(table).flatMap(([name, rows]) => orders(name).map((blackFirst) => [`${name} ${blackFirst ? 'black' : 'white'} first`, chosenWell(rows, blackFirst)])));
  const block = 20, more = Math.ceil(Number(args.again ?? 200) / block);
  await run(Object.entries(well).flatMap(([name, [white, black]]) => Array.from({ length: more }, (_, i) => ({ name, id: name.split(' ')[0],
    level: Number(name.split(' ')[2]), kings: ['abcd'.indexOf(white[0]) + 12, 'abcd'.indexOf(black[0])], games: block, first: 100_000 + i * block }))),
  ({ name, score }) => (again[name] ??= []).push(score));
  const report = {};
  for (const [name, best] of Object.entries(well).sort()) {
    const rows = table[name.split(' ').slice(0, 3).join(' ')];
    const cells = Object.values(rows).flatMap((row) => Object.values(row));
    const mean = (all) => all.reduce((a, b) => a + b, 0) / all.length;
    report[name] = { white: rows, average: mean(cells), best, again: mean(again[name]) };
    console.log(name, `| all starts ${mean(cells).toFixed(1)}% White | best choices: White ${best[0]}, Black ${best[1]}: ${best[2].toFixed(1)}%, played again ${mean(again[name]).toFixed(1)}%`);
    if (args.table) console.table(rows);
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
