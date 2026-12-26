import { actionKey, actsTwice, applyAction, getResult, kingSquare, legalActions, opponent, positionKey } from './rules.js';
import { colorName, squareName } from './notation.js';
import { deploymentCount, moveCount } from './history.js';

export function makeActionMessage(position, action) {
  const wanted = actionKey(action);
  const legal = legalActions(position).find((candidate) => actionKey(candidate) === wanted);
  if (!legal) throw new Error('Cannot send an illegal action');
  const next = applyAction(position, legal);
  return { type: 'action', action: legal, before: positionKey(position), after: positionKey(next) };
}

export function applyActionMessage(position, message) {
  if (!message || message.type !== 'action' || typeof message.before !== 'string' ||
      typeof message.after !== 'string' || !message.action) throw new Error('Malformed game message');
  if (message.before !== positionKey(position)) throw new Error('Peer position is out of sync');
  const wanted = actionKey(message.action);
  const legal = legalActions(position).find((candidate) => actionKey(candidate) === wanted);
  if (!legal) throw new Error('Peer sent an illegal action');
  const next = applyAction(position, legal);
  if (message.after !== positionKey(next)) throw new Error('Peer position hash does not match');
  return next;
}

/**
 * How the match ended, for the turn line, as the player at this screen sees it.
 * The detail is generated from the final position: naming the mating piece and
 * the square is what turns a loss into something learnable.
 */
export function outcomeSummary({ position, timeline = [], history = [], humanColor, ending = null }) {
  if (ending) {
    const mine = ending.loser === humanColor;
    if (ending.reason === 'draw') return ending.both ? { title: 'Draw', detail: 'You both resigned.' } : { title: 'Draw agreed', detail: '' };
    if (ending.reason === 'left') return { title: 'You win', detail: 'Your opponent left.' };
    // The clock, not a choice, ended it: never call that a resignation.
    if (ending.reason === 'time') return { title: mine ? 'You lose on time' : 'You win on time', detail: '' };
    if (ending.reason === 'resign') {
      return mine ? { title: 'You resigned', detail: `${colorName(opponent(humanColor))} wins.` }
        : { title: 'You win', detail: 'Your opponent resigned.' };
    }
    return { title: 'Game stopped', detail: ending.detail };
  }
  const result = getResult(position);
  if (!result) return null;
  if (result.type === 'draw') return { title: 'Draw', detail: DRAW_COPY[result.reason] };
  const mine = result.winner === humanColor;
  const title = `${mine ? 'You win' : 'You lose'} ${WIN_COPY[result.reason]}`;
  if (result.reason !== 'checkmate') return { title, detail: '' };
  return { title, detail: mine ? winDetail(position, history) : lossDetail(position, timeline, history, humanColor) };
}

const WIN_COPY = Object.freeze({ checkmate: 'by checkmate', repetition: 'by repetition', 'four-in-line': 'with four in line',
  crossing: 'by crossing the board', stalemate: 'by stalemate', 'threefold-repetition': 'by repetition' });
const DRAW_COPY = Object.freeze({
  stalemate: 'No legal move is left.',
  'setup-blocked': 'A piece has nowhere to go.',
  'threefold-repetition': 'The same position came up three times.',
});

/**
 * The action the losing side could have played instead: a shallow two-ply check.
 */
export function missedDefence(timeline, history, player) {
  const node = timeline[history.length - 2];
  if (!node || node.turn !== player) return null;
  const played = actionKey(history[history.length - 2]?.action ?? null);
  for (const action of legalActions(node)) {
    if (actionKey(action) === played) continue;
    if (!hasMateInOne(applyAction(node, action))) return action;
  }
  return null;
}

function winDetail(position, history) {
  const last = history.at(-1);
  const square = last ? squareName(last.action.to) : null;
  const piece = last?.action.type === 'drop'
    ? last.action.piece : position.board[last?.action.to]?.piece;
  const deployed = last && arrivedFromReserve(history, last.action.to) ? 'deployed ' : '';
  const opening = piece && square
    ? `The ${deployed}${piece} on ${square} closed off the last square.`
    : 'There was no square left for the king.';
  return `${opening} ${moveCount(history)} moves, ${deploymentCount(history)} deployments.`;
}

function lossDetail(position, timeline, history, humanColor) {
  const king = kingSquare(position, humanColor);
  const where = king === null ? '' : ` on ${squareName(king)}`;
  // Two actions deliver a Double time mate, and the search for a missed defence looks one ahead.
  if (actsTwice(position.rules)) return `Your king ran out of squares${where}.`;
  const missed = missedDefence(timeline, history, humanColor);
  const advice = missed
    ? ` ${describeDefence(missed, timeline[history.length - 2])} would have blocked it.`
    : ' Nothing on the board or in your reserve could have stopped it.';
  return `Your king ran out of squares${where}.${advice}`;
}

function describeDefence(action, node) {
  if (action.type === 'drop') return `A deployment on ${squareName(action.to)}`;
  const piece = node?.board[action.from]?.piece ?? 'piece';
  return `Moving the ${piece} to ${squareName(action.to)}`;
}

function hasMateInOne(position) {
  const already = getResult(position);
  if (already) return already.type === 'win';
  return legalActions(position)
    .some((action) => getResult(applyAction(position, action))?.reason === 'checkmate');
}

/** Follows a piece back through its moves to see if it began as a deployment. */
function arrivedFromReserve(history, square) {
  let target = square;
  for (let index = history.length - 1; index >= 0; index -= 1) {
    const action = history[index].action;
    if (action.to !== target) continue;
    if (action.type === 'drop') return true;
    if (action.type === 'place-king') return false;
    target = action.from;
  }
  return false;
}
