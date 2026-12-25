import {actsTwice, captureRule} from './rules.js';

/**
 * The strongest engine (`engine-deep/`): it searches as deep as its time allows, so its moves can differ
 * between runs. The other levels search a fixed depth and always answer the same.
 */
const PIECES = ['king', 'rook', 'bishop', 'knight'];
const CAPTURES = ['return', 'keep', 'gone', 'turn', 'shove'];
const PHASES = ['place-white-king', 'place-black-king', 'setup', 'play', null, 'choose-side'];
const SIZE = 27;
/** `limit` in `engine-deep/src/position.rs`: when a drop may give check. */
const LIMITS = {
  'home-half-check': 1, 'distant-check': 1 << 1, 'supported-check': 1 << 2, 'countercheck-only': 1 << 3,
  'knight-check': 1 << 4 | 1 << 5, 'bishop-check': 1 << 4 | 1 << 6, 'rook-check': 1 << 5 | 1 << 6,
  'first-turn-quiet': 1 << 7, 'protected-first-turn': 1 << 7 | 1 << 8, 'protected-recurring': 1 << 8, 'protected-opening': 1 << 9,
  'mutual-one': 1 << 10, 'mutual-two': 1 << 11, 'limited-check': 1 << 12, cooldown: 1 << 13, 'no-drop-mate': 1 << 14,
  grace: 1 << 15, 'quiet-return': 1 << 15 | 1 << 16,
};

/** The engine's switches for a ruleset; null for one it does not know. */
export function engineRules(rules) {
  const name = rules?.experiment;
  const capture = CAPTURES.indexOf(captureRule(rules)), twice = actsTwice(rules);
  if (name && !['four-in-line', 'setup', 'mix'].includes(name) && !capture && !LIMITS[name]) return null;
  const flags = [rules?.allowCheckingDrops, rules?.line || name === 'four-in-line', false, twice, rules?.setup, rules?.hiddenSetup,
    rules?.opening === 'both-one', rules?.opening === 'both-two', rules?.kings === 'black-first', rules?.kings === 'one-for-both',
    rules?.draws === 'black', rules?.crossing, rules?.turn === 'two-different'];
  return {
    capture,
    flags: flags.reduce((sum, on, bit) => sum | (on ? 1 << bit : 0), 0),
    tempo: twice ? 2 : rules?.firstPlayer === 'black' ? 3 : 0,
    limits: LIMITS[rules?.dropLimit ?? name] ?? 0,
    capacity: rules?.bankCapacity ?? 6,
  };
}

/** Turns, kinds dropped and checking drops, as `Position::memory` packs them. */
function memory({research, rules}) {
  if (!research) return 0;
  if (rules?.turn === 'two-different') return research.acted === undefined ? 0 : research.acted + 1;
  return ['white', 'black'].reduce((bits, side, i) => bits | research.turns[side] << i * 2
    | research.deployed[side].reduce((kinds, piece) => kinds | 1 << PIECES.indexOf(piece) - 1, 0) << 4 + i * 3
    | (research.checkingDrops?.[side] ? 1 : 0) << 10 + i | (research.lastCheckingDrop?.[side] ? 1 : 0) << 12 + i, 0);
}

function encode(position, bytes, at = 0) {
  position.board.forEach((o, i) => { bytes[at + i] = o ? (o.owner === 'white' ? 1 : 5) + PIECES.indexOf(o.piece) : 0; });
  ['white', 'black'].forEach((side, i) => PIECES.slice(1).forEach((piece, j) => {
    bytes[at + 16 + i * 3 + j] = position.banks[side].filter((x) => x === piece).length;
  }));
  bytes[at + 22] = position.turn === 'white' ? 0 : 1;
  bytes[at + 23] = PHASES.indexOf(position.phase);
  bytes[at + 24] = position.research?.more ?? 0;
  const remembered = memory(position);
  bytes[at + 25] = remembered & 255;
  bytes[at + 26] = remembered >> 8;
}

export function decodeMove(code) {
  const from = code & 31, to = code >> 5 & 15, piece = PIECES[code >> 9 & 3];
  return from === 18 ? {type: 'choose-side', to} : from === 17 ? {type: 'place-king', to} : from === 16 ? {type: 'drop', piece, to} : {type: 'move', from, to};
}

/** One deep engine. `positions` handed to `think` are every position of the game so far, the current one last. */
export async function deepEngine(source) {
  const bytes = source ?? await (await import('node:fs/promises')).readFile(new URL('../assets/deep.wasm', import.meta.url));
  const {instance: {exports: x}} = await WebAssembly.instantiate(bytes, {env: {now: () => performance.now()}});
  const view = () => new Uint8Array(x.memory.buffer, x.buffer(), 65536);
  return {
    newGame({capture, flags, tempo, limits, capacity}) { x.new_game(capture, flags, tempo, limits, capacity); },
    setWeights(weights) { weights.forEach((w, i) => x.set_weight(i, w)); },
    think(positions, millis, depth = 60) {
      const b = view(), earlier = positions.slice(0, -1).filter((p) => p.phase === 'play');
      encode(positions.at(-1), b);
      b[SIZE] = earlier.length & 255; b[SIZE + 1] = earlier.length >> 8;
      earlier.forEach((p, i) => { encode(p, b, SIZE + 2 + i * (SIZE + 1)); b[SIZE + 2 + i * (SIZE + 1) + SIZE] = 1; });
      const action = decodeMove(x.think(millis, depth));
      const [score, completedDepth, nodes] = new Int32Array(x.memory.buffer, x.out(), 3);
      return {action, score, completedDepth, nodes};
    },
    /** What `lineThrough` in `puzzle.js` answers, many times faster: a line from `action` to mate in time, or null. */
    lineThrough(position, action, actions) {
      const b = view();
      encode(position, b);
      const n = x.mate_line(action.type === 'drop' ? 16 : action.from, action.to, Math.max(0, PIECES.indexOf(action.piece)), actions);
      return n ? Array.from({length: n}, (_, i) => decodeMove(b[i * 2] | b[i * 2 + 1] << 8)) : null;
    },
    /** Every legal action with the bytes of the position it leads to. */
    expand(position) {
      const b = view();
      encode(position, b);
      const n = x.expand();
      return Array.from({length: n}, (_, i) => {
        const at = i * (SIZE + 2);
        return {action: decodeMove(b[at] | b[at + 1] << 8), bytes: Array.from(b.subarray(at + 2, at + 2 + SIZE))};
      });
    },
    /** The position as the engine sees it, without the memory its rules never read. */
    normal(position) {
      const b = view();
      encode(position, b);
      x.normalize();
      return Array.from(b.subarray(0, SIZE));
    },
  };
}
