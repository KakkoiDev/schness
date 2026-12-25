import { BLACK, WHITE, captureRule, getResult, isInCheck, opponent, positionKey } from './rules.js';
import { colorName, pieceCode, pieceName, squareName } from './notation.js';

/** Who made a Classic ply. Other rulesets may not alternate, so entries carry their `mover`. */
export function moverOfPly(ply) {
  return ply % 2 === 1 ? WHITE : BLACK;
}

export function actionNotation(position, action, next) {
  const suffix = notationSuffix(position, next);
  if (action.type === 'choose-side') return `${colorName(position.board[action.to].owner)} side${suffix}`;
  if (action.type === 'place-king') return `@K${squareName(action.to)}${suffix}`;
  // Standard algebraic has no notation for a drop; @ follows shogi and crazyhouse.
  if (action.type === 'drop') return `@${pieceCode(action.piece)}${squareName(action.to)}${suffix}`;
  const moving = position.board[action.from];
  const captured = position.board[action.to];
  return `${pieceCode(moving?.piece)}${captured ? 'x' : ''}${squareName(action.to)}${suffix}`;
}

/** Only Black picks a side, once White has placed both kings. */
function sideChoice(position, action) {
  return position.board[action.to].owner === BLACK ? 'Black kept their side. White starts' : 'Black took White’s side and starts';
}

export function actionNote(history, position, action) {
  if (action.type === 'choose-side') return sideChoice(position, action);
  if (action.type === 'place-king') return `King placed on ${squareName(action.to)}`;
  if (action.type === 'drop') return `${pieceName(action.piece)} deployed from reserve`;
  const moving = pieceName(position.board[action.from]?.piece);
  const captured = position.board[action.to];
  if (!captured) return `${moving} to ${squareName(action.to)}`;
  const deployed = arrivedByDeployment(history, action.to) ? 'deployed ' : '';
  const verb = captureRule(position.rules) === 'shove' ? 'shoves' : 'takes';
  return `${moving} ${verb} the ${deployed}${captured.piece} on ${squareName(action.to)}`;
}

export function actionSentence(history, position, action) {
  const mover = colorName(position.turn);
  if (action.type === 'choose-side') return sideChoice(position, action);
  if (action.type === 'place-king') return position.phase === 'place-black-king' && position.turn === WHITE
    ? `White placed Black’s king on ${squareName(action.to)}` : `${mover} placed their king on ${squareName(action.to)}`;
  if (action.type === 'drop') return `${mover} dropped a ${action.piece} on ${squareName(action.to)}`;
  const moving = position.board[action.from]?.piece;
  const captured = position.board[action.to];
  if (!captured) return `${mover} moved a ${moving} to ${squareName(action.to)}`;
  const deployed = arrivedByDeployment(history, action.to) ? 'deployed ' : '';
  const verb = captureRule(position.rules) === 'shove' ? 'shoved' : 'took';
  return `${mover}'s ${moving} ${verb} the ${deployed}${captured.piece} on ${squareName(action.to)}`;
}

export function recordAction(history, position, action, next) {
  return [...history, {
    ply: history.length + 1,
    mover: position.turn,
    action,
    notation: actionNotation(position, action, next),
    note: actionNote(history, position, action),
    sentence: actionSentence(history, position, action),
    resultingKey: positionKey(next),
  }];
}

/** One row per move number: everything White did in a turn, then everything Black did. */
export function pairMoves(history) {
  const rows = [];
  let previous = null;
  for (const entry of history) {
    const mover = entry.mover ?? moverOfPly(entry.ply);
    if (!rows.length || (mover === WHITE && previous !== WHITE)) rows.push({ number: rows.length + 1, [WHITE]: [], [BLACK]: [] });
    rows.at(-1)[mover].push(entry);
    previous = mover;
  }
  return rows;
}

export function moveCount(history) {
  return pairMoves(history).length;
}

export function deploymentCount(history) {
  return history.filter((entry) => entry.action.type === 'drop').length;
}

const moveText = ({ number, white, black }) => [`${number}.`, ...[white, black]
  .map((turn) => turn.map(({ notation }) => notation).join('/'))].filter(Boolean).join(' ');

export function gameText(history) {
  return pairMoves(history).map(moveText).join('  ');
}

/** A whole game to keep or send. A slash joins the actions of one turn. */
export function gameRecord({ variant, result, history }) {
  return [`Schness · ${variant}`, result, '', ...pairMoves(history).map(moveText), ''].join('\n');
}

/** The last piece the player who just acted took this turn and kept, where captures do not go back to their owner. */
export function keptCapture(history, timeline) {
  const mover = history.at(-1)?.mover;
  for (let index = history.length - 1; index >= 0 && history[index].mover === mover; index -= 1) {
    const captured = timeline[index].board[history[index].action.to]?.piece;
    const held = (position) => position.banks[mover].filter((piece) => piece === captured).length;
    if (captured && held(timeline[index + 1]) > held(timeline[index])) return { mover, piece: captured };
  }
  return null;
}

export function captureNotice(history, timeline) {
  const kept = keptCapture(history, timeline);
  return kept ? `${colorName(kept.mover)} took a ${kept.piece} and keeps it.` : '';
}

/**
 * How many plies to walk back so it is the given player's turn again, taking
 * at least one ply. Against the bot that is a full turn: their reply and ours.
 * Zero when there is none, or when hidden armies have been shown since.
 */
export function pliesToUndo(history, timeline, player) {
  for (let taken = 1; taken <= history.length; taken += 1) {
    if (history[history.length - taken].dealt) return 0;
    const position = timeline[timeline.length - 1 - taken];
    if (position && position.turn === player) return taken;
  }
  return 0;
}

function notationSuffix(position, next) {
  if (getResult(next)?.reason === 'checkmate') return '#';
  return isInCheck(next, opponent(position.turn)) ? '+' : '';
}

/** The last action that landed on a square is how its occupant got there. */
function arrivedByDeployment(history, square) {
  for (let index = history.length - 1; index >= 0; index -= 1) {
    if (history[index].action.to === square) return history[index].action.type === 'drop';
  }
  return false;
}
