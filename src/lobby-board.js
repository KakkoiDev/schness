import { BANK_PIECES, BLACK, WHITE, getResult } from './rules.js';
import { botRequest } from './arena.js';
import { chosenActions, playOn, startGame } from './match.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';
import { refusedDrops, actionAt, bankSelection, boardSelection, setupActionAt } from './interaction.js';
import { createCarry } from './carry.js';
import { createPace } from './pace.js';
import { createBoard, pieceElement, renderBoard, renderReserve } from './board-ui.js';
import { animateAction } from './motion.js';
import { botDifficulty } from './settings.js';
import { tutorialHighlights } from './tutorial.js';
import { outcomeSummary } from './game-message.js';
import { pipMarks, turnWords } from './turn-line.js';
import { renderPips, setText } from './table-ui.js';
import { factPictures } from './pictures.js';
import { boardResult, createKeeper } from './saved-games.js';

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
  const root = document.querySelector('#lobby-table');
  const $ = (selector) => root.querySelector(selector);
  const board = $('#lobby-board');
  const again = $('#lobby-restart');
  const pace = createPace();
  const keeper = createKeeper();
  let worker = createWorker();

  let { position, history, timeline } = startGame(variantRules(DEFAULT_VARIANT));
  let selection = null;
  let thinking = false;
  let request = 0;
  let failed = false;
  let loading = true;
  // The page came with its reserves drawn. They stay until these images can take over in the same frame.
  let drawable = false;
  const images = [WHITE, BLACK].flatMap((owner) => BANK_PIECES.map((piece) => pieceElement(owner, piece)));
  Promise.allSettled(images.map((image) => image.decode())).then(() => { drawable = true; render(); });
  let refused = false;

  createBoard(board, {
    onSquare: chooseSquare,
    onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)),
  });
  const carry = createCarry({
    board,
    state: () => ({ position, selection, canAct: canAct() }),
    lift: (chosen) => { selection = chosen; refused = false; render(); },
    drop: (square) => {
      if (square === null) selection = null;
      render();
      if (square !== null) chooseSquare(square);
    },
  });
  again.addEventListener('click', () => {
    if (failed) {
      failed = false;
      worker = createWorker();
      if (position.turn === BLACK) { thinking = true; askBot(); } else render();
      return;
    }
    ({ position, history, timeline } = startGame(variantRules(DEFAULT_VARIANT)));
    keeper.begin();
    selection = null;
    render();
  });
  document.querySelector('#facts').append(...factPictures().map(([words, shown]) => {
    const fact = document.createElement('div'), name = document.createElement('strong');
    fact.className = 'fact';
    name.textContent = words;
    fact.append(shown, name);
    return fact;
  }));
  // Carrying the board over is the whole point of the wording on that card.
  document.querySelector('#bot-arena')?.addEventListener('click', handOver);
  render();

  function createWorker() {
    const next = new Worker('./src/bot-worker.js', { type: 'module', name: 'says-ready' });
    next.addEventListener('message', pace.hold(({ data }) => {
      if (data.request !== request) return;
      if (data.error) return fail();
      advance(data.action);
      if (position.turn === BLACK && !getResult(position)) return askBot();
      thinking = false;
      render();
    }, () => { loading = false; renderWords(); }));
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
        JSON.stringify({ variant: DEFAULT_VARIANT, actions: chosenActions(history), id: keeper.id, side: WHITE }));
      keeper.begin();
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
    refused = refusedDrops(position, selection).has(square);
    if (refused) return render();
    const occupant = position.board[square];
    selection = occupant?.owner === WHITE ? boardSelection(square) : null;
    render();
  }

  function chooseReserve(piece) {
    if (!canAct() || position.phase !== 'play') return;
    refused = false;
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
    refused = false;
    keeper.keep({ variant: DEFAULT_VARIANT, seed: 0, actions: chosenActions(history), white: 'You', black: levelName(), result: boardResult(position) });
    render();
    animateAction(board, { action, before, after: position, carried, banks: { [WHITE]: $('#lobby-white-reserve'), [BLACK]: $('#lobby-black-reserve') } });
  }

  function askBot() {
    request += 1;
    render();
    pace.asked();
    worker.postMessage({ ...botRequest(botDifficulty(), timeline), request });
  }

  function levelName() { return botDifficulty().replace(/^./, (letter) => letter.toUpperCase()); }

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
    if (drawable || position.phase === 'play') renderReserves();
    const marks = pipMarks({ position, history, timeline });
    renderPips($('#lobby-white-pips'), marks[WHITE]);
    renderPips($('#lobby-black-pips'), marks[BLACK]);
    renderWords();
    again.hidden = !failed && !getResult(position);
    setText(again, failed ? 'Try again' : 'Play again');
    carry.refresh();
  }

  function renderReserves() {
    renderReserve($('#lobby-white-reserve'), position.banks[WHITE], WHITE, {
      interactive: true,
      selected: selection?.type === 'bank' ? selection.piece : null,
      disabled: !canAct() || position.phase !== 'play',
      dragging: carry.dragged?.piece,
      onSelect: chooseReserve,
      onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
    });
    renderReserve($('#lobby-black-reserve'), position.banks[BLACK], BLACK);
  }

  /** Not the board: the engine may finish loading under a finger. */
  function renderWords() {
    setText($('#lobby-level'), failed ? 'Stopped' : loading ? 'Loading…' : levelName());
    const { tone, title, more } = turnLine();
    $('#lobby-turn').dataset.tone = tone;
    setText($('#lobby-title'), title);
    setText($('#lobby-detail'), more);
  }

  function turnLine() {
    if (failed) return { tone: 'ask', title: 'The bot stopped', more: 'Your game is safe. Nothing was lost.' };
    const ended = outcomeSummary({ position, timeline, history, humanColor: WHITE });
    if (ended) return { tone: 'end', title: ended.title, more: ended.detail };
    return turnWords({ position, history, timeline }, { me: WHITE, selection, refused, bot: true, loading });
  }
}
