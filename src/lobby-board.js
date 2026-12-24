import { BLACK, WHITE, getResult } from './rules.js';
import { botRequest } from './arena.js';
import { captureNotice } from './history.js';
import { chosenActions, playOn, startGame } from './match.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';
import { refusedDrops, DROP_REFUSAL, actionAt, bankSelection, boardSelection, setupActionAt } from './interaction.js';
import { createCarry } from './carry.js';
import { createBoard, renderBoard, renderReserve } from './board-ui.js';
import { animateAction } from './motion.js';
import { botDifficulty } from './settings.js';
import { tutorialHighlights } from './tutorial.js';

/**
 * The lobby is a board, not a picture of one. A 4×4 game has no setup worth a
 * click, so landing on schness.com means you are already playing: put your
 * king on rank 1 and the game runs.
 *
 * It owns no rules and no search. Legality comes from `rules.js` through the
 * same `interaction.js` helpers every other surface uses, and Black is the
 * same `bot-worker.js` the match page runs — a second implementation of either
 * on the home page is how the two quietly start playing different games.
 *
 * The arena inherits whatever is on this board, which is what makes "take this
 * position further" a true sentence rather than a slogan.
 */
export function initLobbyBoard() {
  const root = document.querySelector('#lobby-play');
  if (!root) return;
  const $ = (selector) => root.querySelector(selector);
  const board = $('#lobby-board');
  const status = $('#lobby-status');
  let worker = createWorker();

  let { position, history, timeline } = startGame(variantRules(DEFAULT_VARIANT));
  let selection = null;
  let thinking = false;
  let request = 0;
  let failed = false;

  createBoard(board, {
    onSquare: chooseSquare,
    onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)),
  });
  const carry = createCarry({
    board,
    state: () => ({ position, selection, canAct: canAct() }),
    lift: (chosen) => { selection = chosen; render(); },
    drop: (square) => {
      if (square === null) selection = null;
      render();
      if (square !== null) chooseSquare(square);
    },
  });
  $('#lobby-restart').addEventListener('click', () => {
    request += 1;
    if (thinking || failed) {
      worker.terminate();
      worker = createWorker();
    }
    thinking = false;
    failed = false;
    ({ position, history, timeline } = startGame(variantRules(DEFAULT_VARIANT)));
    selection = null;
    render();
  });
  // Carrying the board over is the whole point of the wording on that card.
  document.querySelector('#bot-arena')?.addEventListener('click', handOver);
  render();

  function createWorker() {
    const next = new Worker('./src/bot-worker.js', { type: 'module' });
    next.addEventListener('message', ({ data }) => {
      if (data.request !== request) return;
      if (data.error) return fail();
      advance(data.action);
      if (position.turn === BLACK && !getResult(position)) return askBot();
      thinking = false;
      render();
    });
    next.addEventListener('error', fail);
    return next;
  }

  function fail() {
    thinking = false;
    failed = true;
    render();
  }

  function handOver(event) {
    if (position.phase !== 'play') return;
    try {
      sessionStorage.setItem('schness-arena-position',
        JSON.stringify({ variant: DEFAULT_VARIANT, actions: chosenActions(history) }));
    } catch {
      return; // Private storage: the plain link still opens the arena.
    }
    event.preventDefault();
    window.location.assign('./watch.html?position=library');
  }

  function chooseSquare(square) {
    if (!canAct()) return;
    const action = position.phase === 'play'
      ? actionAt(position, selection, square)
      : setupActionAt(position, square);
    if (action) return play(action);
    if (refusedDrops(position, selection).has(square)) {
      render();
      status.textContent = DROP_REFUSAL;
      return;
    }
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
    advance(action);
    if (getResult(position) || position.turn === WHITE) return;
    thinking = true;
    askBot();
  }

  function advance(action) {
    const before = position, carried = carry.holding;
    ({ position, history, timeline } = playOn({ position, history, timeline }, action, 0));
    selection = null;
    render();
    animateAction(board, { action, before, after: position, carried, banks: { [WHITE]: $('#lobby-white-reserve'), [BLACK]: $('#lobby-black-reserve') } });
  }

  function askBot() {
    request += 1;
    render();
    worker.postMessage({ ...botRequest(botDifficulty(), timeline), request });
  }

  function canAct() { return !thinking && !failed && position.turn === WHITE && !getResult(position); }

  function render() {
    const { targets, placements } = tutorialHighlights(position, selection);
    renderBoard(board, position, {
      selected: selection?.type === 'board' ? selection.square : null,
      targets, refused: canAct() ? refusedDrops(position, selection) : new Set(),
      placements: canAct() ? placements : new Set(),
      dragging: carry.dragged?.square,
      disabled: !canAct(),
    });
    renderReserve($('#lobby-white-reserve'), position.banks[WHITE], WHITE, {
      interactive: true,
      selected: selection?.type === 'bank' ? selection.piece : null,
      disabled: !canAct() || position.phase !== 'play',
      dragging: carry.dragged?.piece,
      onSelect: chooseReserve,
      onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
    });
    renderReserve($('#lobby-black-reserve'), position.banks[BLACK], BLACK);
    status.textContent = statusText();
    carry.refresh();
  }

  function statusText() {
    if (failed) return 'The bot hit an error. Start again to retry.';
    const result = getResult(position);
    if (result?.type === 'win') return result.reason === 'repetition'
      ? `${result.winner === WHITE ? 'Black' : 'White'} repeated a position three times and loses.`
      : result.winner === WHITE ? 'You win by checkmate.' : 'Black wins by checkmate.';
    if (result) return 'A draw. Start again, or take it to the arena.';
    if (thinking) return 'Black is thinking…';
    if (position.phase !== 'play') return 'Place your king on rank 1 and the game runs.';
    return captureNotice(history, timeline) || (position.research.more ? 'Your turn: two actions.'
      : history.at(-1).mover === WHITE ? 'One more action this turn.' : 'Your first turn has one action.');
  }
}
