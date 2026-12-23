
/**
 * The strongest engine (`engine-deep/`): it searches as deep as its time allows, so its moves can differ
 * between runs. The other levels search a fixed depth and always answer the same.
 */
const PIECES = ['king', 'rook', 'bishop', 'knight'];
const CAPTURES = {'capture-bank': 1, 'permanent-loss': 2, turncoat: 3, shove: 4, 'double-time': 1};
const PHASES = ['place-white-king', 'place-black-king', 'play'];
const SIZE = 25;

/** Engine codes for the rulesets it plays exactly; null for any other. */
export function engineRules(rules) {
  const name = rules?.experiment;
  if (name && name !== 'four-in-line' && !CAPTURES[name]) return null;
  // Smaller banks overflow back to the captured side, which the engine does not model.
  if (CAPTURES[name] === 1 && rules.bankCapacity !== 6) return null;
  return {capture: CAPTURES[name] ?? 0, flags: (rules?.allowCheckingDrops ? 1 : 0) | (name === 'four-in-line' ? 2 : 0) | (name === 'double-time' ? 8 : 0), tempo: name === 'double-time' ? 2 : 0};
}

function encode(position, bytes, at = 0) {
  position.board.forEach((o, i) => { bytes[at + i] = o ? (o.owner === 'white' ? 1 : 5) + PIECES.indexOf(o.piece) : 0; });
  ['white', 'black'].forEach((side, i) => PIECES.slice(1).forEach((piece, j) => {
    bytes[at + 16 + i * 3 + j] = position.banks[side].filter((x) => x === piece).length;
  }));
  bytes[at + 22] = position.turn === 'white' ? 0 : 1;
  bytes[at + 23] = PHASES.indexOf(position.phase);
  bytes[at + 24] = position.research?.more ?? 0;
}

export function decodeMove(code) {
  const from = code & 31, to = code >> 5 & 15, piece = PIECES[code >> 9 & 3];
  return from === 17 ? {type: 'place-king', to} : from === 16 ? {type: 'drop', piece, to} : {type: 'move', from, to};
}

/** One deep engine. `positions` handed to `think` are every position of the game so far, the current one last. */
export async function deepEngine(source) {
  const bytes = source ?? await (await import('node:fs/promises')).readFile(new URL('../assets/deep.wasm', import.meta.url));
  const {instance: {exports: x}} = await WebAssembly.instantiate(bytes, {env: {now: () => performance.now()}});
  const view = () => new Uint8Array(x.memory.buffer, x.buffer(), 65536);
  return {
    newGame({capture, flags, tempo}) { x.new_game(capture, flags, tempo); },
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
    encode(position) { const out = new Uint8Array(SIZE); encode(position, out); return Array.from(out); },
  };
}
