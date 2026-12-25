/**
 * Adds puzzles to a game's set, proved by engine-deep/src/bin/mates.rs. One kind per run:
 *   --kind won [--deepest 3] [--every 1]   the start of a turn in the last 22 plies of a won library game
 *   --kind slid [--deepest 6]              the pieces of a puzzle, in the same pattern, elsewhere on the board
 * `--variant` is the game, the default one if left out.
 * `--from` is the first game or puzzle to look at, `--every` takes one in so many of them, `--threads` defaults to 4.
 */
import * as R from '../src/rules.js';
import { decodeAction } from '../src/library.js';
import { decodePuzzlePosition, encodePuzzlePosition } from '../src/puzzle.js';
import { slidePosition } from '../src/puzzle-view.js';
import { addPuzzles, options, prove, read, rules } from './collection.js';

const EARLIEST = 5, LAST = 22, STEPS = [-3, -2, -1, 0, 1, 2, 3];

function lateTurns({ id, result, actions }) {
  const line = [R.createInitialPosition(rules)];
  for (const action of actions) line.push(R.applyAction(line.at(-1), decodeAction(action)));
  return line.flatMap((position, ply) => (
    ply >= EARLIEST && ply >= line.length - LAST && ply < line.length - 1 && position.research.more && position.turn[0] === result
      ? [{ position: encodePuzzlePosition(position), sources: [[id, ply]] }] : []));
}

/** Another place on the board has other edges, so a slide may mate sooner, later or not at all: each one is proved. */
function slides({ position, sources }) {
  return STEPS.flatMap((rows) => STEPS.flatMap((columns) => {
    const slid = (rows || columns) && slidePosition(position, rows, columns);
    return slid && !R.getResult(decodePuzzlePosition(slid, rules)) ? [{ position: slid, slid: [rows, columns], sources }] : [];
  }));
}

const { kind, from = 1, every = 1, threads = 4, deepest = kind === 'slid' ? 6 : 3 } = options();
const chosen = (items) => items.filter(({ id }) => id >= Number(from)).filter((_, index) => index % Number(every) === 0);
const places = kind === 'slid'
  ? chosen((await read('puzzles')).puzzles.filter(({ slid }) => !slid)).flatMap(slides)
  : chosen((await read('games')).games.filter(({ result }) => result !== 'p')).flatMap(lateTurns);
const proofs = prove(places.map(({ position }) => position), deepest, threads);
const found = places.flatMap(({ position, ...rest }, index) => (proofs[index] ? [{ mate: proofs[index].mate, position, solutions: proofs[index].solutions, ...rest }] : []));
console.log(places.length, 'positions', found.length, 'mates', await addPuzzles(found.sort((a, b) => a.mate - b.mate)));
