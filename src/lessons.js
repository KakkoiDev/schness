import { BLACK, WHITE, createInitialPosition, createPosition, getResult, isInCheck, occupantOf } from './rules.js';
import { isResting } from './interaction.js';
import { turnWords } from './turn-line.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';

/** The default game with one action a turn: the first exercises leave the second action out. */
const ONE_ACTION = 'mix-kcx';
/** Quick, and beatable by someone who has just learned the rule. */
export const LESSON_BOT = 'level 1';

const ALL = ['rook', 'bishop', 'knight'], NONE = [];
const mine = ({ history }) => history.filter(({ mover }) => mover === WHITE);
const drops = (game) => mine(game).filter(({ action }) => action.type === 'drop').length;

/**
 * Each exercise is a small game against the bot and adds one rule to the ones before. `goal` reads the game
 * played so far. `turns` ends an exercise that can no longer teach its point, and `missed` says what to try.
 * `then` is the second half of a task, once there is a piece to drop. `again` replaces the task when a turn went by without the goal.
 */
export const LESSONS = Object.freeze([
  { id: 'king', title: 'Place your king', words: 'Tap any marked square on your bottom row.',
    learned: 'The bot placed its king too. Now White starts.', goal: ({ position }) => position.phase === 'play' },
  { id: 'cross', title: 'Cross the board', words: 'Race the bot: be first to walk your king to the far row. Kings may not touch.',
    learned: 'A king that reaches the far row wins the game.', rules: ONE_ACTION,
    pieces: [[12, WHITE, 'king'], [3, BLACK, 'king']], white: NONE, black: NONE, goal: () => false },
  { id: 'drop', title: 'Drop a piece', words: 'Tap a piece below the board, then a marked square. Drop two pieces.',
    learned: 'Every action is a drop or a move.', rules: ONE_ACTION,
    pieces: [[14, WHITE, 'king'], [1, BLACK, 'king']], white: ALL, black: ALL, goal: (game) => drops(game) >= 2 },
  { id: 'keep', title: 'Capture and keep', words: 'Take the black bishop with your rook. Then drop it as your own.',
    learned: 'What you capture is yours to drop. The bot keeps its captures too.', rules: ONE_ACTION,
    pieces: [[12, WHITE, 'king'], [8, WHITE, 'rook'], [1, BLACK, 'king'], [11, BLACK, 'bishop']], white: NONE, black: NONE,
    goal: (game) => drops(game) >= 1, then: ['The bishop is yours.', 'Tap it below the board and drop it.'], turns: 3, missed: 'Take the bishop first. It then waits below the board.' },
  { id: 'two', title: 'Take two actions', words: 'From now on a turn has two actions, with two different pieces.',
    learned: 'The bot took two as well. Only White’s very first turn has one.',
    pieces: [[14, WHITE, 'king'], [8, WHITE, 'rook'], [1, BLACK, 'king']], white: ['bishop', 'knight'], black: ALL,
    goal: ({ history }) => history.some(({ mover }, i) => mover === WHITE && history[i + 1]?.mover === WHITE),
    again: ['Giving check ended your turn.', 'Take two actions without it this time.'] },
  { id: 'check', title: 'Give check', words: 'Attack the black king, with a move or a drop.',
    learned: 'Check ends your turn at once, even with an action left.',
    pieces: [[13, WHITE, 'king'], [8, WHITE, 'rook'], [2, BLACK, 'king']], white: ['bishop', 'knight'], black: ALL,
    goal: ({ history, timeline }) => history.some(({ mover }, i) => mover === WHITE && isInCheck(timeline[i + 1], BLACK)) },
  { id: 'mate', title: 'Checkmate', words: 'Attack the king so that it cannot get away. One move does it.',
    learned: 'Checkmate wins. A drop may give check, but never checkmate.',
    pieces: [[12, WHITE, 'king'], [7, WHITE, 'rook'], [14, WHITE, 'rook'], [0, BLACK, 'king']], white: NONE, black: NONE,
    goal: () => false, turns: 1, missed: 'The king got away. Keep the upper rook still: it guards the way out.' },
  { id: 'win', title: 'Win a game', words: 'You are a rook ahead. Give checkmate or cross the board.',
    learned: 'You know the whole game.',
    pieces: [[14, WHITE, 'king'], [8, WHITE, 'rook'], [1, BLACK, 'king']], white: ALL, black: ['bishop', 'knight'], goal: () => false },
]);

export function lessonPosition({ pieces, white, black, rules: id = DEFAULT_VARIANT }) {
  const rules = variantRules(id), opening = createInitialPosition(rules);
  if (!pieces) return opening;
  const board = Array(16).fill(null);
  for (const [square, owner, piece] of pieces) board[square] = occupantOf(owner, piece);
  return createPosition({
    board, banks: { [WHITE]: white, [BLACK]: black }, turn: WHITE, phase: 'play', rules,
    research: { ...opening.research, ...('more' in opening.research ? { more: 1 } : {}) },
  });
}

/** The bot answers before an exercise ends, so its reply is seen. Winning ends any exercise well. */
export function lessonState(lesson, game) {
  const { position, history } = game, result = getResult(position);
  if (result) return result.winner === WHITE ? 'done' : 'lost';
  if (position.turn !== WHITE) return 'open';
  if (lesson.goal(game)) return 'done';
  const turns = history.filter(({ mover }, i) => mover === WHITE && history[i + 1]?.mover === BLACK).length;
  return turns >= lesson.turns ? 'missed' : 'open';
}

/** What to say, as one or two sentences: how it ended, what stands in the way now, or the task. */
export function lessonWords(lesson, game, { selection = null, refused = false } = {}) {
  const state = lessonState(lesson, game), { position, history } = game;
  if (state === 'done') return ['Good.', lesson.learned];
  if (state === 'missed') return [lesson.missed];
  if (state === 'lost') {
    const { winner, reason } = getResult(position);
    return [winner !== BLACK ? 'Nobody wins this one.' : reason === 'crossing' ? 'The bot’s king crossed first.' : reason === 'checkmate' ? 'The bot gave checkmate.' : 'The bot wins this one.', 'Try it again.'];
  }
  if (position.phase === 'play' && position.turn === WHITE) {
    const { title, more } = turnWords(game, { me: WHITE, selection, refused });
    const halfway = position.research.more === 0 && history.at(-1)?.mover === WHITE;
    if (refused || isResting(position, selection) || (!selection && (halfway || isInCheck(position, WHITE)))) return [`${title}.`, more];
  }
  if (lesson.then && position.turn === WHITE && position.banks[WHITE].length) return lesson.then;
  return lesson.again && history.some(({ mover }) => mover === BLACK) ? lesson.again : [lesson.words];
}
