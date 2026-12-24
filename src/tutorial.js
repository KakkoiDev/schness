import {
  BLACK, WHITE, applyAction, createInitialPosition, createPosition, getResult, legalActions, occupantOf,
} from './rules.js';
import { actionAt, actionsForSelection, bankSelection, boardSelection, setupActionAt, setupDestinations } from './interaction.js';
import { movedEnough } from './drag.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';
import { createBoard, pieceElement, renderBoard, renderReserve } from './board-ui.js';

const LESSONS = {
  // Rule 1 states a fact, so its affordance is the fact: two kings on the
  // named squares, and a move that shows which way each side travels.
  board: { title: 'The board is 4 × 4', instruction: 'Files a–d, ranks 1–4. Move your king and watch it travel up the board; Black’s comes down.', coordinates: true },
  kings: { title: 'Place the kings', instruction: 'Put your king on any highlighted home-row square. Black will place theirs, then the game continues.' },
  deploy: { title: 'Two actions every turn', instruction: 'Act twice: move your king, deploy a reserve piece, or one of each. A deployment may not check Black.' },
  capture: { title: 'You keep what you capture', instruction: 'Capture the black knight with your rook. It joins your reserve, so your second action can deploy it.' },
};

export function initTutorial({ autoStart = false } = {}) {
  const root = document.querySelector('#rules-demo');
  if (!root) return;
  const $ = (selector) => root.querySelector(selector);
  const worker = new Worker('./src/bot-worker.js', { type: 'module' });
  let lesson = 'board';
  let position = lessonPosition(lesson);
  let selection = null;
  let thinking = false;
  let request = 0;
  let drag;
  let suppressClick = false;

  buildBoard();
  document.querySelectorAll('.rule-demo-trigger').forEach((button) => button.addEventListener('click', () => open(button.dataset.lesson)));
  $('#demo-close').addEventListener('click', () => { root.hidden = true; cancel(); });
  $('#demo-restart').addEventListener('click', () => open(lesson, false));
  worker.addEventListener('message', ({ data }) => {
    if (data.request !== request) return;
    if (data.action) position = applyAction(position, data.action);
    if (position.turn === BLACK && !getResult(position)) return askMachine();
    thinking = false;
    setFeedback(getResult(position) ? 'solved' : 'ready', getResult(position) ? resultText() : 'The machine moved. Your turn.');
    render();
  });
  document.addEventListener('pointermove', moveDrag, { passive: false });
  document.addEventListener('pointerup', endDrag);
  document.addEventListener('pointercancel', cancelDrag);
  document.querySelector('#rules-dialog')?.addEventListener('close', cancel);
  document.querySelector('#rules-dialog')?.addEventListener('rules-open', () => open(lesson, false));
  if (autoStart && !tutorialSeen()) setTimeout(() => open('kings'), 0);

  function open(next, scroll = true) {
    cancel();
    lesson = next;
    position = lessonPosition(lesson);
    selection = null;
    const dialog = root.closest('dialog');
    if (dialog && !dialog.open) dialog.showModal();
    root.hidden = false;
    rememberTutorial();
    $('#demo-title').textContent = LESSONS[lesson].title;
    $('#demo-instruction').textContent = LESSONS[lesson].instruction;
    // Square names belong to the lesson that is about the squares, and to the
    // demo board only — the site-wide coordinate preference stays where move
    // lists are, which is where following notation actually happens.
    root.dataset.coordinates = String(Boolean(LESSONS[lesson].coordinates));
    setFeedback('ready', lesson === 'kings' ? 'Place your king on the highlighted row.' : 'Your turn — tap or drag a piece.');
    render();
    // The dialog used to be handed to a new visitor scrolled to the middle of
    // itself: rule 2's heading clipped at the top and the demo board cut off
    // at the bottom. Opening a lesson keeps the reading at the top.
    if (scroll) root.closest('.dialog-body').scrollTo({ top: 0 });
  }

  function cancel() {
    request += 1;
    thinking = false;
    cancelDrag();
  }

  function buildBoard() {
    createBoard($('#demo-board'), {
      onSquare: (square) => { if (!suppressClick) chooseSquare(square); },
      onPointerDown: (event, square, button) => beginBoardDrag(event, square, button),
    });
  }

  function chooseSquare(square) {
    if (!canAct()) return;
    const action = position.phase === 'play' ? actionAt(position, selection, square) : setupActionAt(position, square);
    if (action) return play(action);
    const occupant = position.board[square];
    selection = occupant?.owner === WHITE ? boardSelection(square) : null;
    render();
  }

  function chooseReserve(piece) {
    if (!canAct() || position.phase !== 'play') return;
    selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
    render();
  }

  function play(action) {
    position = applyAction(position, action);
    selection = null;
    render();
    if (getResult(position)) return setFeedback('solved', resultText());
    if (position.turn === WHITE) {
      return setFeedback('correct', lesson === 'capture' && action.type === 'move' && action.to === 5
        ? 'Captured — the knight is yours. Deploy it, or make another move.' : 'One more action this turn.');
    }
    thinking = true;
    setFeedback('correct', 'Legal move. The machine is replying…');
    askMachine();
  }

  function askMachine() {
    request += 1;
    render();
    worker.postMessage({ position, depth: 2, repetitionAversion: true, request });
  }

  function canAct() { return !thinking && position.turn === WHITE && !getResult(position); }

  function render() {
    const { targets, placements } = tutorialHighlights(position, selection);
    renderBoard($('#demo-board'), position, {
      selected: selection?.type === 'board' ? selection.square : null, targets,
      placements: canAct() ? placements : new Set(),
      dragging: drag?.active ? drag.selection?.square : null, disabled: !canAct(),
    });
    renderReserve($('#demo-white-reserve'), position.banks[WHITE], WHITE, {
      interactive: true, selected: selection?.type === 'bank' ? selection.piece : null,
      dragging: drag?.active ? drag.selection?.piece : null,
      disabled: !canAct() || position.phase !== 'play', onSelect: chooseReserve, onPointerDown: beginBankDrag,
    });
    renderReserve($('#demo-black-reserve'), position.banks[BLACK], BLACK);
    $('#demo-white-label').textContent = `Your reserve · ${position.banks[WHITE].length}`;
    $('#demo-black-label').textContent = `Black reserve · ${position.banks[BLACK].length}`;
  }

  function setFeedback(state, message) {
    const box = $('#demo-feedback');
    box.dataset.state = state;
    box.querySelector('span').textContent = state === 'solved' || state === 'correct' ? '✓' : '●';
    box.querySelector('p').textContent = message;
  }

  function resultText() {
    const result = getResult(position);
    return result?.type === 'win' ? `${result.winner === WHITE ? 'You win' : 'Black wins'} by checkmate.` : 'The demo ended in a draw.';
  }

  function beginBoardDrag(event, square, button) {
    const occupant = position.board[square];
    if (!event.isPrimary || !canAct() || occupant?.owner !== WHITE || position.phase !== 'play') return;
    drag = dragStart(event, boardSelection(square), WHITE, occupant.piece, button);
  }

  function beginBankDrag(event, piece, button) {
    if (!event.isPrimary || !canAct() || position.phase !== 'play') return;
    drag = dragStart(event, bankSelection(piece), WHITE, piece, button);
  }

  function dragStart(event, chosen, owner, piece, element) {
    return { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
      selection: chosen, owner, piece, pieceRect: element.querySelector('.piece')?.getBoundingClientRect() };
  }

  function moveDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && movedEnough(drag, event)) {
      drag.active = true;
      selection = drag.selection;
      drag.ghost = pieceElement(drag.owner, drag.piece);
      drag.ghost.classList.add('drag-ghost');
      if (drag.pieceRect) Object.assign(drag.ghost.style, { width: `${drag.pieceRect.width}px`, height: `${drag.pieceRect.height}px` });
      (root.closest('dialog') || document.body).append(drag.ghost);
      render();
    }
    if (!drag.active) return;
    event.preventDefault();
    Object.assign(drag.ghost.style, { left: `${event.clientX}px`, top: `${event.clientY}px` });
  }

  function endDrag(event) {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const ended = drag;
    drag = null;
    ended.ghost?.remove();
    if (!ended.active) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('#demo-board .square');
    const action = target ? actionAt(position, ended.selection, Number(target.dataset.square)) : null;
    event.preventDefault();
    suppressClick = true;
    setTimeout(() => { suppressClick = false; }, 0);
    if (action) play(action); else { selection = null; render(); }
  }

  function cancelDrag() { drag?.ghost?.remove(); drag = null; }
}

export function tutorialHighlights(position, selection = null) {
  const placements = position.phase === 'play' ? new Set() : setupDestinations(position);
  const targets = position.phase === 'play'
    ? new Set((selection ? actionsForSelection(position, selection) : []).map((action) => action.to))
    : new Set(placements);
  return { targets, placements };
}

function tutorialSeen() {
  try { return localStorage.getItem('schness-tutorial-seen') === '1'; } catch { return false; }
}

function rememberTutorial() {
  try { localStorage.setItem('schness-tutorial-seen', '1'); } catch { /* Private storage must not block learning. */ }
}

export function lessonPosition(lesson) {
  const rules = variantRules(DEFAULT_VARIANT);
  if (lesson === 'kings') return createInitialPosition(rules);
  const board = Array(16).fill(null);
  // In the corner, the capture on b3 gives no check, so the turn goes on.
  board[lesson === 'capture' ? 3 : 1] = occupantOf(BLACK, 'king');
  board[13] = occupantOf(WHITE, 'king');
  if (lesson === 'capture') {
    board[5] = occupantOf(BLACK, 'knight');
    board[9] = occupantOf(WHITE, 'rook');
  }
  // Two kings and nothing else: the first lesson is about the geometry, and a
  // reserve to deploy from would be three rules early.
  const banks = lesson === 'board' ? { [WHITE]: [], [BLACK]: [] }
    : lesson === 'capture' ? { [WHITE]: ['bishop', 'knight'], [BLACK]: ['rook', 'bishop'] }
      : { [WHITE]: ['rook', 'bishop', 'knight'], [BLACK]: ['rook', 'bishop', 'knight'] };
  return createPosition({ board, banks, turn: WHITE, phase: 'play', rules, research: { ...createInitialPosition(rules).research, more: 1 } });
}
