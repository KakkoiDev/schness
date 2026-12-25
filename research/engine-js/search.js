/** `engine-deep/src/search.rs` in JavaScript: the same search over `position.js`, move for move. See README.md. */
import {readFileSync} from 'node:fs';
import {decodeMove} from '../../src/deep-engine.js';
import * as P from './position.js';
import {BANK, KING, LINES, MORE, PHASE, PLAY, ROW, SETUP, TURN, bytes, count, first, inCheck, key, legal, masks, moves, play, reach, slide, victim} from './position.js';

const MATE = 30_000, INF = 32_000, WON = MATE - 500, MAX_PLY = 100, NONE = 0xffff;
const EXACT = 1, LOWER = 2, UPPER = 3, SIZE = 1 << 20;
/** An entry is 16 bytes: two halves of the key, move | value << 16, depth | kind << 8. */
const table = new Int32Array(SIZE * 4);
/** Keys of the line being searched, and of the game before it, as pairs. */
const path = new Int32Array((MAX_PLY + 1) * 2);
let past = new Int32Array(256), known = 0;
const killers = new Uint16Array((MAX_PLY + 1) * 2);
const history = new Int32Array(2 * 20 * 16);
const ranks = new Int32Array((MAX_PLY + 1) * ROW);
const features = Array.from(readFileSync(new URL('../../engine-deep/src/weights.rs', import.meta.url), 'utf8').matchAll(/^ {4}\[(.+)\],$/gm), (row) => row[1].split(',').map(Number));
const W = new Int32Array(23);
let nodes = 0, stop = false, deadline = 0, most = 0, best = 0;

export function newGame(codes) {
  P.setRules(codes);
  const {capture, tempo, limits, checkingDrops} = P, twice = tempo === 2;
  const traits = [true, capture === 1, capture === 2, capture === 3, capture === 4, twice, P.line, checkingDrops, checkingDrops && limits !== 0,
    P.setup, P.crossing, P.distinct, capture === 1 && twice];
  W.fill(0);
  traits.forEach((on, i) => { if (on) features[i].forEach((w, j) => { W[j] += w; }); });
  for (let i = 0; i < table.length; i += 4) { table[i] = table[i + 1] = 0; table[i + 2] = NONE; table[i + 3] = 255; }
  history.fill(0);
}
/** Same arguments and answer as `think` in `src/deep-engine.js`. */
export function think(positions, millis, depth = 60, limit = 0) {
  const start = performance.now(), earlier = positions.slice(0, -1).filter((p) => p.phase === 'play');
  if (past.length < earlier.length * 2) past = new Int32Array(earlier.length * 4);
  known = earlier.length * 2;
  earlier.forEach((p, i) => { P.load(p); past[i * 2] = key(0); past[i * 2 + 1] = P.high[0]; });
  P.load(positions.at(-1));
  deadline = start + millis; most = limit; nodes = 0; stop = false;
  killers.fill(NONE);
  for (let i = 0; i < history.length; i++) history[i] = history[i] / 8 | 0;
  const found = deepen(depth);
  return {action: decodeMove(found.move), score: found.score, completedDepth: found.depth, nodes};
}
function deepen(deepest) {
  path[0] = key(0); path[1] = P.high[0];
  const n = legal(0);
  let found = {move: n ? moves[0] : NONE, score: 0, depth: 0};
  if (n === 0) return found;
  const order = Array.from(moves.subarray(0, n)).map((m) => [m, rank(0, m, NONE)]).sort((a, b) => b[1] - a[1]).map(([m]) => m);
  for (let depth = 1; depth <= Math.min(deepest, MAX_PLY / 2); depth++) {
    let low = -INF, high = INF, width = 40, score;
    if (depth >= 4 && Math.abs(found.score) < WON) { low = found.score - width; high = found.score + width; }
    for (;;) {
      score = root(order, depth, low, high);
      if (stop) break;
      width *= 4;
      if (score <= low && low > -INF) low = width > 2000 ? -INF : score - width;
      else if (score >= high && high < INF) high = width > 2000 ? INF : score + width;
      else break;
    }
    if (stop) { if (best !== NONE) found = {...found, move: best, score}; break; }
    found = {move: best, score, depth};
    if (Math.abs(score) >= WON && MATE - Math.abs(score) <= depth) break;
  }
  return found;
}
/** Leaves in `best` a move that beat `alpha`, or the first one when the whole list was searched. */
function root(order, depth, alpha, beta) {
  let top = -INF, raised = false;
  best = order[0];
  for (let i = 0; i < order.length; i++) {
    const m = order[i];
    play(0, m, 1);
    const value = child(1, bytes[TURN] === bytes[32 + TURN], depth - 1, alpha, beta, i > 0, 0);
    if (stop) { if (!raised) best = NONE; return top; }
    if (value > top) top = value;
    if (value > alpha) {
      alpha = value; best = m; raised = true;
      order.splice(i, 1);
      order.unshift(m);
    }
    if (alpha >= beta) break;
  }
  return top;
}
/** `0 - x`, not `-x`: negating zero gives -0, which is not a small integer.
 * Searches the position in slot `ply`, with a null window first when `scout`, scored from its parent's side. */
function child(ply, same, depth, alpha, beta, scout, reduce) {
  if (scout) {
    let value = same ? visit(ply, depth - reduce, alpha, alpha + 1) : 0 - visit(ply, depth - reduce, -1 - alpha, 0 - alpha);
    if (value > alpha && reduce > 0) value = same ? visit(ply, depth, alpha, alpha + 1) : 0 - visit(ply, depth, -1 - alpha, 0 - alpha);
    if (value <= alpha || value >= beta) return value;
  }
  return same ? visit(ply, depth, alpha, beta) : 0 - visit(ply, depth, 0 - beta, 0 - alpha);
}
/** Where history keeps an action by `turn`. */
function slot(turn, m) {
  const from = m & 31;
  return turn * 320 + (from === 16 ? 15 + (m >> 9) : from < 15 ? from : 15) * 16 + (m >> 5 & 15);
}
function rank(ply, m, hint) {
  if (m === hint) return 1 << 30;
  const taken = victim(ply, m);
  if (taken !== 0) return (1 << 28) + W[taken - 1] * 16 - (m >> 9 ? W[(m >> 9) - 1] : 0);
  if (m === killers[ply * 2]) return 1 << 27;
  if (m === killers[ply * 2 + 1]) return 1 << 26;
  return history[slot(bytes[(ply << 5) + TURN], m)];
}
/** Swaps the best-ranked of the moves from `i` on into place `i`. */
function pick(i, end) {
  let top = i, high = ranks[i];
  for (let j = i + 1; j < end; j++) if (ranks[j] > high) { top = j; high = ranks[j]; }
  if (top !== i) {
    const m = moves[top];
    ranks[top] = ranks[i]; ranks[i] = high;
    moves[top] = moves[i]; moves[i] = m;
  }
}
function visit(ply, depth, alpha, beta) {
  nodes++;
  if ((nodes & 1023) === 0 && performance.now() >= deadline || most > 0 && nodes >= most) stop = true;
  if (stop) return 0;
  const at = ply << 5, phase = bytes[at + PHASE], turn = bytes[at + TURN], playing = phase === PLAY || phase === PLAY + 1;
  const lo = key(ply), hi = P.high[0];
  path[ply * 2] = lo; path[ply * 2 + 1] = hi;
  if (playing) {
    const winner = P.arrived(ply);
    if (winner >= 0) return winner === turn ? MATE - ply : -MATE + ply;
    let before = 0, repeated = 0;
    for (let i = 0; i < known; i += 2) if (past[i] === lo && past[i + 1] === hi) before++;
    for (let i = 0; i < ply * 2; i += 2) if (path[i] === lo && path[i + 1] === hi) repeated++;
    // A third occurrence is the rule. Where it draws, a second within one line already shows no progress.
    if (P.repeatLoses) { if (before + repeated >= 2) return P.mover(ply) === turn ? -MATE + ply : MATE - ply; }
    else if (before >= 2 || repeated >= 1) return drawn(turn, ply);
  }
  if (ply >= MAX_PLY - 1) return evaluate(ply);
  const checked = playing && inCheck(ply, turn);
  if (checked && ply < (2 * MAX_PLY / 3 | 0)) depth++;
  if (depth <= 0 && playing) return quiet(ply, alpha, beta, 0);
  if (depth <= 0 && phase === SETUP) return evaluate(ply);
  // Nothing beats mating now, and nothing is worse than being mated now.
  alpha = Math.max(alpha, -MATE + ply);
  beta = Math.min(beta, MATE - ply - 1);
  if (alpha >= beta) return alpha;

  const entry = (lo & SIZE - 2) << 2;
  let hint = NONE;
  for (let e = entry; e < entry + 8; e += 4) {
    if (table[e] !== lo || table[e + 1] !== hi) continue;
    const stored = table[e + 3] << 24 >> 24, kind = table[e + 3] >> 8;
    if (hint === NONE || stored >= depth) hint = table[e + 2] & 0xffff;
    if (stored < depth) continue;
    let v = table[e + 2] >> 16;
    if (v >= WON) v -= ply; else if (v <= -WON) v += ply;
    if (kind === EXACT || kind === LOWER && v >= beta || kind === UPPER && v <= alpha) return v;
  }
  const narrow = beta - alpha === 1, all = masks[(ply << 4) + 8 + turn];
  if (narrow && playing && !checked && depth >= 3 && Math.abs(beta) < WON && P.tempo !== P.ALWAYS_TWICE && bytes[at + MORE] === 0
    && !(path[ply * 2 - 2] === 1 && path[ply * 2 - 1] === 0) && (all & all - 1) !== 0 && evaluate(ply) >= beta) {
    pass(ply);
    path[ply * 2] = 1; path[ply * 2 + 1] = 0;
    const value = 0 - visit(ply + 1, depth - 3 - (depth / 6 | 0), 0 - beta, 1 - beta);
    path[ply * 2] = lo; path[ply * 2 + 1] = hi;
    if (stop) return 0;
    if (value >= beta) return value >= WON ? beta : value;
  }
  const n = legal(ply);
  if (n === 0) return checked || playing && P.stalemateLoses ? -MATE + ply : playing ? drawn(turn, ply) : 0;
  const row = ply * ROW, end = row + n, start = alpha;
  for (let i = row; i < end; i++) ranks[i] = rank(ply, moves[i], hint);
  let top = -INF, chosen = NONE;
  for (let i = row; i < end; i++) {
    pick(i, end);
    const m = moves[i], place = i - row;
    play(ply, m, ply + 1);
    let reduce = 0;
    if (depth >= 3 && place >= 3 && playing && !checked && ranks[i] < 1 << 26 && !inCheck(ply + 1, bytes[at + 32 + TURN])) {
      reduce = 1 + (place >= 8 ? 1 : 0) + (depth >= 7 && place >= 5 ? 1 : 0) + (depth >= 6 && place >= 16 ? 1 : 0) - (narrow ? 0 : 1);
      reduce = Math.min(reduce, depth - 1);
    }
    const value = child(ply + 1, bytes[at + 32 + TURN] === turn, depth - 1, alpha, beta, place > 0, reduce);
    if (stop) return 0;
    if (value > top) { top = value; if (value > alpha) { chosen = m; alpha = value; } }
    if (alpha >= beta) {
      if (victim(ply, m) === 0) {
        if (killers[ply * 2] !== m) { killers[ply * 2 + 1] = killers[ply * 2]; killers[ply * 2] = m; }
        const bonus = Math.min(depth * depth, 400);
        for (let j = row; j <= i; j++) {
          if (victim(ply, moves[j]) !== 0) continue;
          const h = slot(turn, moves[j]), old = history[h];
          history[h] = old + (j === i ? bonus : -bonus) * 32 - (old * bonus / 512 | 0);
        }
      }
      break;
    }
  }
  const value = top >= WON ? top + ply : top <= -WON ? top - ply : top;
  const kind = top >= beta ? LOWER : top > start ? EXACT : UPPER, deep = Math.min(depth, 100);
  // The first slot keeps the deeper result until it ages; the second takes whatever the first refuses.
  let e = entry;
  if ((table[e] !== lo || table[e + 1] !== hi) && table[e + 3] << 24 >> 24 > deep) {
    table[e + 3]--;
    e += 4;
  }
  table[e] = lo; table[e + 1] = hi;
  table[e + 2] = (chosen === NONE ? hint : chosen) | value << 16;
  table[e + 3] = deep & 255 | kind << 8;
  return top;
}
/** The next slot, with the turn handed over and nothing else changed. */
function pass(ply) {
  bytes.copyWithin(ply + 1 << 5, ply << 5, ply + 1 << 5);
  bytes[(ply + 1 << 5) + TURN] ^= 1;
}
function drawn(turn, ply) { return !P.blackDraws ? 0 : turn === 1 ? MATE - ply : -MATE + ply; }
/** Captures only, or every evasion while in check. */
function quiet(ply, alpha, beta, deep) {
  const at = ply << 5, turn = bytes[at + TURN];
  if (deep > 0) {
    nodes++;
    const winner = P.arrived(ply);
    if (winner >= 0) return winner === turn ? MATE - ply : -MATE + ply;
  }
  if (ply >= MAX_PLY - 1) return evaluate(ply);
  let top = -INF, n;
  if (inCheck(ply, turn)) {
    n = legal(ply);
    if (n === 0) return -MATE + ply;
    if (deep > 6) return evaluate(ply);
  } else {
    top = evaluate(ply);
    if (top >= beta || deep > 12 || P.capture === P.TURNCOAT) return top;
    if (top > alpha) alpha = top;
    n = P.captures(ply);
  }
  const row = ply * ROW, end = row + n;
  for (let i = row; i < end; i++) ranks[i] = rank(ply, moves[i], NONE);
  for (let i = row; i < end; i++) {
    pick(i, end);
    play(ply, moves[i], ply + 1);
    const value = bytes[at + 32 + TURN] === turn ? quiet(ply + 1, alpha, beta, deep + 1) : 0 - quiet(ply + 1, 0 - beta, 0 - alpha, deep + 1);
    if (value > top) top = value;
    if (top > alpha) alpha = top;
    if (alpha >= beta) break;
  }
  return top;
}

/** Squares each side attacks once and twice, filled by `spread` for `shape`. */
const once = new Int32Array(2), twice = new Int32Array(2);
/** Score for the side to move. The features are those of `features` in search.rs, weighed as they are counted. */
export function evaluate(p) {
  const at = p << 5;
  if (bytes[at + PHASE] < SETUP) return 0;
  const occupied = masks[(p << 4) + 8] | masks[(p << 4) + 9];
  let score = spread(p, 0, occupied) - spread(p, 1, occupied);
  score += shape(p, 0, occupied) - shape(p, 1, occupied);
  if (bytes[at + TURN] === 1) score = 0 - score;
  score += W[14] + W[21] * bytes[at + MORE];
  return score >= WON ? WON - 1 : score <= -WON ? -WON + 1 : score;
}
function spread(p, s, occupied) {
  const at = p << 4, own = at + s * 4, reserve = (p << 5) + BANK + s * 3, free = ~masks[at + 8 + s];
  let a = KING[first(masks[own])], one = a, two = 0, mobility = count(a & free), score = 0;
  for (let piece = 1; piece < 4; piece++) {
    let men = 0;
    for (let left = masks[own + piece]; left !== 0; left &= left - 1) {
      a = reach(piece, first(left), occupied);
      two |= one & a;
      one |= a;
      mobility += count(a & free);
      men++;
    }
    score += W[piece - 1] * men + (W[piece + 2] + W[17]) * bytes[reserve + piece];
  }
  once[s] = one; twice[s] = two;
  return score + W[6] * mobility + W[12] * 2 * count(masks[at + 8 + s] & ~masks[own] & 0x0660);
}
function shape(p, s, occupied) {
  const at = p << 4, e = 1 - s, own = at + s * 4, other = at + e * 4, reserve = (p << 5) + BANK + e * 3;
  const king = masks[own], k = first(king), ring = KING[k], all = masks[at + 8 + s], one = once[s], enemy = once[e];
  const men = all & ~king, attacked = men & enemy, loose = attacked & ~one, held = attacked & one, rooks = masks[own + 1];
  let score = W[7] * count(ring & ~all & ~enemy) - W[8] * count(ring & enemy) - W[9] * count(ring & twice[e])
    + W[13] * count(men & one) - W[15] * count(slide(0, k, 0) & masks[other + 1] | slide(1, k, 0) & masks[other + 2]);
  if (loose !== 0) score -= W[10] * (3 * count(loose) + 2 * count(loose & rooks));
  if (held !== 0) score -= W[11] * (3 * count(held) + 2 * count(held & rooks));
  const open = ~occupied & ~one;
  if (P.checkingDrops) for (let piece = 1; piece < 4; piece++) if (bytes[reserve + piece] > 0) score -= W[20] * count(reach(piece, k, occupied) & open);
  if (P.line) for (let i = 0; i < 10; i++) {
    if (masks[at + 8 + e] & LINES[i]) continue;
    const n = count(all & LINES[i]);
    if (n === 3) score += W[18]; else if (n === 2) score += W[19];
  }
  score -= W[16] * count(ring & open) * (bytes[reserve + 1] + bytes[reserve + 2] + bytes[reserve + 3]);
  if (P.crossing) score += W[22] * (s === 0 ? 3 - (k >> 2) : k >> 2);
  return score;
}
