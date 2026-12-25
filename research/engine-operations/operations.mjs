/** The operations of `src/main.rs`, in both JavaScript engines: `node operations.mjs [positions.json]`. */
import {readFileSync} from 'node:fs';
import {boardMasks, masksAfter, masksInCheck} from '../../src/board-masks.js';
import {engineRules} from '../../src/deep-engine.js';
import {createSearchPosition, legalActionsUnchecked, makeSearchAction, positionKey, unmakeSearchAction} from '../../src/rules.js';
import * as P from '../engine-js/position.js';

const old = JSON.parse(readFileSync(process.argv[2] ?? 'positions.json')).map(createSearchPosition);
const masks = old.map((p) => boardMasks(p.board)), scratch = new Uint16Array(9);
const oldMoves = old.map((p, i) => legalActionsUnchecked(p, masks[i]));
P.setRules(engineRules(old[0].rules));
old.forEach((p, i) => P.load(p, i));
const newMoves = old.map((_, i) => P.moves.slice(i * P.ROW, i * P.ROW + P.legal(i)));
const positions = old.length, moves = oldMoves.flat().length;
if (moves !== newMoves.reduce((n, list) => n + list.length, 0)) throw new Error('The engines disagree on the legal moves');

/** Keeps every result in use, so that no work can be skipped. */
let sink = 0;
/** Best of seven runs after one to warm up, as in Rust. */
function time(name, operations, repeats, run) {
  let best = Infinity;
  for (let round = 0; round < 8; round++) {
    const start = performance.now();
    for (let i = 0; i < repeats; i++) run();
    if (round > 0) best = Math.min(best, performance.now() - start);
  }
  console.log(`${name.padEnd(28)} ${(best * 1e6 / repeats / operations).toFixed(1).padStart(9)} ns`);
}
time('old: list legal moves', positions, 1000, () => { for (let i = 0; i < positions; i++) sink ^= legalActionsUnchecked(old[i], masks[i]).length; });
time('new: list legal moves', positions, 20000, () => { for (let i = 0; i < positions; i++) sink ^= P.legal(i); });
time('old: identify position', positions, 2000, () => { for (let i = 0; i < positions; i++) sink ^= positionKey(old[i]).length; });
time('new: identify position', positions, 20000, () => { for (let i = 0; i < positions; i++) sink ^= P.key(i) ^ P.high[0]; });
time('old: make and undo a move', moves, 200, () => {
  for (let i = 0; i < positions; i++) for (const m of oldMoves[i]) {
    const undo = makeSearchAction(old[i], m, masksAfter(masks[i], old[i].board, old[i].turn, m, scratch));
    sink ^= old[i].turn.length;
    unmakeSearchAction(old[i], undo);
  }
});
time('new: make a move (copy)', moves, 3000, () => {
  for (let i = 0; i < positions; i++) for (let j = 0; j < newMoves[i].length; j++) { P.play(i, newMoves[i][j], 100); sink ^= P.masks[1608]; }
});
time('old: is the king in check', positions, 20000, () => { for (let i = 0; i < positions; i++) if (masksInCheck(masks[i], old[i].turn)) sink++; });
time('new: is the king in check', positions, 50000, () => { for (let i = 0; i < positions; i++) if (P.inCheck(i, P.bytes[(i << 5) + P.TURN])) sink++; });
if (sink === 0.5) console.log(sink);
