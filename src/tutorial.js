import {
  BLACK, WHITE, createInitialPosition, createPosition, getResult, occupantOf,
} from './rules.js';
import { actionAt, actionsForSelection, bankSelection, boardSelection, setupActionAt, setupDestinations } from './interaction.js';
import { createCarry } from './carry.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';
import { createBoard, renderBoard, renderReserve } from './board-ui.js';
import { animateAction } from './motion.js';
import { playOn } from './match.js';
import { renderPips, setText } from './table-ui.js';

const KINGS = [[14, WHITE, 'king'], [1, BLACK, 'king']], ROOK = [8, WHITE, 'rook'];

/** One sentence each. The board takes only the action the step teaches, `count` times. */
export const LESSONS = Object.freeze([
  { title: 'Place your king', words: 'Tap any marked square on your bottom row.', allows: ({ type }) => type === 'place-king', count: 1 },
  { title: 'Drop a piece', words: 'Tap your rook below the board, then a marked square.', pieces: KINGS, allows: ({ type, piece }) => type === 'drop' && piece === 'rook', count: 1 },
  { title: 'Move a piece', words: 'Tap your rook on the board, then where it should go.', pieces: [...KINGS, ROOK], allows: ({ type, from }) => type === 'move' && from === 8, count: 1 },
  { title: 'Take two actions', words: 'Act twice, with two different pieces. The orange marks count down.', pieces: [...KINGS, ROOK], allows: () => true, count: 2 },
  { title: 'Capture and keep', words: 'Take the black bishop. Watch it land in your reserve.', pieces: [[12, WHITE, 'king'], [1, BLACK, 'king'], ROOK, [11, BLACK, 'bishop']], allows: ({ type, to }) => type === 'move' && to === 11, count: 1 },
  { title: 'Cross the board', words: 'Move your king to the far row. Checkmate wins, and so does this.', pieces: [[5, WHITE, 'king'], [11, BLACK, 'king']], allows: ({ type, from, to }) => type === 'move' && from === 5 && to < 4, count: 1 },
]);

export function lessonPosition({ pieces }) {
  const rules = variantRules(DEFAULT_VARIANT), opening = createInitialPosition(rules);
  if (!pieces) return opening;
  const board = Array(16).fill(null);
  for (const [square, owner, piece] of pieces) board[square] = occupantOf(owner, piece);
  const reserve = (owner) => ['rook', 'bishop', 'knight'].filter((name) => !pieces.some(([, side, piece]) => side === owner && piece === name));
  return createPosition({
    board, banks: { [WHITE]: reserve(WHITE), [BLACK]: reserve(BLACK) }, turn: WHITE, phase: 'play', rules,
    research: { ...opening.research, more: 1 },
  });
}

/** Giving check, or mate, ends the turn before the second action. */
export function lessonState({ count }, { position, history }) {
  if (history.length === count) return 'done';
  return getResult(position) || position.turn !== WHITE ? 'cut' : 'open';
}

export function initTutorial() {
  const dialog = document.querySelector('#rules-dialog');
  if (!dialog) return;
  const $ = (selector) => dialog.querySelector(selector);
  const board = $('#demo-board'), bank = $('#demo-white-reserve'), back = $('.rules-back'), next = $('.rules-next');
  const segments = [...dialog.querySelectorAll('.steps i')];
  let step = 0, game, selection = null;

  const lesson = () => LESSONS[step];
  const canAct = () => Boolean(game) && lessonState(lesson(), game) === 'open';
  const carry = createCarry({
    board,
    // Inside the dialog: only its own children show above it.
    host: dialog,
    state: () => ({ position: game?.position, selection, canAct: canAct() }),
    lift: (chosen) => { selection = chosen; render(); },
    drop: (square) => {
      if (square === null) selection = null;
      render();
      if (square !== null) chooseSquare(square);
    },
  });
  createBoard(board, { onSquare: chooseSquare, onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)) });
  back.addEventListener('click', () => show(step - 1));
  next.addEventListener('click', () => { if (step === LESSONS.length - 1) dialog.close(); else show(step + 1); });
  $('#demo-restart').addEventListener('click', () => show(step));
  dialog.addEventListener('close', () => carry.cancel());
  dialog.addEventListener('rules-open', () => show(0));

  function show(index) {
    carry.cancel();
    step = index;
    const position = lessonPosition(lesson());
    game = { position, history: [], timeline: [position] };
    selection = null;
    render();
    $('#demo-title').focus({ preventScroll: true });
  }

  function chooseSquare(square) {
    if (!canAct()) return;
    const { position } = game;
    const action = position.phase === 'play' ? actionAt(position, selection, square) : setupActionAt(position, square);
    if (action && lesson().allows(action)) return play(action);
    selection = position.board[square]?.owner === WHITE ? boardSelection(square) : null;
    render();
  }

  function chooseReserve(piece) {
    if (!canAct()) return;
    selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
    render();
  }

  function play(action) {
    const { position: before } = game, carried = carry.holding;
    game = playOn(game, action);
    selection = null;
    render();
    animateAction(board, { action, before, after: game.position, carried, banks: { [WHITE]: bank } });
  }

  function render() {
    const { position, history } = game, { title, words, count } = lesson(), state = lessonState(lesson(), game), live = state === 'open';
    const targets = live && position.phase === 'play' ? actionsForSelection(position, selection).filter(lesson().allows) : [];
    renderBoard(board, position, {
      selected: selection?.type === 'board' ? selection.square : null,
      targets: new Set(targets.map(({ to }) => to)), placements: live ? tutorialHighlights(position).placements : new Set(),
      last: history.at(-1)?.action, dragging: carry.dragged?.square, disabled: !live,
    });
    renderReserve(bank, position.banks[WHITE], WHITE, {
      interactive: true, selected: selection?.type === 'bank' ? selection.piece : null, dragging: carry.dragged?.piece,
      disabled: !live || position.phase !== 'play', onSelect: chooseReserve, onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
    });
    const used = Array(history.length).fill('used');
    renderPips($('#demo-pips'), count === 1 ? null : state === 'cut' ? [...used, 'lost'] : [...used, ...Array(count - history.length).fill('left')]);
    setText($('#demo-title'), title);
    setText($('#demo-instruction'), state === 'done' ? 'Good.' : state === 'cut' ? 'Check. Giving check ends your turn.' : words);
    dialog.querySelector('.steps').setAttribute('aria-label', `Step ${step + 1} of ${LESSONS.length}`);
    segments.forEach((segment, index) => segment.toggleAttribute('data-done', index <= step));
    $('#demo-restart').hidden = !history.length;
    back.hidden = step === 0;
    setText(next, step === LESSONS.length - 1 ? 'Start playing' : 'Next');
    carry.refresh();
  }
}

export function tutorialHighlights(position, selection = null) {
  const placements = position.phase === 'play' ? new Set() : setupDestinations(position);
  const targets = position.phase === 'play'
    ? new Set((selection ? actionsForSelection(position, selection) : []).map((action) => action.to))
    : new Set(placements);
  return { targets, placements };
}
