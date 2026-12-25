import { BLACK, KING, WHITE, actionKey, legalActions } from './rules.js';

export function boardSelection(square) {
  return { type: 'board', square };
}

export function bankSelection(piece) {
  return { type: 'bank', piece };
}

/** The piece a player is holding: the king they are placing, or the piece they chose. */
export function pieceInHand(position, selection) {
  const owner = position.turn;
  if (position.phase.startsWith('place-')) return { owner: position.phase === 'place-white-king' ? WHITE : BLACK, piece: KING, placing: true };
  if (position.phase === 'choose-side') return null;
  if (selection?.type === 'bank') return { owner, piece: selection.piece, placing: false };
  const occupant = selection && position.board[selection.square];
  return occupant?.owner === owner ? { owner, piece: occupant.piece, placing: false } : null;
}

export function actionsForSelection(position, selection) {
  if (!selection) return [];
  return legalActions(position).filter((action) => {
    if (selection.type === 'board') return action.type === 'move' && action.from === selection.square;
    if (selection.type === 'bank') return action.type === 'drop' && action.piece === selection.piece;
    return false;
  });
}

export function destinations(position, selection) {
  return new Set(actionsForSelection(position, selection).map((action) => action.to));
}

export function actionAt(position, selection, square) {
  return actionsForSelection(position, selection).find((action) => action.to === square) ?? null;
}

const SETUP_ACTIONS = new Set(['place-king', 'choose-side']);
/** Kings are still being placed or picked, so a tap on a square is the whole action. */
export function settingKings(position) {
  return position.phase.startsWith('place-') || position.phase === 'choose-side';
}

export function setupActionAt(position, square) {
  return legalActions(position).find(
    (action) => SETUP_ACTIONS.has(action.type) && action.to === square,
  ) ?? null;
}

export function setupDestinations(position) {
  return new Set(legalActions(position)
    .filter((action) => SETUP_ACTIONS.has(action.type))
    .map((action) => action.to));
}

export function isLegalAction(position, action) {
  const key = actionKey(action);
  return legalActions(position).some((candidate) => actionKey(candidate) === key);
}

// Experiments that change captures or the opening, never which drops may check. With quiet drops
// they refuse exactly what Classic refuses, so the Classic comparison and copy are correct for them.
const QUIET_DROP_EXPERIMENTS = new Set(['permanent-loss', 'capture-bank', 'setup', 'turncoat', 'four-in-line', 'shove', 'double-time', 'mix']);

/** The chosen piece has acted this turn, and another one can still act. */
export function isResting(position, selection) {
  return selection?.type === 'board' && position.research?.acted === selection.square && !actionsForSelection(position, selection).length;
}

/** Squares a drop is refused for the check it would give, or for the mate where only that is not allowed. King safety still counts. */
export function refusedDrops(position, selection) {
  const { experiment, allowCheckingDrops, dropLimit } = position.rules ?? {};
  if (position.phase !== 'play' || selection?.type !== 'bank' || (allowCheckingDrops && dropLimit !== 'no-drop-mate')
      || (experiment && !QUIET_DROP_EXPERIMENTS.has(experiment))) return new Set();
  const allowed = destinations(position, selection);
  const relaxed = { ...position, rules: { ...position.rules, allowCheckingDrops: true, dropLimit: undefined } };
  return new Set(actionsForSelection(relaxed, selection)
    .filter(action => !allowed.has(action.to)).map(action => action.to));
}

export const DROP_REFUSAL = 'A dropped piece may not give check. Your piece is still in reserve.';
