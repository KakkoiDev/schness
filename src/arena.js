import {
  BANK_PIECES, BLACK, KING, WHITE, banksCaptures, createInitialPosition, createPosition, getResult, isInCheck, opponent, positionKey,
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

/** The pieces that are not on the board, in the reserve of the side that owns them. */
export function boardInventory(board, rules) {
  const banks = { [WHITE]: [], [BLACK]: [] };
  for (const owner of [WHITE, BLACK]) {
    for (const piece of BANK_PIECES) {
      const count = (side) => board.filter((occupant) => occupant?.owner === side && occupant.piece === piece).length;
      // A side holding both rooks took the other one.
      if (!count(owner) && !(banksCaptures(rules) && count(opponent(owner)) > 1)) banks[owner].push(piece);
    }
  }
  return banks;
}

export function buildEditedPosition(board, turn, rules) {
  if (!Array.isArray(board) || board.length !== 16) throw new Error('The board needs 16 squares.');
  for (const owner of [WHITE, BLACK]) {
    for (const piece of [KING, ...BANK_PIECES]) {
      const count = board.filter((occupant) => occupant?.owner === owner && occupant.piece === piece).length;
      if (piece === KING && count !== 1) throw new Error(`${title(owner)} needs one king.`);
      if (count > (banksCaptures(rules) && piece !== KING ? 2 : 1)) throw new Error(`${title(owner)} can have only one ${piece}.`);
    }
  }
  for (const piece of BANK_PIECES) {
    if (board.filter((occupant) => occupant?.piece === piece).length > 2) throw new Error(`There are only two ${piece}s.`);
  }
  const { research } = createInitialPosition(rules);
  if ('more' in research) research.more = 1;
  const base = createPosition({ board, banks: boardInventory(board, rules), turn, phase: 'play', rules, research });
  if (isInCheck(base, opponent(turn))) throw new Error(`${title(opponent(turn))} is in check, so ${title(opponent(turn))} must move.`);
  // A king across the board or four in a line has won before anyone moves.
  if (getResult(base)?.type === 'win' && getResult(base).reason !== 'checkmate') throw new Error('This position is already decided.');
  return createPosition({
    board, banks: base.banks, turn, phase: 'play', rules, research, repetitions: { [positionKey(base)]: 1 },
  });
}

export function putEditorPiece(board, square, piece, rules) {
  const next = board.map((occupant) => occupant ? { ...occupant } : null);
  if (!piece) {
    next[square] = null;
    return next;
  }
  const same = next.flatMap((occupant, index) => occupant?.owner === piece.owner && occupant.piece === piece.piece ? [index] : []);
  const allowed = banksCaptures(rules) && piece.piece !== KING ? 2 : 1;
  if (same.length >= allowed && !same.includes(square)) next[same[0]] = null;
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
