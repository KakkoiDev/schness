/** What the scripts that build a game's library and puzzles share: the files, the prover and a worker pool. `--variant` names the game. */
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { encodeAction } from '../src/library.js';
import { collectionFile } from '../src/variant-catalog.js';
import { decodePuzzlePosition } from '../src/puzzle.js';
import { viewKey } from '../src/puzzle-view.js';
import { engineRules } from '../src/deep-engine.js';
import { DEFAULT_VARIANT, variantRules } from '../src/variants.js';

export const options = () => Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
export const variant = options().variant ?? DEFAULT_VARIANT, rules = variantRules(variant);
const file = (kind) => new URL(`../${collectionFile(variant, kind)}`, import.meta.url);
const EMPTY = {
  games: { schema: 1, variant, records: 0, uniqueGames: 0, duplicatesRemoved: 0, games: [] },
  puzzles: { schema: 1, variant, counts: {}, puzzles: [] },
};
/** `kind` is games or puzzles. A game without a collection starts an empty one. */
export const read = async (kind) => { try { return JSON.parse(await readFile(file(kind), 'utf8')); } catch (error) { if (error.code === 'ENOENT') return EMPTY[kind]; throw error; } };
export const write = (kind, data) => writeFile(file(kind), `${JSON.stringify(data)}\n`);

const PROVER = fileURLToPath(new URL('../engine-deep/target/release/mates', import.meta.url)), PIECES = ['rook', 'bishop', 'knight'];

function decodeStep(text) {
  const [a, to] = text.slice(1).split('-').map(Number);
  return encodeAction(text[0] === 'd' ? { type: 'drop', piece: PIECES[a - 1], to } : { type: 'move', from: a, to });
}

/** `{ mate, solutions }` for each encoded position, or null without a mate in `deepest` actions, or where another way to win is as fast. Needs `cargo build --release --bin mates`. */
export function prove(encoded, deepest, threads) {
  const input = encoded.map((position) => {
    const { banks, turn } = decodePuzzlePosition(position, rules);
    const reserves = ['white', 'black'].flatMap((owner) => PIECES.map((piece) => banks[owner].filter((held) => held === piece).length));
    return [...position.b, ...reserves, turn === 'white' ? 0 : 1].join(' ');
  }).join('\n');
  const { capture, flags, tempo, limits, capacity } = engineRules(rules);
  const { stdout, stderr, status } = spawnSync(PROVER, [deepest, threads, capture, flags, tempo, limits, capacity].map(String), { input, encoding: 'utf8', maxBuffer: 2 ** 30 });
  if (status !== 0) throw new Error(stderr || `${PROVER} did not run`);
  return stdout.trim().split('\n').map((line) => {
    const [mate, ...solutions] = line.split(' ');
    return mate === '0' ? null : { mate: Number(mate), solutions: solutions.map((solution) => solution.split(',').map(decodeStep)) };
  });
}

/** Appends puzzles the set does not have from any side, and leaves every puzzle in it with its number. */
export async function addPuzzles(found) {
  const collection = await read('puzzles'), known = new Set(collection.puzzles.map(({ position }) => viewKey(position)));
  for (const puzzle of found) {
    const key = viewKey(puzzle.position);
    if (known.has(key)) continue;
    known.add(key);
    collection.puzzles.push({ id: collection.puzzles.length + 1, ...puzzle });
  }
  collection.counts = Object.fromEntries([1, 2, 3, 4, 5, 6].map((mate) => [mate, collection.puzzles.filter((puzzle) => puzzle.mate === mate).length]));
  await write('puzzles', collection);
  return collection.counts;
}

/** Sends each job to one of `workers` copies of a script; answers come back in the order of the jobs. */
export async function inWorkers(script, jobs, workers) {
  const answers = [];
  let started = 0;
  await Promise.all(Array.from({ length: workers }, () => new Promise((finish, fail) => {
    const worker = new Worker(new URL(script));
    let index;
    const next = () => {
      if (started >= jobs.length) { worker.terminate(); return finish(); }
      index = started;
      started += 1;
      worker.postMessage(jobs[index]);
    };
    worker.on('error', fail);
    worker.on('message', (answer) => { answers[index] = answer; next(); });
    next();
  })));
  return answers;
}
