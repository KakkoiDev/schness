/**
 * `engine-deep/src/position.rs` in JavaScript: the same bitboards, tables and moves. Reference only; see README.md.
 * A position is 32 bytes in one preallocated stack, and is named by its slot there. Its legal moves go in the
 * row of `moves` with the same number. Making a move writes the next slot, so nothing is allocated while thinking.
 */
const SLOTS = 160;
export const ROW = 160;
const memory = new ArrayBuffer(SLOTS * 32);
/** Three views of the same bytes. Masks 0-7: K R B N of White, then of Black. 8-9: all of one side. 15: memory. */
export const masks = new Uint16Array(memory);
/** Bytes 20-25: reserves R B N of White, then of Black. 26: turn. 27: phase. 28: actions left after this one. */
export const bytes = new Uint8Array(memory);
const words = new Int32Array(memory);
export const moves = new Uint16Array(SLOTS * ROW);
export const BANK = 19, TURN = 26, PHASE = 27, MORE = 28, MEMORY = 15;
export const SETUP = 2, PLAY = 3, CHOOSE = 5;

const AROUND = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
const JUMPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
function step(from, dy, dx) {
  const y = (from >> 2) + dy, x = (from & 3) + dx;
  return y < 0 || y > 3 || x < 0 || x > 3 ? 0 : 1 << (y * 4 + x);
}
const leapers = (deltas) => Uint16Array.from({length: 16}, (_, from) => deltas.reduce((all, [dy, dx]) => all | step(from, dy, dx), 0));
export const KING = leapers(AROUND), KNIGHT = leapers(JUMPS);
export const LINES = Uint16Array.of(0xf, 0xf0, 0xf00, 0xf000, 0x1111, 0x2222, 0x4444, 0x8888, 0x8421, 0x1248);
/** [rook or bishop][from][occupied]: 4 MB, as in Rust. */
const SLIDE = new Uint16Array(2 << 20);
const BETWEEN = new Uint16Array(256);
/** Fills one piece's table from one square: a mask reaches as far as the mask without its lowest square, cut there. */
function fill(line, from) {
  const at = line << 20 | from << 16, beyond = new Uint16Array(16);
  let all = 0;
  for (let ray = 0; ray < 4; ray++) {
    const [dy, dx] = AROUND[line * 4 + ray], squares = [1, 2, 3].map((d) => step(from, dy * d, dx * d));
    squares.forEach((bit, i) => { if (bit) beyond[first(bit)] = squares.slice(i + 1).reduce((x, y) => x | y, 0); all |= bit; });
  }
  SLIDE[at] = all;
  for (let occupied = 1; occupied < 65536; occupied++) SLIDE[at | occupied] = SLIDE[at | occupied & occupied - 1] & ~beyond[first(occupied)];
}
for (let line = 0; line < 2; line++) for (let from = 0; from < 16; from++) fill(line, from);
for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) for (let line = 0; line < 2; line++) {
  if (slide(line, a, 0) >> b & 1) BETWEEN[a << 4 | b] = slide(line, a, 1 << b) & slide(line, b, 1 << a);
}
export function slide(line, from, occupied) { return SLIDE[line << 20 | from << 16 | occupied]; }
export function reach(piece, from, occupied) {
  return piece === 0 ? KING[from] : piece === 3 ? KNIGHT[from] : SLIDE[(piece - 1) << 20 | from << 16 | occupied];
}
/** The lowest square in a mask, and how many it holds. */
export function first(mask) { return 31 - Math.clz32(mask & -mask); }
export function count(x) {
  x -= x >> 1 & 0x5555;
  x = (x & 0x3333) + (x >> 2 & 0x3333);
  x = x + (x >> 4) & 0x0f0f;
  return x + (x >> 8) & 31;
}

export const BANKED = 1, TURNCOAT = 3, SHOVE = 4, BLACK_OPENS_TWICE = 1, ALWAYS_TWICE = 2, BLACK_STARTS = 3;
/** The switches of the game being played, set once by `setRules`. */
export let capture = 0, tempo = 0, limits = 0, capacity = 6, checkingDrops = false, line = false, stalemateLoses = false,
  repeatLoses = false, setup = false, hidden = false, blackDraws = false, crossing = false, distinct = false;
let blackFirst = false, oneForBoth = false, bothOne = false, bothTwo = false, track = 0;
export function setRules({capture: c, flags, tempo: t, limits: l, capacity: size}) {
  capture = c; tempo = t; limits = l; capacity = size;
  [checkingDrops, line, stalemateLoses, repeatLoses, setup, hidden, bothOne, bothTwo, blackFirst, oneForBoth, blackDraws, crossing, distinct]
    = Array.from({length: 13}, (_, bit) => (flags >> bit & 1) === 1);
  oneForBoth &&= !blackFirst;
  bothTwo &&= !bothOne;
  track = (l & (1 << 7 | 1 << 15) || bothOne ? 0xf : 0) | (l & (1 << 9 | 1 << 10 | 1 << 11 | 1 << 16) ? 0x3f0 : 0)
    | (l & 1 << 12 ? 0xc00 : 0) | (l & 1 << 13 ? 0x3000 : 0);
}

const PIECES = ['king', 'rook', 'bishop', 'knight'], PHASES = ['place-white-king', 'place-black-king', 'setup', 'play', null, 'choose-side'];
/** Reads a position of `src/rules.js` into a slot. */
export function load(position, p = 0) {
  const at = p << 4, b = p << 5, {research} = position;
  bytes.fill(0, b, b + 32);
  position.board.forEach((o, i) => {
    if (!o) return;
    const side = o.owner === 'white' ? 0 : 1;
    masks[at + side * 4 + PIECES.indexOf(o.piece)] |= 1 << i;
    masks[at + 8 + side] |= 1 << i;
  });
  let known = 0;
  ['white', 'black'].forEach((side, i) => {
    for (const piece of position.banks[side]) bytes[b + BANK + i * 3 + PIECES.indexOf(piece)]++;
    if (!research) return;
    known |= research.turns[side] << i * 2 | (research.checkingDrops?.[side] ? 1 : 0) << 10 + i | (research.lastCheckingDrop?.[side] ? 1 : 0) << 12 + i;
    for (const piece of research.deployed[side]) known |= 1 << 4 + i * 3 + PIECES.indexOf(piece) - 1;
  });
  bytes[b + TURN] = position.turn === 'white' ? 0 : 1;
  bytes[b + PHASE] = PHASES.indexOf(position.phase);
  bytes[b + MORE] = research?.more ?? 0;
  masks[at + MEMORY] = known & track;
}
/** The 27 bytes `deep.wasm` writes for the same position. */
export function dump(p) {
  const at = p << 4, b = p << 5;
  const board = Array.from({length: 16}, (_, i) => {
    for (let k = 0; k < 8; k++) if (masks[at + k] >> i & 1) return k + 1;
    return 0;
  });
  return [...board, ...bytes.subarray(b + 20, b + 29), masks[at + MEMORY] & 255, masks[at + MEMORY] >> 8];
}
/** `mix` of Rust, 64 bits as two halves: returns the low one, leaves the high one in `high[0]`. */
export const high = new Int32Array(1);
function mix(lo, hi) {
  lo ^= lo >>> 30 | hi << 2; hi ^= hi >>> 30;
  let a = lo & 0xffff, b = lo >>> 16;
  let u = Math.imul(b, 0xe5b9) + (Math.imul(a, 0xe5b9) >>> 16) | 0, v = Math.imul(a, 0x1ce4) + (u & 0xffff) | 0;
  hi = Math.imul(b, 0x1ce4) + (u >>> 16) + (v >>> 16) + Math.imul(hi, 0x1ce4e5b9) + Math.imul(lo, 0xbf58476d) | 0;
  lo = Math.imul(lo, 0x1ce4e5b9);
  lo ^= lo >>> 27 | hi << 5; hi ^= hi >>> 27;
  a = lo & 0xffff; b = lo >>> 16;
  u = Math.imul(b, 0x11eb) + (Math.imul(a, 0x11eb) >>> 16) | 0; v = Math.imul(a, 0x1331) + (u & 0xffff) | 0;
  hi = Math.imul(b, 0x1331) + (u >>> 16) + (v >>> 16) + Math.imul(hi, 0x133111eb) + Math.imul(lo, 0x94d049bb) | 0;
  lo = Math.imul(lo, 0x133111eb);
  high[0] = hi ^ hi >>> 31;
  return lo ^ (lo >>> 31 | hi << 1);
}
/** The same 64-bit name Rust gives the position: the low half, with the other in `high[0]`. */
export function key(p) {
  const w = p << 3, b = p << 5;
  const lo = mix(words[w] ^ 0x7f4a7c15, words[w + 1] ^ 0x9e3779b9), hi = high[0];
  const lo2 = mix(words[w + 2] ^ 0xd192ed03, words[w + 3] ^ 0xd1b54a32), hi2 = high[0];
  const low = lo2 << 23 | hi2 >>> 9, sum = lo + low | 0;
  const top = hi + (hi2 << 23 | lo2 >>> 9) + (sum >>> 0 < low >>> 0 ? 1 : 0) | 0;
  const rest = bytes[b + 20] | bytes[b + 21] << 4 | bytes[b + 22] << 8 | bytes[b + 23] << 12 | bytes[b + 24] << 16 | bytes[b + 25] << 20
    | bytes[b + TURN] << 24 | bytes[b + PHASE] << 25 | bytes[b + MORE] << 28;
  const last = mix(rest ^ 0x133111eb, masks[(p << 4) + MEMORY] ^ 0x94d049bb);
  high[0] ^= top;
  return sum ^ last;
}

export function attackers(p, square, by, occupied) {
  const at = (p << 4) + (by << 2);
  return KING[square] & masks[at] | SLIDE[square << 16 | occupied] & masks[at + 1]
    | SLIDE[1 << 20 | square << 16 | occupied] & masks[at + 2] | KNIGHT[square] & masks[at + 3];
}
export function inCheck(p, side) {
  const at = p << 4, king = masks[at + (side << 2)];
  return king !== 0 && attackers(p, first(king), 1 - side, masks[at + 8] | masks[at + 9]) !== 0;
}
/** The captured piece, or 0. `m`: from (0-15 a move, 16 a drop, 17 a king, 18 picking a side) | to << 5 | piece << 9. */
export function victim(p, m) {
  const at = p << 4, enemy = 1 - bytes[(p << 5) + TURN], bit = 1 << (m >> 5 & 15);
  if ((m & 31) >= 16 || (masks[at + 8 + enemy] & bit) === 0) return 0;
  const e = at + (enemy << 2);
  return masks[e + 1] & bit ? 1 : masks[e + 2] & bit ? 2 : masks[e + 3] & bit ? 3 : 0;
}

/** Fills row `p` of `moves` with the legal actions, in the order Rust lists them, and returns how many. */
export function legal(p) {
  const n = generate(p, 0xffff, true), acted = masks[(p << 4) + MEMORY];
  if (!distinct || acted === 0) return n;
  const row = p * ROW;
  let kept = 0;
  for (let i = row; i < row + n; i++) if ((moves[i] & 31) + 1 !== acted) kept++;
  if (kept === 0 || kept === n) return n;
  let to = row;
  for (let i = row; i < row + n; i++) if ((moves[i] & 31) + 1 !== acted) moves[to++] = moves[i];
  return kept;
}
export function captures(p) { return generate(p, masks[(p << 4) + 9 - bytes[(p << 5) + TURN]], false); }

function add(n, from, piece, to) {
  const rest = from | piece << 9;
  while (to !== 0) { moves[n++] = rest | first(to) << 5; to &= to - 1; }
  return n;
}
const pins = new Uint16Array(16);
/** Slots past the search's own, for positions looked at only to see whether a move is legal. */
let spare = 110;
function generate(p, targets, drops) {
  const at = p << 4, b = p << 5, row = p * ROW, phase = bytes[b + PHASE], occupied = masks[at + 8] | masks[at + 9];
  if (phase < SETUP) return add(row, 17, 0, (phase === 0 ? 0xf000 : 0x000f) & ~occupied) - row;
  if (phase === CHOOSE) return add(row, 18, 0, masks[at] | masks[at + 4]) - row;
  const side = bytes[b + TURN], enemy = 1 - side, own = at + (side << 2), other = at + (enemy << 2);
  const king = first(masks[own]), mine = masks[at + 8 + side];
  let n = row, evade = 0xffff, block = 0xffff;
  let checkers = attackers(p, king, enemy, occupied);
  while (checkers !== 0) {
    const from = first(checkers), path = BETWEEN[king << 4 | from];
    evade &= path | 1 << from;
    block &= path;
    checkers &= checkers - 1;
  }
  let open = targets & ~mine & ~masks[other];
  if (phase === SETUP) {
    // Only drops.
  } else if (capture >= TURNCOAT) {
    if (capture === TURNCOAT) open &= ~occupied;
    for (let piece = 0; piece < 4; piece++) for (let left = masks[own + piece]; left !== 0; left &= left - 1) {
      const from = first(left);
      for (let to = reach(piece, from, occupied) & open; to !== 0; to &= to - 1) {
        const m = from | first(to) << 5 | piece << 9;
        play(p, m, spare);
        if (!inCheck(spare, side)) moves[n++] = m;
      }
    }
  } else {
    let pinned = 0;
    let sliders = SLIDE[king << 16] & masks[other + 1] | SLIDE[1 << 20 | king << 16] & masks[other + 2];
    while (sliders !== 0) {
      const from = first(sliders), path = BETWEEN[king << 4 | from], blockers = path & occupied;
      if (blockers !== 0 && (blockers & blockers - 1) === 0 && blockers & mine) { pins[first(blockers)] = path | 1 << from; pinned |= blockers; }
      sliders &= sliders - 1;
    }
    let steps = KING[king] & open;
    for (let left = steps; left !== 0; left &= left - 1) {
      // A captured piece cannot defend its own square, and the king leaves its origin.
      const bit = left & -left;
      if (attackers(p, first(bit), enemy, occupied & ~(1 << king) | bit) & ~bit) steps ^= bit;
    }
    n = add(n, king, 0, steps);
    open &= evade;
    for (let piece = 1; piece < 4; piece++) for (let left = masks[own + piece]; left !== 0; left &= left - 1) {
      const from = first(left);
      let to = reach(piece, from, occupied) & open;
      if (pinned >> from & 1) to &= pins[from];
      n = add(n, from, piece, to);
    }
  }
  if (!drops) return n - row;
  const setting = phase === SETUP;
  const empty = ~occupied & block & (setting && hidden ? side === 0 ? 0xf000 : 0x000f : 0xffff);
  if (empty === 0) return n - row;
  const target = first(masks[other]);
  for (let piece = 1; piece < 4; piece++) {
    if (bytes[b + BANK + side * 3 + piece] === 0) continue;
    if (checkingDrops && limits === 0 && !setting) { n = add(n, 16, piece, empty); continue; }
    const checks = reach(piece, target, occupied);
    n = add(n, 16, piece, empty & ~checks);
    if (!checkingDrops || setting) continue;
    for (let left = empty & checks; left !== 0; left &= left - 1) {
      if (mayCheck(p, piece, first(left), block !== 0xffff)) moves[n++] = 16 | first(left) << 5 | piece << 9;
    }
  }
  return n - row;
}
/** Whether the limits allow this drop, already known to give check. Bits: `limit` in position.rs. */
function mayCheck(p, piece, to, checked) {
  const at = p << 4, side = bytes[(p << 5) + TURN], enemy = 1 - side, bit = 1 << to, l = limits, known = masks[at + MEMORY];
  const turns = known >> side * 2 & 3, dropped = known >> 4 + side * 3 & 7, theirs = known >> 4 + enemy * 3 & 7;
  const fewest = Math.min(count(dropped), count(theirs));
  if (l & 1 && !(bit & (side === 0 ? 0xff00 : 0x00ff))
    || l & 1 << 1 && KING[to] & masks[at + enemy * 4]
    || l & 1 << 2 && attackers(p, to, side, masks[at + 8] | masks[at + 9] | bit) === 0
    || l & 1 << 3 && !checked
    || l & 1 << 3 + piece
    || l & 1 << 7 && turns === 0
    || l & 1 << 8 && masks[at + 8 + enemy] === masks[at + enemy * 4]
    || l & 1 << 9 && theirs === 0
    || l & 1 << 10 && fewest < 1
    || l & 1 << 11 && fewest < 2
    || l & 1 << 12 && known >> 10 + side & 1
    || l & 1 << 13 && known >> 12 + side & 1
    || l & 1 << 15 && Math.min(known & 3, known >> 2 & 3) < 3
    || l & 1 << 16 && dropped >> piece - 1 & 1) return false;
  if (!(l & 1 << 14)) return true;
  const next = spare++;
  play(p, 16 | to << 5 | piece << 9, next);
  const replies = legal(next);
  spare--;
  return replies > 0;
}
/** Memory after `side` acted, reaching slot `n`. */
function remember(n, side, m) {
  const at = (n << 4) + MEMORY, checks = (m & 31) === 16 && inCheck(n, 1 - side) ? 1 : 0;
  let known = masks[at];
  known = known & ~(3 << side * 2) | Math.min(known >> side * 2 & 3, 2) + 1 << side * 2;
  if ((m & 31) === 16) known |= 1 << 4 + side * 3 + (m >> 9) - 1;
  masks[at] = (known & ~(1 << 12 + side) | checks << 10 + side | checks << 12 + side) & track;
}

/** Writes the position after action `m` in slot `p` to slot `n`: eight words copied, a few bits flipped. */
export function play(p, m, n) {
  const from = p << 3, to = n << 3;
  words[to] = words[from]; words[to + 1] = words[from + 1]; words[to + 2] = words[from + 2]; words[to + 3] = words[from + 3];
  words[to + 4] = words[from + 4]; words[to + 5] = words[from + 5]; words[to + 6] = words[from + 6]; words[to + 7] = words[from + 7];
  const origin = m & 31, square = m >> 5 & 15, piece = m >> 9, bit = 1 << square;
  if (origin > 16) { place(n, origin, bit); return; }
  const at = n << 4, b = n << 5, side = bytes[b + TURN], enemy = 1 - side, phase = bytes[b + PHASE], own = at + (side << 2);
  if (origin === 16) {
    bytes[b + BANK + side * 3 + piece]--;
    masks[own + piece] |= bit;
    masks[at + 8 + side] |= bit;
  } else {
    const taken = victim(p, m), both = 1 << origin | bit;
    masks[own + piece] ^= both;
    masks[at + 8 + side] ^= both;
    if (taken !== 0) {
      masks[at + (enemy << 2) + taken] ^= bit;
      masks[at + 8 + enemy] ^= bit;
      if (capture === 0) bytes[b + BANK + enemy * 3 + taken]++;
      else if (capture === BANKED) {
        const mine = b + BANK + side * 3, held = bytes[mine + 1] + bytes[mine + 2] + bytes[mine + 3];
        bytes[held < capacity ? mine + taken : b + BANK + enemy * 3 + taken]++;
      } else if (capture === SHOVE) shove(n, origin, square, piece, taken, enemy);
    }
    if (capture === TURNCOAT) {
      const turned = reach(piece, square, masks[at + 8] | masks[at + 9]) & masks[at + 8 + enemy] & ~masks[at + enemy * 4];
      for (let k = 1; k < 4; k++) {
        const t = masks[at + enemy * 4 + k] & turned;
        masks[at + enemy * 4 + k] ^= t;
        masks[own + k] |= t;
      }
      masks[at + 8 + enemy] ^= turned;
      masks[at + 8 + side] |= turned;
    }
  }
  if (track !== 0) remember(n, side, m);
  if (phase === SETUP) {
    bytes[b + TURN] = enemy;
    if ((bytes[b + 20] | bytes[b + 21] | bytes[b + 22] | bytes[b + 23] | bytes[b + 24] | bytes[b + 25]) === 0) {
      bytes[b + PHASE] = PLAY;
      bytes[b + TURN] = tempo === BLACK_STARTS ? 1 : 0;
    }
    return;
  }
  if (tempo === 0 || tempo === BLACK_STARTS) bytes[b + TURN] = enemy;
  else if (bytes[b + MORE] > 0 && !inCheck(n, enemy)) bytes[b + MORE]--;
  else {
    bytes[b + TURN] = enemy;
    if (tempo === BLACK_OPENS_TWICE) { bytes[b + MORE] = phase === PLAY ? 1 : 0; bytes[b + PHASE] = PLAY + 1; }
    else bytes[b + MORE] = !bothOne || masks[at + MEMORY] >> enemy * 2 & 3 ? 1 : 0;
  }
  if (distinct) masks[at + MEMORY] = bytes[b + TURN] === side ? square + 1 : 0;
}
function shove(n, from, to, piece, taken, enemy) {
  let dy = (to >> 2) - (from >> 2), dx = (to & 3) - (from & 3);
  if (piece !== 3) { dy = Math.sign(dy); dx = Math.sign(dx); }
  const at = n << 4, landing = step(to, dy, dx);
  if (landing === 0) return;
  if ((masks[at + 8] | masks[at + 9]) & landing) bytes[(n << 5) + BANK + enemy * 3 + taken]++;
  else { masks[at + enemy * 4 + taken] |= landing; masks[at + 8 + enemy] |= landing; }
}
/** The actions before play: putting a king down, or picking a side by its king. */
function place(n, origin, bit) {
  const at = n << 4, b = n << 5, phase = bytes[b + PHASE];
  if (origin === 18) {
    const swap = (masks[at] & bit) !== 0;
    if (swap) {
      const white = masks[at], black = masks[at + 4];
      masks[at] = masks[at + 8] = black << 12;
      masks[at + 4] = masks[at + 9] = white >> 12;
    }
    begin(b, swap ? 1 : 0);
    return;
  }
  // The phase names the king. The side placing it can be the other one.
  masks[at + phase * 4] |= bit;
  masks[at + 8 + phase] |= bit;
  if (masks[at + 4 - phase * 4] === 0) {
    bytes[b + PHASE] = 1 - phase;
    if (!oneForBoth) bytes[b + TURN] = 1 - bytes[b + TURN];
  } else if (oneForBoth) { bytes[b + PHASE] = CHOOSE; bytes[b + TURN] = 1; }
  else begin(b, tempo === BLACK_STARTS && !setup ? 1 : 0);
}
function begin(b, side) {
  bytes[b + PHASE] = setup ? SETUP : PLAY;
  bytes[b + TURN] = side;
  bytes[b + MORE] = bothTwo ? 1 : 0;
}
/** Who acted last: with one action left it is still that player's turn. */
export function mover(p) {
  const turn = bytes[(p << 5) + TURN];
  return tempo === ALWAYS_TWICE && bytes[(p << 5) + MORE] === 0 ? turn : 1 - turn;
}
/** The side that has won without a checkmate, or -1. */
export function arrived(p) {
  const at = p << 4;
  if (line) for (let side = 0; side < 2; side++) for (let i = 0; i < 10; i++) if ((masks[at + 8 + side] & LINES[i]) === LINES[i]) return side;
  if (crossing) { if (masks[at] & 0x000f) return 0; if (masks[at + 4] & 0xf000) return 1; }
  return -1;
}
