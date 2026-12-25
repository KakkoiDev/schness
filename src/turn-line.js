import { WHITE, BLACK, getResult, isInCheck, opponent } from './rules.js';
import { captureNotice, keptCapture, lastShove, shoveWords } from './history.js';
import { boardSelection, isResting, refusedDrops } from './interaction.js';
import { pieceName } from './notation.js';

/** Rulesets where a turn is two actions carry `more`, the actions left after this one. */
const twoActions = (position) => 'more' in (position.research ?? {});

/** Check given with the first of two actions ends the turn there. */
function turnCutShort({ position, history, timeline }) {
  const last = history.at(-1);
  return twoActions(position) && position.phase === 'play' && last?.mover === opponent(position.turn)
    && timeline.at(-2).research.more > 0 && isInCheck(position, position.turn);
}

/** A turn that began with one action left: normally only the starter's first. */
const isFirstTurn = ({ position, history }) => !position.research.more
  && (['place-king', 'choose-side'].includes(history.at(-1)?.action.type) || history.at(-1)?.mover === opponent(position.turn));

/** One mark per action beside the name of whoever is on move: used, lost to a check, or left. */
export function pipMarks(game) {
  const { position } = game, marks = { [WHITE]: null, [BLACK]: null };
  if (!twoActions(position) || position.phase !== 'play' || getResult(position)) return marks;
  marks[position.turn] = isFirstTurn(game) ? ['left'] : position.research.more ? ['left', 'left'] : ['used', 'left'];
  if (turnCutShort(game)) marks[opponent(position.turn)] = ['used', 'lost'];
  return marks;
}

export function pipLabel(marks) {
  if (marks.includes('lost')) return 'Giving check ends your turn';
  if (marks.length === 1) return 'Your first turn has one action.';
  return marks.includes('used') ? 'One action left' : '2 actions';
}

/** The first visit can be ahead of the bot's engine. */
export const BOT_LOADING = Object.freeze({ title: 'The bot is loading', more: 'It moves as soon as it is ready.' });

/** What an unfinished game says above the board. Results come from `outcomeSummary`. */
export function turnWords(game, { me, selection = null, refused = false, bot = false, loading = false }) {
  const { position, history, timeline } = game;
  const say = (title, more = '', tone = 'calm') => ({ tone, title, more });
  if (position.turn !== me && bot && loading) return say(BOT_LOADING.title, BOT_LOADING.more);
  if (position.turn !== me) return bot ? say('Bot is thinking') : say('Their turn', 'Waiting for their move.');
  if (position.phase === 'choose-side') return say('Pick a side', 'Tap a king. White’s side starts; take it and the kings trade files.');
  if (position.phase.startsWith('place-')) {
    return position.phase === (me === WHITE ? 'place-white-king' : 'place-black-king')
      ? say('Place your king', 'Pick a square on your bottom row.')
      : say('Place your opponent’s king', 'Pick a square on their row. Then they pick a side.');
  }
  const forbidden = position.rules?.allowCheckingDrops ? 'checkmate' : 'check';
  if (refused) return say(`Not there: a drop may not give ${forbidden}`, 'Your piece is still in your hand.', 'alert');
  if (selection) {
    if (isResting(position, selection)) return say('That piece has acted', 'Use a different piece this turn.');
    const piece = selection.type === 'bank' ? selection.piece : position.board[selection.square].piece;
    return say(`${pieceName(piece)} in hand`, refusedDrops(position, selection).size
      ? `Striped squares would give ${forbidden}. A drop may not.` : 'Tap a marked square.');
  }
  if (position.phase === 'setup') return say('Place your army', 'Pick a piece, then a square.');
  const twice = twoActions(position), distinct = position.rules?.turn === 'two-different';
  const any = distinct ? 'Two actions, with two different pieces.' : twice ? 'Two actions: move, drop, or both.' : 'Move or drop a piece.';
  if (isInCheck(position, me)) return say('You are in check', turnCutShort(game) ? 'Their turn ended when they gave check.' : any, 'alert');
  if (twice && !position.research.more) {
    if (isFirstTurn(game)) return say('Your turn', 'Your first turn has one action.');
    const kept = keptCapture(history, timeline), shove = lastShove(history, timeline);
    if (shove) return say(`You shoved ${shoveWords(shove)}`, 'One action left');
    return kept ? say(`You took a ${kept.piece}. It is yours to drop`, 'One action left') : say('One action left', distinct && isResting(position, boardSelection(position.research.acted)) ? 'Use a different piece.' : 'Move, drop, or both.');
  }
  return say('Your turn', captureNotice(history, timeline) || any);
}

/** What a puzzle says above the board. `counted` is the mate distance in words, or null to keep it secret. */
export function puzzleWords(state, { attacker, counted }) {
  const side = attacker === WHITE ? 'White' : 'Black', distance = counted ? `${counted}.` : '';
  if (state === 'solved') return { tone: 'end', title: 'Solved', more: distance };
  if (state === 'shown') return { tone: 'end', title: 'That was the answer', more: distance };
  if (state === 'checking') return { tone: 'calm', title: 'Checking your move', more: 'Looking for a forced mate after it.' };
  if (state === 'wrong') return { tone: 'alert', title: 'That does not force mate', more: 'Try another action.' };
  return {
    tone: 'calm', title: `${side} to move. ${counted ?? 'Find the mate'}`,
    more: { right: 'Right so far. Keep going.', hint: 'Start with this piece.' }[state] ?? 'Find the forced mate.',
  };
}
