import {
  BANK_PIECES, BLACK, KING, WHITE, applyAction, createInitialPosition, getResult, isInCheck,
} from './rules.js';
import { DEFAULT_VARIANT, variantRules, VARIANT_LABELS, resolveVariant, description, variantSettings } from './variants.js';
import { hiddenSetupPlacements } from './tournament.js';
import { replayActions } from './match.js';
import { captureNotice, gameRecord, pairMoves, recordAction } from './history.js';
import { refusedDrops, DROP_REFUSAL, actionAt, actionsForSelection, bankSelection, boardSelection, setupActionAt, setupDestinations } from './interaction.js';
import { buildEditedPosition, botRequest, humanSeatControllers, putEditorPiece } from './arena.js';
import { createCarry } from './carry.js';
import { createPace } from './pace.js';
import { animateAction } from './motion.js';
import { createBoard, pieceElement, renderBoard, renderReserve as renderPieceReserve } from './board-ui.js';
import { botDifficulty, botPause, setBotDifficulty, setBotPause } from './settings.js';
import { initTheme } from './theme.js';
import { initI18n, translateText } from './i18n.js';
import { attachAnalysis } from './analysis-ui.js';
import { resultLabel, sideName } from './watch.js';
import { variantOptions, variantResults } from './variant-picker.js';

initTheme();
initI18n();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));

const $ = (selector) => document.querySelector(selector);
const board = $('#watch-board');
const status = $('#watch-status');
const moves = $('#watch-moves');
const pace = createPace();
let worker = null;
let chosenVariant = DEFAULT_VARIANT;
let variantChoice = DEFAULT_VARIANT;
let variantSeed = 0;
try {
  const settings = variantSettings(location.search);
  chosenVariant = settings.id;
  variantChoice = new URLSearchParams(location.search).get('variant') === 'random' ? 'random' : settings.id;
  variantSeed = settings.seed;
  if (variantChoice === 'random') {
    variantSeed = crypto.getRandomValues(new Uint32Array(1))[0];
    const url = new URL(location.href); url.searchParams.set('variant', chosenVariant); url.searchParams.set('seed', String(variantSeed));
    window.history.replaceState(null, '', url);
  }
} catch {
  // An invalid link never chooses an unrecognized ruleset.
  document.querySelector('#variant-description').textContent = 'Unsupported variant link; using Double time.';
}
let timeline = [createInitialPosition(variantRules(chosenVariant))];
let history = [];
let reviewIndex = 0;
let selection = null;
let request = 0;
let thinking = false;
let aisPaused = false;
let searchError = '';
let editorBoard = [];
let editorPiece = { owner: WHITE, piece: KING };
const trainingAnalysis = attachAnalysis({
  toggles: { mate: $('#watch-training-mate'), advantage: $('#watch-training-advantage') },
  bar: $('#watch-analysis-bar'), fill: $('#watch-analysis-fill'),
  scoreLabel: $('#watch-analysis-score'), warning: $('#watch-training-warning'),
  getPosition: current, enabled: () => current().phase === 'play',
  showRisks: () => reviewIndex === history.length && controller(current().turn) === 'human',
});
let analyzedPosition = null;

const imported = loadImportedPosition();
if (imported) { timeline = [imported.position]; chosenVariant = variantChoice = imported.variant; }

const carry = createCarry({
  board,
  state: () => ({ position: current(), selection, canAct: humanToAct() }),
  lift: (chosen) => { selection = chosen; render(); },
  drop: (square) => {
    if (square === null) selection = null;
    render();
    if (square !== null) chooseSquare(square);
  },
});
buildBoard(board, false);
buildBoard($('#position-board'), true);
buildEditorTools();
bindControls();
render();

function loadImportedPosition() {
  if (new URLSearchParams(location.search).get('position') !== 'library') return null;
  try {
    const saved = JSON.parse(sessionStorage.getItem('schness-arena-position'));
    sessionStorage.removeItem('schness-arena-position');
    return { variant: saved.variant, position: replayActions(saved.actions, variantRules(saved.variant), 0).position };
  } catch {
    return null;
  }
}

function bindControls() {
  const variantSelect = $('#game-variant');
  variantSelect.replaceChildren(new Option('Random variant', 'random'), ...variantOptions());
  variantSelect.value = variantChoice;
  $('#black-level').value = botDifficulty();
  $('#bot-pause').checked = botPause();
  $('#bot-pause').addEventListener('change', () => setBotPause($('#bot-pause').checked));
  variantSelect.addEventListener('change', () => { variantChoice = variantSelect.value; restart(); });
  $('#human-side').addEventListener('change', () => {
    const seats = humanSeatControllers($('#human-side').value, controller(WHITE), controller(BLACK));
    $('#white-level').value = seats.white;
    $('#black-level').value = seats.black;
    /*
     * Taking a seat mid-game restarts, because the moves so far were somebody
     * else's. Before the first move there is nothing to throw away — and a
     * position imported from the library is exactly that case, so choosing a
     * side used to delete the position you came here to play.
     */
    if (history.length) return restart();
    cancelSearch();
    selection = null;
    goLive(false);
    render();
    scheduleBot();
  });
  $('#watch-first').addEventListener('click', () => reviewTo(0));
  $('#watch-previous').addEventListener('click', () => review(-1));
  $('#watch-next').addEventListener('click', () => review(1));
  $('#watch-last').addEventListener('click', () => reviewTo(history.length));
  $('#watch-live').addEventListener('click', goLive);
  $('#watch-branch').addEventListener('click', branchHere);
  $('#watch-copy').addEventListener('click', copyMoves);
  $('#watch-download').addEventListener('click', downloadMoves);
  $('#watch-auto').addEventListener('click', () => {
    aisPaused = !aisPaused;
    cancelSearch();
    render();
    scheduleBot();
  });
  $('#watch-restart').addEventListener('click', restart);
  $('#watch-edit').addEventListener('click', openEditor);
  $('#position-close').addEventListener('click', () => $('#position-dialog').close());
  $('#position-clear').addEventListener('click', () => { editorBoard = Array(16).fill(null); renderEditor(); });
  $('#position-apply').addEventListener('click', applyEditor);
  for (const select of [$('#white-level'), $('#black-level')]) {
    select.addEventListener('change', () => {
      setBotDifficulty(select.value);
      cancelSearch();
      selection = null;
      goLive(false);
      render();
      scheduleBot();
    });
  }
}

function controller(side) {
  return $(side === WHITE ? '#white-level' : '#black-level').value;
}

function current() {
  return timeline[reviewIndex];
}

function live() {
  return timeline.at(-1);
}

/** A search cannot be interrupted, so an abandoned one ends with its worker. */
function cancelSearch() {
  request += 1;
  if (thinking) dropWorker();
  searchError = '';
  thinking = false;
}

function dropWorker() {
  worker?.terminate();
  worker = null;
}

function botWorker() {
  if (worker) return worker;
  worker = new Worker('./src/bot-worker.js', { type: 'module' });
  worker.addEventListener('message', pace.hold(receiveBotMove));
  worker.addEventListener('error', (event) => {
    dropWorker();
    receiveBotMove({ data: { error: event.message || 'the bot could not start', request } });
  });
  return worker;
}

function receiveBotMove({ data }) {
  if (data.request !== request) return;
  thinking = false;
  if (data.error) {
    searchError = `AI error: ${data.error}`;
    aisPaused = true;
    return render();
  }
  if (!data.action || aisPaused || reviewIndex !== history.length || controller(live().turn) === 'human') return render();
  playAction(data.action);
}

function scheduleBot() {
  const position = live();
  const search = botRequest(controller(position.turn), timeline);
  if (aisPaused || thinking || reviewIndex !== history.length || getResult(position) || !search) return render();
  thinking = true;
  request += 1;
  render();
  pace.asked();
  botWorker().postMessage({ ...search, request });
}

function playAction(action) {
  const before = live(), carried = carry.holding;
  const after = applyAction(before, action);
  history = recordAction(history, before, action, after);
  Object.assign(history[history.length - 1], { mover: before.turn, phase: before.phase });
  timeline.push(after);
  if (after.phase === 'setup' && after.rules.hiddenSetup) {
    const kings = { white: after.board.findIndex(p => p?.owner === WHITE && p.piece === KING), black: after.board.findIndex(p => p?.owner === BLACK && p.piece === KING) };
    const armies = hiddenSetupPlacements(kings, variantSeed);
    for (let slot = 0; slot < 3; slot++) for (const player of [WHITE, BLACK]) {
      const previous = timeline.at(-1), drop = armies[player][slot];
      const next = applyAction(previous, drop);
      history = recordAction(history, previous, drop, next);
      Object.assign(history[history.length - 1], { mover: player, phase: 'setup', simultaneousReveal: true });
      timeline.push(next);
    }
  }
  reviewIndex = history.length;
  selection = null;
  render();
  animateAction(board, { action, before, after, carried, banks: { [WHITE]: $('#white-reserve'), [BLACK]: $('#black-reserve') } });
  if (!getResult(after) && controller(after.turn) !== 'human') scheduleBot();
}

function humanToAct() {
  return reviewIndex === history.length && !getResult(current()) && controller(current().turn) === 'human';
}

function chooseSquare(square) {
  const position = current();
  if (!humanToAct()) return;
  if (position.phase.startsWith('place-')) {
    const action = setupActionAt(position, square);
    if (action) playAction(action);
    return;
  }
  const action = actionAt(position, selection, square);
  if (action) return playAction(action);
  if (refusedDrops(position, selection).has(square)) { status.textContent = DROP_REFUSAL; return; }
  const occupant = position.board[square];
  selection = occupant?.owner === position.turn ? boardSelection(square) : null;
  render();
}

function chooseReserve(piece) {
  const position = current();
  if (!humanToAct() || position.phase.startsWith('place-')) return;
  selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
  render();
}

function review(direction) {
  reviewTo(reviewIndex + direction);
}

function reviewTo(index) {
  aisPaused = true;
  cancelSearch();
  reviewIndex = Math.max(0, Math.min(history.length, index));
  selection = null;
  render();
}

function goLive(resume = true) {
  reviewIndex = history.length;
  selection = null;
  if (resume) aisPaused = false;
  render();
  scheduleBot();
}

function branchHere() {
  if (reviewIndex === history.length) return;
  history = history.slice(0, reviewIndex);
  timeline = timeline.slice(0, reviewIndex + 1);
  aisPaused = false;
  selection = null;
  render();
  scheduleBot();
}

function restart() {
  cancelSearch();
  chosenVariant = resolveVariant(variantChoice);
  variantSeed = crypto.getRandomValues(new Uint32Array(1))[0];
  const url = new URL(location.href);
  url.searchParams.delete('position');
  url.searchParams.set('variant', chosenVariant);
  url.searchParams.set('seed', String(variantSeed));
  window.history.replaceState(null, '', url);
  timeline = [createInitialPosition(variantRules(chosenVariant))];
  history = [];
  reviewIndex = 0;
  selection = null;
  aisPaused = false;
  render();
  scheduleBot();
}

function buildBoard(element, editor) {
  createBoard(element, {
    onSquare: (square) => editor ? editSquare(square) : chooseSquare(square),
    onPointerDown: editor ? undefined : (event, square) => carry.pickUp(event, boardSelection(square)),
  });
}

function render() {
  const position = current();
  $('#variant-description').textContent = `${translateText(VARIANT_LABELS[chosenVariant])} · ${translateText(description(position.rules))}${chosenVariant === 'canonical' ? '' : ` ${translateText('Experimental rules.')}`}`;
  $('#variant-results').replaceChildren(variantResults(chosenVariant));
  if (position !== analyzedPosition) {
    analyzedPosition = position;
    trainingAnalysis.refresh();
  }
  const humanTurn = reviewIndex === history.length && controller(position.turn) === 'human';
  const legal = selection ? actionsForSelection(position, selection) : [];
  const placements = position.phase.startsWith('place-') ? setupDestinations(position) : new Set();
  const targets = position.phase.startsWith('place-') ? new Set(placements) : new Set(legal.map(action => action.to));
  const last = history[reviewIndex - 1]?.action;
  renderBoard(board, position, {
    last, selected: selection?.type === 'board' ? selection.square : null, targets,
    refused: humanTurn ? refusedDrops(position, selection) : new Set(),
    placements: humanTurn ? placements : new Set(),
    dragging: carry.dragged?.square, disabled: !humanTurn,
  });
  renderReserve('#white-reserve', position.banks[WHITE], WHITE);
  renderReserve('#black-reserve', position.banks[BLACK], BLACK);
  renderMoves();
  const result = getResult(position);
  const yours = controller(position.turn) === 'human';
  let eyebrow = yours ? 'Your move' : `${sideName(position.turn)} to move`;
  if (reviewIndex < history.length) {
    eyebrow = 'Reviewing';
    status.textContent = `Reviewing ply ${reviewIndex} of ${history.length}`;
  } else if (result) {
    eyebrow = 'Game over';
    status.textContent = resultLabel(result);
  } else if (searchError) {
    status.textContent = searchError;
  } else if (thinking) {
    eyebrow = 'Thinking';
    status.textContent = `${sideName(position.turn)} ${controller(position.turn)} is thinking…`;
  } else if (aisPaused && !yours) {
    eyebrow = 'Paused';
    status.textContent = `Paused before ${sideName(position.turn)} moves`;
  } else if (position.phase === 'setup') {
    eyebrow = 'Army setup';
    status.textContent = `${sideName(position.turn)}: choose a reserve piece and place it without check`;
  } else if (position.phase !== 'play') {
    eyebrow = yours ? 'Your move' : 'Placing kings';
    status.textContent = `${sideName(position.turn)}: place your king on the home row`;
  } else if (yours && isInCheck(position, position.turn)) {
    eyebrow = 'Check';
    status.textContent = 'CHECK — defend your king';
  } else {
    status.textContent = captureNotice(history, timeline)
      || `${sideName(position.turn)} to move · ${yours ? 'Your seat' : controller(position.turn)}`;
  }
  if (position.rules.experiment === 'double-time' && position.phase === 'play' && !result && ['Your move', 'White to move', 'Black to move'].includes(eyebrow)) {
    eyebrow = position.research.more ? 'First of two actions' : 'Last action this turn';
  }
  $('#watch-eyebrow').textContent = eyebrow;
  document.querySelector('.arena-turn').classList.toggle('is-check', eyebrow === 'Check');
  renderControls();
  carry.refresh();
}

function renderReserve(selector, pieces, owner) {
  const element = $(selector);
  const interactive = reviewIndex === history.length && current().turn === owner && controller(owner) === 'human';
  renderPieceReserve(element, pieces, owner, {
    interactive,
    selected: selection?.type === 'bank' && current().turn === owner ? selection.piece : null,
    dragging: carry.dragged?.piece,
    disabled: !interactive,
    onSelect: chooseReserve,
    onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
  });
}

/**
 * Numbered, paired, tabular. It was a flat run of ghost buttons, one per ply,
 * which is a list of moves rather than a transcript you can follow.
 */
function renderMoves() {
  const rows = pairMoves(history);
  moves.replaceChildren(...rows.map((row) => {
    const line = document.createElement('div');
    line.className = 'arena-move-row';
    line.setAttribute('role', 'row');
    const number = document.createElement('span');
    number.setAttribute('role', 'cell');
    number.textContent = String(row.number);
    line.append(number, turnCell(row.white), turnCell(row.black));
    return line;
  }));
  const currentMove = moves.querySelector('.is-current');
  if (currentMove) {
    const top = currentMove.offsetTop;
    const bottom = top + currentMove.offsetHeight;
    if (top < moves.scrollTop) moves.scrollTop = top;
    else if (bottom > moves.scrollTop + moves.clientHeight) moves.scrollTop = bottom - moves.clientHeight;
  }
}

function turnCell(entries) {
  const cell = document.createElement('span');
  cell.setAttribute('role', 'cell');
  cell.append(...entries.map(moveButton));
  return cell;
}

function moveButton(entry) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = entry.ply === reviewIndex ? 'arena-move is-current' : 'arena-move';
  button.textContent = entry.notation;
  button.addEventListener('click', () => reviewTo(entry.ply));
  return button;
}

function movesFile() {
  return gameRecord({ variant: VARIANT_LABELS[chosenVariant], result: resultLabel(getResult(live())) || 'In progress', history });
}

async function copyMoves() {
  const button = $('#watch-copy');
  const copied = await navigator.clipboard.writeText(movesFile()).then(() => true, () => false);
  button.textContent = copied ? 'Copied' : 'Copy failed';
  setTimeout(() => { button.textContent = 'Copy moves'; }, 2000);
}

function downloadMoves() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([movesFile()], { type: 'text/plain' }));
  link.download = `schness-${chosenVariant}-${new Date().toISOString().slice(0, 10)}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

function renderControls() {
  for (const id of ['#watch-copy', '#watch-download']) $(id).disabled = !history.length;
  const seat = controller(WHITE) === 'human' ? WHITE : controller(BLACK) === 'human' ? BLACK : 'watch';
  $('#human-side').value = seat;
  // A strength control exists for each side that actually has a bot on it.
  $('#white-strength').hidden = controller(WHITE) === 'human';
  $('#black-strength').hidden = controller(BLACK) === 'human';
  const atStart = reviewIndex === 0;
  const atLive = reviewIndex === history.length;
  $('#watch-first').disabled = atStart;
  $('#watch-previous').disabled = atStart;
  $('#watch-next').disabled = atLive;
  $('#watch-last').disabled = atLive;
  $('#watch-live').disabled = atLive;
  $('#watch-branch').disabled = atLive || (current().rules?.hiddenSetup && current().phase === 'setup');
  $('#watch-auto').textContent = aisPaused ? 'Resume the bots' : 'Pause the bots';
  $('#watch-auto').setAttribute('aria-pressed', String(aisPaused));
}

function buildEditorTools() {
  const tools = $('#position-tools');
  for (const owner of [WHITE, BLACK]) {
    for (const piece of [KING, ...BANK_PIECES]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.owner = owner;
      button.dataset.piece = piece;
      button.append(pieceElement(owner, piece));
      button.setAttribute('aria-label', `${owner} ${piece}`);
      button.addEventListener('click', () => { editorPiece = { owner, piece }; renderEditor(); });
      tools.append(button);
    }
  }
  tools.querySelector('[data-piece="erase"]').addEventListener('click', () => { editorPiece = null; renderEditor(); });
}

function openEditor() {
  aisPaused = true;
  cancelSearch();
  editorBoard = current().board.map((occupant) => occupant ? { ...occupant } : null);
  $('#position-turn').value = current().turn;
  $('#position-error').textContent = '';
  render();
  renderEditor();
  $('#position-dialog').showModal();
}

function editSquare(square) {
  editorBoard = putEditorPiece(editorBoard, square, editorPiece, variantRules(editorVariant()));
  $('#position-error').textContent = '';
  renderEditor();
}

function renderEditor() {
  renderBoard($('#position-board'), { board: editorBoard });
  for (const button of $('#position-tools').querySelectorAll('button')) {
    const selected = editorPiece === null ? button.dataset.piece === 'erase'
      : button.dataset.owner === editorPiece.owner && button.dataset.piece === editorPiece.piece;
    button.classList.toggle('selected', selected);
  }
}

/** Other rulesets depend on what happened earlier, which a drawn board cannot say. */
function editorVariant() {
  return chosenVariant === 'double-time' ? chosenVariant : 'canonical';
}

function applyEditor() {
  try {
    const position = buildEditedPosition(editorBoard, $('#position-turn').value, variantRules(editorVariant()));
    chosenVariant = variantChoice = editorVariant();
    $('#game-variant').value = chosenVariant;
    const url = new URL(location.href); url.searchParams.set('variant', chosenVariant); url.searchParams.delete('seed');
    window.history.replaceState(null, '', url);
    timeline = [position];
    history = [];
    reviewIndex = 0;
    selection = null;
    aisPaused = false;
    $('#position-dialog').close();
    render();
    scheduleBot();
  } catch (error) {
    $('#position-error').textContent = error.message;
  }
}
