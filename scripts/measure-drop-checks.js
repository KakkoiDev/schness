/**
 * Double time as it is, against Double time where a drop may give check (which ends the turn, as any check does).
 * Same method as measure-variant-results.js: four random opening actions, one fixed level against itself, 200 actions at most.
 *   node scripts/measure-drop-checks.js [--levels 3,5] [--games 400] [--workers 4] [--from 0] [--out file]
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import * as R from '../src/rules.js';
import { variantRules } from '../src/variants.js';
import { deepEngine, engineRules } from '../src/deep-engine.js';
import { randomFrom } from './measure-variant-results.js';

const OPENING = 4, CAP = 200, RULES = { quiet: variantRules('double-time'), checking: { ...variantRules('double-time'), allowCheckingDrops: true } };

function play(engine, rules, seed, level) {
  const random = randomFrom(seed), line = [R.createInitialPosition(rules)], count = { drops: 0, checks: 0, dropChecks: 0, choices: 0, chosen: 0 };
  for (;;) {
    const position = line.at(-1), result = R.getResult(position), last = line.length - 1;
    if (result || last >= CAP) {
      return { ...count, actions: last, winner: result?.type === 'win' ? result.winner : 'draw', reason: result?.reason ?? 'cap', mateBy: result?.reason === 'checkmate' ? count.last : null };
    }
    const legal = R.legalActions(position);
    let action;
    if (line.length <= OPENING) action = legal[Math.floor(random() * legal.length)];
    else {
      engine.newGame(engineRules(rules));
      action = engine.think(line, 1e9, level).action;
      count.choices += legal.length; count.chosen += 1;
    }
    const next = R.applyAction(position, action);
    if (next.phase === 'play' && action.type !== 'place-king') {
      const check = R.isInCheck(next, R.opponent(position.turn));
      count.drops += action.type === 'drop'; count.checks += check; count.dropChecks += check && action.type === 'drop';
      count.last = action.type;
    }
    line.push(next);
  }
}

if (isMainThread) {
  const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
  const levels = (args.levels ?? '3,5').split(',').map(Number), games = Number(args.games ?? 400), first = Number(args.from ?? 0);
  const jobs = levels.flatMap((level) => Object.keys(RULES).flatMap((id) => Array.from({ length: Math.ceil(games / 10) }, (_, i) => ({ id, level, from: first + i * 10, to: first + Math.min(games, i * 10 + 10) }))));
  const rows = {};
  await Promise.all(Array.from({ length: Number(args.workers ?? 4) }, () => new Promise((done, fail) => {
    const worker = new Worker(new URL(import.meta.url));
    const next = () => { const job = jobs.shift(); if (job) worker.postMessage(job); else { worker.terminate(); done(); } };
    worker.on('error', fail);
    worker.on('message', ({ key, played }) => { (rows[key] ??= []).push(...played); next(); });
    next();
  })));
  const report = Object.fromEntries(Object.entries(rows).sort().map(([key, played]) => {
    const sum = (name) => played.reduce((total, game) => total + game[name], 0), won = (who) => played.filter((game) => game.winner === who).length;
    const lengths = played.map((game) => game.actions).sort((a, b) => a - b), at = (part) => lengths[Math.floor((lengths.length - 1) * part)];
    const mates = played.filter((game) => game.mateBy), percent = (part, whole) => Math.round(1000 * part / whole) / 10;
    return [key, { games: played.length, white: won('white'), draw: won('draw'), black: won('black'), p10: at(0.1), median: at(0.5), p90: at(0.9), mates: mates.length,
      'mate by drop %': percent(mates.filter((game) => game.mateBy === 'drop').length, mates.length), 'checks/game': Math.round(10 * sum('checks') / played.length) / 10,
      'drops that check %': percent(sum('dropChecks'), sum('drops')), choices: Math.round(10 * sum('choices') / sum('chosen')) / 10 }];
  }));
  console.table(report);
  if (args.out) await writeFile(args.out, `${JSON.stringify({ games, from: first, opening: OPENING, cap: CAP, report }, null, 1)}\n`);
} else {
  const engine = await deepEngine();
  parentPort.on('message', ({ id, level, from, to }) => {
    const played = [];
    for (let seed = from; seed < to; seed += 1) played.push(play(engine, RULES[id], seed + 1, level));
    parentPort.postMessage({ key: `level ${level} ${id}`, played });
  });
}
