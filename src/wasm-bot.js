import { BANK_PIECES, BLACK, KING, WHITE, legalActions } from './rules.js';
import { orderActions } from './bot.js';

/**
 * The WebAssembly twin of the reference search (`engine-wasm/`). It returns the
 * same move as `analyzeAction` or declines, so a caller always has the
 * JavaScript search to fall back to.
 */
const PIECES = [KING, ...BANK_PIECES];
const KEY_CODES = { '-': 0, K: 1, R: 2, B: 3, N: 4 };
const PHASES = { 'place-white-king': 0, 'place-black-king': 1, play: 2 };
const INPUT_BYTES = 65536;
const POSITION_BYTES = 25;
const MAX_DEPTH = 8;

export async function loadWasmBot(source = fetch(new URL('../assets/bot.wasm', import.meta.url))) {
  const response = await source;
  const bytes = response instanceof Uint8Array ? response : await response.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes);
  return createWasmBot(instance.exports);
}

function createWasmBot(engine) {
  return { choose(position, { depth, repetitionAversion = false }) {
    if (!supported(position, depth)) return null;
    const actions = orderActions(position, legalActions(position));
    const known = Object.entries(position.repetitions);
    const size = POSITION_BYTES + 1 + actions.length * 3 + 2 + known.length * (POSITION_BYTES + 1);
    if (!actions.length || size > INPUT_BYTES) return null;
    const input = new Uint8Array(engine.memory.buffer, engine.input(), INPUT_BYTES);
    writePosition(input, 0, position);
    let at = POSITION_BYTES;
    input[at++] = actions.length;
    for (const action of actions) {
      input[at++] = action.type === 'move' ? action.from : action.type === 'drop' ? 16 : 17;
      input[at++] = action.to;
      input[at++] = action.type === 'drop' ? PIECES.indexOf(action.piece) : 0;
    }
    input[at++] = known.length & 255;
    input[at++] = known.length >> 8;
    for (const [key, count] of known) {
      writeKey(input, at, key);
      input[at + POSITION_BYTES] = count;
      at += POSITION_BYTES + 1;
    }
    const chosen = engine.choose(depth, repetitionAversion);
    const [score, nodes] = new Int32Array(engine.memory.buffer, engine.result(), 2);
    return { action: actions[chosen], score, nodes };
  } };
}

/** Classic or unrestricted drops, with each side holding one ordinary army. */
function supported(position, depth) {
  if (position.rules?.experiment || !(position.phase in PHASES)) return false;
  if (!Number.isInteger(depth) || depth < 1 || depth > MAX_DEPTH) return false;
  return [WHITE, BLACK].every((owner) => {
    const held = position.board.filter((occupant) => occupant?.owner === owner).map(({ piece }) => piece);
    const kings = held.filter((piece) => piece === KING).length;
    const placed = position.phase === 'play' || (owner === WHITE && position.phase === 'place-black-king');
    const army = [...held.filter((piece) => piece !== KING), ...position.banks[owner]];
    return kings === Number(placed) && new Set(army).size === army.length;
  });
}

function writePosition(input, at, position) {
  position.board.forEach((occupant, square) => {
    input[at + square] = occupant ? (occupant.owner === WHITE ? 1 : 5) + PIECES.indexOf(occupant.piece) : 0;
  });
  [WHITE, BLACK].forEach((owner, side) => BANK_PIECES.forEach((piece, index) => {
    input[at + 16 + side * 3 + index] = position.banks[owner].filter((held) => held === piece).length;
  }));
  input[at + 22] = position.turn === WHITE ? 0 : 1;
  input[at + 23] = PHASES[position.phase];
  input[at + 24] = Number(Boolean(position.rules?.allowCheckingDrops));
}

/** The same bytes from a repetition key; see `positionKey`. Only play is counted. */
function writeKey(input, at, key) {
  const [turn, board, whiteBank, blackBank] = key.split('|').slice(-4);
  for (let square = 0; square < 16; square += 1) {
    const code = KEY_CODES[board[square * 2 + 1]];
    input[at + square] = code && board[square * 2] === 'b' ? code + 4 : code;
  }
  [whiteBank, blackBank].forEach((bank, side) => ['R', 'B', 'N'].forEach((code, index) => {
    input[at + 16 + side * 3 + index] = bank.split(code).length - 1;
  }));
  input[at + 22] = turn === WHITE ? 0 : 1;
  input[at + 23] = PHASES.play;
}
