/** What the scripts that build the Double time games and puzzles share: the files, the prover and a worker pool. */
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { encodeAction } from '../src/library.js';
import { decodePuzzlePosition } from '../src/puzzle.js';
import { viewKey } from '../src/puzzle-view.js';
import { variantRules } from '../src/variants.js';

export const rules = variantRules('double-time');
export const read = async (name) => JSON.parse(await readFile(new URL(`../data/${name}.json`, import.meta.url), 'utf8'));
export const write = (name, data) => writeFile(new URL(`../data/${name}.json`, import.meta.url), `${JSON.stringify(data)}\n`);
export const options = () => Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));

const PROVER = fileURLToPath(new URL('../engine-deep/target/release/mates', import.meta.url)), PIECES = ['rook', 'bishop', 'knight'];

function decodeStep(text) {
  const [a, to] = text.slice(1).split('-').map(Number);
  return encodeAction(text[0] === 'd' ? { type: 'drop', piece: PIECES[a - 1], to } : { type: 'move', from: a, to });
}

/** `{ mate, solutions }` for each encoded position, or null without a mate in `deepest` actions. Needs `cargo build --release --bin mates`. */
export function prove(encoded, deepest, threads) {
  const input = encoded.map((position) => {
    const { banks, turn } = decodePuzzlePosition(position, rules);
    const reserves = ['white', 'black'].flatMap((owner) => PIECES.map((piece) => banks[owner].filter((held) => held === piece).length));
    return [...position.b, ...reserves, turn === 'white' ? 0 : 1].join(' ');
  }).join('\n');
  const { stdout, stderr, status } = spawnSync(PROVER, [deepest, threads].map(String), { input, encoding: 'utf8', maxBuffer: 2 ** 30 });
  if (status !== 0) throw new Error(stderr || `${PROVER} did not run`);
  return stdout.trim().split('\n').map((line) => {
    const [mate, ...solutions] = line.split(' ');
    return mate === '0' ? null : { mate: Number(mate), solutions: solutions.map((solution) => solution.split(',').map(decodeStep)) };
  });
}

/** Appends puzzles the set does not have from any side, and leaves every puzzle in it with its number. */
export async function addPuzzles(found) {
  const collection = await read('double-time-puzzles'), known = new Set(collection.puzzles.map(({ position }) => viewKey(position)));
  for (const puzzle of found) {
    const key = viewKey(puzzle.position);
    if (known.has(key)) continue;
    known.add(key);
    collection.puzzles.push({ id: collection.puzzles.length + 1, ...puzzle });
  }
  collection.counts = Object.fromEntries([1, 2, 3, 4, 5, 6].map((mate) => [mate, collection.puzzles.filter((puzzle) => puzzle.mate === mate).length]));
  await write('double-time-puzzles', collection);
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
