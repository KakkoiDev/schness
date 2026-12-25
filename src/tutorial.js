import { BLACK, WHITE } from './rules.js';
import { actionAt, actionsForSelection, bankSelection, boardSelection, refusedDrops, setupActionAt, setupDestinations } from './interaction.js';
import { botRequest } from './arena.js';
import { createCarry } from './carry.js';
import { createPace } from './pace.js';
import { createBoard, renderBoard, renderReserve } from './board-ui.js';
import { animateAction } from './motion.js';
import { playOn } from './match.js';
import { LESSONS, LESSON_BOT, lessonPosition, lessonState, lessonWords } from './lessons.js';
import { finishedLessons, finishLesson } from './settings.js';
import { pipMarks } from './turn-line.js';
import { renderPips, setText } from './table-ui.js';

export function initTutorial() {
  const dialog = document.querySelector('#rules-dialog');
  if (!dialog) return;
  const $ = (selector) => dialog.querySelector(selector);
  const board = $('#demo-board'), back = $('.rules-back'), next = $('.rules-next'), restart = $('#demo-restart');
  const banks = { [WHITE]: $('#demo-white-reserve'), [BLACK]: $('#demo-black-reserve') };
  const segments = [...dialog.querySelectorAll('.steps i')], pace = createPace();
  let step = 0, game, selection = null, refused = false;
  // `request` numbers the questions: an answer to an exercise that was left or restarted is dropped.
  let worker = null, request = 0, loading = true, failed = false;

  const lesson = () => LESSONS[step];
  const canAct = () => Boolean(game) && !failed && game.position.turn === WHITE && lessonState(lesson(), game) === 'open';
  const carry = createCarry({
    board,
    // Inside the dialog: only its own children show above it.
    host: dialog,
    state: () => ({ position: game?.position, selection, canAct: canAct() }),
    lift: (chosen) => { selection = chosen; refused = false; render(); },
    drop: (square) => {
      if (square === null) selection = null;
      render();
      if (square !== null) chooseSquare(square);
    },
  });
  createBoard(board, { onSquare: chooseSquare, onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)) });
  back.addEventListener('click', () => show(step - 1));
  next.addEventListener('click', () => { if (step === LESSONS.length - 1) dialog.close(); else show(step + 1); });
  restart.addEventListener('click', () => show(step));
  dialog.addEventListener('close', () => { carry.cancel(); request += 1; });
  dialog.addEventListener('rules-open', () => {
    const done = finishedLessons(), first = LESSONS.findIndex(({ id }) => !done.has(id));
    show(Math.max(first, 0));
  });

  /** Only once the rules are open: most visits never need this bot. */
  function createWorker() {
    const next = new Worker('./src/bot-worker.js', { type: 'module', name: 'says-ready' });
    next.addEventListener('message', pace.hold(({ data }) => {
      if (data.request !== request) return;
      if (data.error) return fail();
      play(data.action);
    }, () => { loading = false; if (game) renderBot(); }));
    next.addEventListener('error', fail);
    return next;
  }

  function fail() {
    failed = true;
    worker?.terminate();
    worker = null;
    if (game) render();
  }

  function show(index) {
    carry.cancel();
    request += 1;
    step = index;
    failed = false;
    if (!worker) { loading = true; worker = createWorker(); }
    const position = lessonPosition(lesson());
    game = { position, history: [], timeline: [position] };
    selection = null;
    refused = false;
    render();
    $('#demo-title').focus({ preventScroll: true });
  }

  function chooseSquare(square) {
    if (!canAct()) return;
    const { position } = game;
    const action = position.phase === 'play' ? actionAt(position, selection, square) : setupActionAt(position, square);
    if (action) return play(action);
    refused = refusedDrops(position, selection).has(square);
    if (!refused) selection = position.board[square]?.owner === WHITE ? boardSelection(square) : null;
    render();
  }

  function chooseReserve(piece) {
    if (!canAct()) return;
    refused = false;
    selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
    render();
  }

  function play(action) {
    const { position: before } = game, carried = carry.holding;
    game = playOn(game, action);
    selection = null;
    refused = false;
    const state = lessonState(lesson(), game);
    if (state === 'done') finishLesson(lesson().id);
    render();
    animateAction(board, { action, before, after: game.position, carried, banks });
    if (state === 'open' && game.position.turn === BLACK) {
      request += 1;
      pace.asked();
      worker?.postMessage({ ...botRequest(LESSON_BOT, game.timeline), request });
    }
  }

  function render() {
    const { position, history } = game, state = lessonState(lesson(), game), live = canAct(), done = state === 'done';
    const { targets, placements } = tutorialHighlights(position, selection);
    renderBoard(board, position, {
      selected: selection?.type === 'board' ? selection.square : null,
      targets: live ? targets : new Set(), placements: live ? placements : new Set(), refused: live ? refusedDrops(position, selection) : new Set(),
      last: history.at(-1)?.action, dragging: carry.dragged?.square, disabled: !live,
    });
    renderReserve(banks[WHITE], position.banks[WHITE], WHITE, {
      interactive: true, selected: selection?.type === 'bank' ? selection.piece : null, dragging: carry.dragged?.piece,
      disabled: !live || position.phase !== 'play', onSelect: chooseReserve, onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
    });
    renderReserve(banks[BLACK], position.banks[BLACK], BLACK);
    const marks = pipMarks(game);
    renderPips($('#demo-pips'), marks[WHITE]);
    renderPips($('#demo-bot-pips'), marks[BLACK]);
    renderBot();
    setText($('#demo-title'), lesson().title);
    say(failed ? ['The bot stopped.', 'Try it again.'] : lessonWords(lesson(), game, { selection, refused }));
    dialog.querySelector('.steps').setAttribute('aria-label', `Step ${step + 1} of ${LESSONS.length}`);
    const finished = finishedLessons();
    segments.forEach((segment, index) => {
      segment.toggleAttribute('data-done', finished.has(LESSONS[index].id));
      segment.toggleAttribute('data-now', index === step);
    });
    const again = failed || state === 'lost' || state === 'missed';
    restart.hidden = !again && !history.length;
    restart.dataset.variant = again ? 'primary' : 'secondary';
    back.hidden = step === 0;
    next.dataset.variant = done ? 'primary' : 'ghost';
    setText(next, step === LESSONS.length - 1 ? 'Start playing' : done ? 'Next' : 'Skip');
    carry.refresh();
  }

  /** A sentence each, so each is translated on its own. */
  function say(sentences) {
    const line = $('#demo-instruction'), key = sentences.join(' ');
    if (line.dataset.said === key) return;
    line.dataset.said = key;
    line.replaceChildren(...sentences.flatMap((sentence, index) => {
      const part = document.createElement(sentences.length > 1 && !index ? 'strong' : 'span');
      part.textContent = sentence;
      return index ? [' ', part] : [part];
    }));
  }

  function renderBot() {
    setText($('#demo-bot-state'), failed ? 'Stopped' : loading ? 'Loading…' : 'Level 1');
  }
}

export function tutorialHighlights(position, selection = null) {
  const placements = position.phase === 'play' ? new Set() : setupDestinations(position);
  const targets = position.phase === 'play'
    ? new Set((selection ? actionsForSelection(position, selection) : []).map((action) => action.to))
    : new Set(placements);
  return { targets, placements };
}
