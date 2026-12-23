import {
  BANK_PIECES, BLACK, KING, WHITE, createPosition, isInCheck, opponent, positionKey,
} from './rules.js';
import { AI_DEPTHS, BOT_LEVELS } from './settings.js';
import { levelDepth } from './watch.js';

export const CONTROLLERS = Object.freeze(['human', 'learning', 'steady', 'sharp', ...BOT_LEVELS]);

/** How long Deep thinks about each action. */
export const DEEP_MILLIS = 1000;
/** A level stops at its depth. This only ends a search that would keep the player waiting. */
export const LEVEL_MILLIS = 10_000;

export function normalizeController(value, fallback = 'level 3') {
  return CONTROLLERS.includes(value) ? value : fallback;
}

export function controllerSearch(controller) {
  if (controller === 'human') return null;
  // Without its engine, Deep answers as Sharp.
  if (controller === 'deep') return { ...controllerSearch('sharp'), deepMillis: DEEP_MILLIS };
  const level = Number(/^level (\d+)$/.exec(controller)?.[1]);
  // Without its engine, a level answers from the JavaScript bot, as deep as that one goes.
  if (level) return { depth: Math.min(level, AI_DEPTHS.sharp), repetitionAversion: false, deepMillis: LEVEL_MILLIS, deepDepth: level };
  return { depth: levelDepth(controller), repetitionAversion: controller === 'sharp' };
}

/** What the bot worker needs for the last position of `timeline`; null when a person moves. */
export function botRequest(controller, timeline) {
  const search = controllerSearch(controller);
  if (!search) return null;
  return { position: timeline.at(-1), ...search, ...(search.deepMillis ? { past: timeline.slice(0, -1) } : {}) };
}

export function boardInventory(board) {
  const banks = { [WHITE]: [], [BLACK]: [] };
  for (const owner of [WHITE, BLACK]) {
    for (const piece of BANK_PIECES) {
      if (!board.some((occupant) => occupant?.owner === owner && occupant.piece === piece)) banks[owner].push(piece);
    }
  }
  return banks;
}

export function buildEditedPosition(board, turn) {
  if (!Array.isArray(board) || board.length !== 16) throw new Error('The board needs 16 squares.');
  for (const owner of [WHITE, BLACK]) {
    for (const piece of [KING, ...BANK_PIECES]) {
      const count = board.filter((occupant) => occupant?.owner === owner && occupant.piece === piece).length;
      if (piece === KING && count !== 1) throw new Error(`${title(owner)} needs exactly one king.`);
      if (count > 1) throw new Error(`${title(owner)} can only own one ${piece}.`);
    }
  }
  const base = createPosition({ board, banks: boardInventory(board), turn, phase: 'play' });
  if (isInCheck(base, opponent(turn))) throw new Error(`${title(opponent(turn))} cannot already be in check when it is ${title(turn)}'s turn.`);
  return createPosition({
    board, banks: base.banks, turn, phase: 'play', repetitions: { [positionKey(base)]: 1 },
  });
}

export function putEditorPiece(board, square, piece) {
  const next = board.map((occupant) => occupant ? { ...occupant } : null);
  if (!piece) {
    next[square] = null;
    return next;
  }
  for (let index = 0; index < next.length; index += 1) {
    if (next[index]?.owner === piece.owner && next[index].piece === piece.piece) next[index] = null;
  }
  next[square] = { ...piece };
  return next;
}

function title(value) {
  return `${value[0].toUpperCase()}${value.slice(1)}`;
}

/** Move the human seat while preserving the opponent's selected strength. */
export function humanSeatControllers(side, white, black) {
  const bot = [white, black].find(value => value !== 'human') ?? 'level 3';
  if (side === WHITE) return { white: 'human', black: normalizeController(bot) };
  if (side === BLACK) return { white: normalizeController(bot), black: 'human' };
  return { white: white === 'human' ? bot : white, black: black === 'human' ? bot : black };
}
