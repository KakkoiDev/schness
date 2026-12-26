import {
  BANK_PIECES, BLACK, KING, WHITE, applyAction, createInitialPosition, getResult,
} from './rules.js';
import { DEFAULT_VARIANT, variantRules, variantName, resolveVariant, description, variantSettings } from './variants.js';
import { hiddenSetupPlacements } from './tournament.js';
import { chosenActions } from './match.js';
import { boardResult, createKeeper, gamesFile, replaySaved } from './saved-games.js';
import { gameRecord, moveCount, recordAction } from './history.js';
import { refusedDrops, actionAt, actionsForSelection, bankSelection, boardSelection, setupActionAt, setupDestinations, settingKings } from './interaction.js';
import { boardInventory, buildEditedPosition, botRequest, humanSeatControllers, putEditorPiece } from './arena.js';
import { createCarry } from './carry.js';
import { createPace } from './pace.js';
import { animateAction } from './motion.js';
import { createBoard, pieceElement, renderBoard, renderReserve as renderPieceReserve, setBoardOrientation } from './board-ui.js';
import { botDifficulty, botPause, setBotDifficulty, setBotPause } from './settings.js';
import { initTheme } from './theme.js';
import { initI18n, translateText } from './i18n.js';
import { attachAnalysis } from './analysis-ui.js';
import { outcomeSummary } from './game-message.js';
import { moveCell, moveRows, renderPips, renderTurnLine, scrollToCurrent, setText } from './table-ui.js';
import { BOT_LOADING, pipMarks, turnWords } from './turn-line.js';
import { resultLabel, sideName } from './watch.js';
import { variantOptions, variantResults } from './variant-picker.js';
import { openLab } from './variant-catalog.js';

initTheme();
initI18n();

const $ = (selector) => document.querySelector(selector);
const board = $('#watch-board');
const turnParts = { card: $('#watch-turn'), title: $('#watch-status'), detail: $('#watch-detail'), actions: $('#watch-actions'), board };
const moves = $('#watch-moves');
const pace = createPace();
let worker = null;
let botLoading = true;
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
}
let timeline = [createInitialPosition(variantRules(chosenVariant))];
let history = [];
/** What came before the moves shown here: the actions of a game taken over, or a board drawn by hand. */
let origin = { actions: [] };
const keeper = createKeeper();
let reviewIndex = 0;
let selection = null;
let request = 0;
let thinking = false;
let aisPaused = false;
let botFailed = false;
let refused = false;
/** While the board is edited: its pieces, the side to move and the piece in hand. */
let editing = null;
const trainingAnalysis = attachAnalysis({
  toggles: { mate: $('#watch-training-mate'), advantage: $('#watch-training-advantage') },
  bar: $('#watch-analysis-bar'), fill: $('#watch-analysis-fill'),
  scoreLabel: $('#watch-analysis-score'), warning: $('#watch-training-warning'),
  getPosition: current, enabled: () => !editing && current().phase === 'play',
  showRisks: () => reviewIndex === history.length && controller(current().turn) === 'human',
});
let analyzedPosition = null;

const imported = loadImportedPosition();
if (imported) {
  timeline = [imported.position];
  chosenVariant = variantChoice = imported.saved.variant;
  variantSeed = imported.saved.seed ?? 0;
  origin = { actions: imported.saved.actions, setup: imported.saved.setup };
  keeper.begin(imported.saved.id);
}
if (variantChoice !== DEFAULT_VARIANT) openLab();

const carry = createCarry({
  board,
  state: () => ({ position: current(), selection, canAct: humanToAct() }),
  lift: (chosen) => { selection = chosen; refused = false; render(); },
  drop: (square) => {
    if (square === null) selection = null;
    render();
    if (square !== null) chooseSquare(square);
  },
});
createBoard(board, {
  onSquare: (square) => editing ? editSquare(square) : chooseSquare(square),
  onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)),
});
bindControls();
// A position without a player waits for one: a bot on move would play on before you could pick a side.
if (imported) takeSeat(imported.saved.side ?? imported.position.turn);
render();
// The bot can be on move already: in a game that goes on here, or where Black places a king first.
scheduleBot();
// The engine loads while the first king is placed, not after.
botWorker();

function loadImportedPosition() {
  if (new URLSearchParams(location.search).get('position') !== 'library') return null;
  try {
    // It stays until another replaces it, so a refresh keeps the position.
    const saved = JSON.parse(sessionStorage.getItem('schness-arena-position'));
    return { saved, position: replaySaved(saved).position };
  } catch {
    return null;
  }
}

function bindControls() {
  const variantSelect = $('#game-variant');
  variantSelect.replaceChildren(new Option('Random variant', 'random'), ...variantOptions(variantChoice));
  variantSelect.value = variantChoice;
  $('#black-level').value = botDifficulty();
  $('#bot-pause').checked = botPause();
  $('#bot-pause').addEventListener('change', () => setBotPause($('#bot-pause').checked));
  variantSelect.addEventListener('change', () => { variantChoice = variantSelect.value; restart(); });
  $('#human-side').addEventListener('change', () => {
    takeSeat($('#human-side').value);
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
  const steps = { first: () => 0, previous: () => reviewIndex - 1, next: () => reviewIndex + 1, last: () => history.length };
  for (const button of document.querySelectorAll('[data-step]')) button.addEventListener('click', () => reviewTo(steps[button.dataset.step]()));
  $('#watch-copy').addEventListener('click', copyMoves);
  $('#watch-download').addEventListener('click', downloadMoves);
  $('#watch-restart').addEventListener('click', restart);
  const edits = {
    open: openEditor,
    erase: () => { editing.piece = null; },
    clear: () => { editing.board = Array(16).fill(null); },
    turn: ({ target }) => { editing.turn = target.value; },
  };
  for (const control of document.querySelectorAll('[data-edit]')) {
    control.addEventListener(control.matches('select') ? 'change' : 'click', (event) => { edits[control.dataset.edit](event); render(); });
  }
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

function takeSeat(side) {
  const seats = humanSeatControllers(side, controller(WHITE), controller(BLACK));
  $('#white-level').value = seats.white;
  $('#black-level').value = seats.black;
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
  botFailed = false;
  thinking = false;
}

function dropWorker() {
  worker?.terminate();
  worker = null;
}

function botWorker() {
  if (worker) return worker;
  worker = new Worker('./src/bot-worker.js', { type: 'module', name: 'says-ready' });
  worker.addEventListener('message', pace.hold(receiveBotMove, botReady));
  worker.addEventListener('error', (event) => {
    dropWorker();
    receiveBotMove({ data: { error: event.message || 'the bot could not start', request } });
  });
  return worker;
}

/** Only the words change: the engine may finish loading under a finger. */
function botReady() {
  if (!botLoading) return;
  botLoading = false;
  renderStrips();
  if (!editing) renderTurnLine(turnParts, turnLine());
}

function receiveBotMove({ data }) {
  if (data.request !== request) return;
  thinking = false;
  if (data.error) {
    botFailed = true;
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
      Object.assign(history[history.length - 1], { mover: player, phase: 'setup', simultaneousReveal: true, dealt: true });
      timeline.push(next);
    }
  }
  reviewIndex = history.length;
  selection = null;
  refused = false;
  keepGame();
  render();
  animateAction(board, { action, before, after, carried, banks: { [WHITE]: $('#white-reserve'), [BLACK]: $('#black-reserve') } });
  if (!getResult(after) && controller(after.turn) !== 'human') scheduleBot();
}

function humanToAct() {
  return !editing && reviewIndex === history.length && !getResult(current()) && controller(current().turn) === 'human';
}

function chooseSquare(square) {
  const position = current();
  if (!humanToAct()) return;
  if (settingKings(position)) {
    const action = setupActionAt(position, square);
    if (action) playOwn(action);
    return;
  }
  const action = actionAt(position, selection, square);
  if (action) return playOwn(action);
  refused = refusedDrops(position, selection).has(square);
  if (!refused) selection = position.board[square]?.owner === position.turn ? boardSelection(square) : null;
  render();
}

/** Acting is going on with the game, even after a look back paused the bots. */
function playOwn(action) {
  aisPaused = false;
  playAction(action);
}

function chooseReserve(piece) {
  const position = current();
  if (!humanToAct() || settingKings(position)) return;
  refused = false;
  selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
  render();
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

function pauseBots() {
  aisPaused = true;
  cancelSearch();
  render();
}

function resume() {
  cancelSearch();
  goLive();
}

function branchHere() {
  if (reviewIndex === history.length) return;
  history = history.slice(0, reviewIndex);
  timeline = timeline.slice(0, reviewIndex + 1);
  keeper.begin();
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
  origin = { actions: [] };
  keeper.begin();
  reviewIndex = 0;
  selection = null;
  aisPaused = false;
  render();
  scheduleBot();
}

function render() {
  const position = editing ?? current();
  const asEdited = Boolean(editing);
  for (const part of document.querySelectorAll('[data-when]')) part.hidden = (part.dataset.when === 'edit') !== asEdited;
  seatBoard(controller(BLACK) === 'human' ? BLACK : WHITE);
  if (position !== analyzedPosition) {
    analyzedPosition = position;
    trainingAnalysis.refresh();
  }
  if (editing) renderEditor();
  else renderGame(position);
  renderTurnLine(turnParts, editing ? editorLine() : turnLine());
  renderStrips();
  carry.refresh();
}

function renderGame(position) {
  setText($('#variant-description'), `${translateText(variantName(chosenVariant))} · ${translateText(description(position.rules))}${['canonical', DEFAULT_VARIANT].includes(chosenVariant) ? '' : ` ${translateText('Experimental rules.')}`}`);
  $('#variant-results').replaceChildren(variantResults(chosenVariant));
  const humanTurn = reviewIndex === history.length && controller(position.turn) === 'human';
  const placing = settingKings(position);
  const placements = placing ? setupDestinations(position) : new Set();
  renderBoard(board, position, {
    last: history[reviewIndex - 1]?.action, selected: selection?.type === 'board' ? selection.square : null,
    targets: placing ? new Set(placements) : new Set(selection ? actionsForSelection(position, selection).map((action) => action.to) : []),
    refused: humanTurn ? refusedDrops(position, selection) : new Set(),
    placements: humanTurn ? placements : new Set(),
    dragging: carry.dragged?.square, disabled: !humanTurn,
  });
  renderReserve('#white-reserve', position.banks[WHITE], WHITE);
  renderReserve('#black-reserve', position.banks[BLACK], BLACK);
  renderMoves();
  renderControls();
}

/** The side you play sits at the bottom, and its board with it. */
function seatBoard(side) {
  if (board.dataset.orientation === side) return;
  setBoardOrientation(board, side);
  const yours = $(`#${side}-strip`), theirs = $(side === WHITE ? '#black-strip' : '#white-strip');
  board.parentElement.before(theirs);
  board.parentElement.after(yours);
  yours.className = 'strip you';
  theirs.className = 'strip opp';
}

function capitalised(text) {
  return text[0].toUpperCase() + text.slice(1);
}

function turnLine() {
  const position = current(), side = sideName(position.turn), bot = controller(position.turn);
  if (reviewIndex < history.length) {
    const hidden = position.rules.hiddenSetup && position.phase === 'setup';
    return {
      tone: 'calm', title: `Turn ${moveCount(history.slice(0, Math.max(1, reviewIndex)))} of ${moveCount(history)}`, more: 'Looking back.',
      actions: [...(hidden ? [] : [{ label: 'Branch', run: branchHere }]), { label: 'Live', primary: true, run: resume }],
    };
  }
  const result = getResult(position), seat = [WHITE, BLACK].find((each) => controller(each) === 'human');
  if (result) {
    const ended = seat ? outcomeSummary({ position, timeline, history, humanColor: seat }) : { title: resultLabel(result), detail: '' };
    return { tone: 'end', title: ended.title, more: ended.detail, actions: [{ label: 'New game', primary: true, run: restart }] };
  }
  if (botFailed) {
    return {
      tone: 'ask', title: 'The bot stopped', more: 'Your game is safe. Nothing was lost.',
      actions: [{ label: 'Try again', primary: true, run: resume }],
    };
  }
  if (bot === 'human') return turnWords({ position, history, timeline }, { me: position.turn, selection, refused: refused && Boolean(selection) });
  if (aisPaused) return { tone: 'calm', title: 'Paused', more: `${side} is next.`, actions: [{ label: 'Resume', primary: true, run: resume }] };
  if (botLoading) return { tone: 'calm', ...BOT_LOADING, actions: [{ label: 'Pause', run: pauseBots }] };
  return { tone: 'calm', title: `${side} is thinking`, more: capitalised(bot), actions: [{ label: 'Pause', run: pauseBots }] };
}

function renderStrips() {
  const atEnd = !editing && reviewIndex === history.length;
  const marks = atEnd ? pipMarks({ position: current(), history, timeline }) : {};
  for (const side of [WHITE, BLACK]) {
    const bot = controller(side), yours = !editing && bot === 'human';
    setText($(`#${side}-name`), yours ? 'You' : sideName(side));
    setText($(`#${side}-sub`), editing ? (editing.turn === side ? 'To move' : 'Waits') : yours ? sideName(side) : botLoading ? 'Loading…' : capitalised(bot));
    renderPips($(`#${side}-pips`), marks[side]);
  }
}

function renderReserve(selector, pieces, owner) {
  const element = $(selector);
  element.classList.remove('palette');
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

function renderMoves() {
  moves.replaceChildren(...moveRows(history, (entries) => moveCell(entries, reviewIndex, reviewTo)));
  scrollToCurrent(moves);
}

function playedGame() {
  const name = (side) => controller(side) === 'human' ? 'You' : controller(side).replace(/^./, (letter) => letter.toUpperCase());
  return {
    variant: chosenVariant, seed: variantSeed, setup: origin.setup, actions: [...origin.actions, ...chosenActions(history)],
    white: name(WHITE), black: name(BLACK), result: boardResult(live()),
  };
}

/** Only games a person plays are kept, not two bots. */
function keepGame() {
  const side = [WHITE, BLACK].find((each) => controller(each) === 'human');
  if (!side) return;
  keeper.keep(playedGame());
  if (!keeper.id || !new URLSearchParams(location.search).has('position')) return;
  // A refresh comes back to this board. The position first brought here would overwrite the longer saved game.
  try { sessionStorage.setItem('schness-arena-position', JSON.stringify({ ...playedGame(), id: keeper.id, side })); } catch { /* Storage is off. */ }
}

function movesFile() {
  return gameRecord({ variant: variantName(chosenVariant), result: resultLabel(getResult(live())) || 'In progress', history });
}

async function copyMoves() {
  const button = $('#watch-copy');
  const copied = await navigator.clipboard.writeText(movesFile()).then(() => true, () => false);
  button.textContent = copied ? 'Copied' : 'Copy failed';
  setTimeout(() => { button.textContent = 'Copy moves'; }, 2000);
}

function downloadMoves() {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([gamesFile([{ v: 1, id: keeper.id ?? crypto.randomUUID(), at: new Date().toISOString(), ...playedGame() }])], { type: 'text/plain' }));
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
  for (const button of document.querySelectorAll('[data-step]')) {
    button.disabled = reviewIndex === (['first', 'previous'].includes(button.dataset.step) ? 0 : history.length);
  }
}

function openEditor() {
  aisPaused = true;
  cancelSearch();
  selection = null;
  editing = { board: current().board.map((occupant) => occupant && { ...occupant }), turn: current().turn, piece: { owner: WHITE, piece: 'rook' } };
}

function editSquare(square) {
  const held = editing.piece, there = editing.board[square];
  const off = there?.owner === held?.owner && there?.piece === held?.piece;
  editing.board = putEditorPiece(editing.board, square, off ? null : held, variantRules(editorVariant()));
  render();
}

function editedPosition() {
  return buildEditedPosition(editing.board, editing.turn, variantRules(editorVariant()));
}

function editorLine() {
  let wrong = '';
  try { editedPosition(); } catch (error) { wrong = error.message; }
  return {
    tone: wrong ? 'alert' : 'calm', title: 'Edit the board', more: wrong || 'Pick a piece, then a square.',
    actions: [{ label: 'Discard', run: discardEdit }, { label: 'Start', primary: true, disabled: Boolean(wrong), run: startEdited }],
  };
}

function renderEditor() {
  renderBoard(board, { board: editing.board });
  const waiting = boardInventory(editing.board, variantRules(editorVariant()));
  for (const owner of [WHITE, BLACK]) renderPalette(owner, waiting[owner]);
  for (const button of document.querySelectorAll('[data-edit="erase"]')) button.setAttribute('aria-pressed', String(editing.piece === null));
  for (const select of document.querySelectorAll('[data-edit="turn"]')) select.value = editing.turn;
}

/** Every piece of one side: filled while it waits in the reserve, dashed when it is on the board. */
function renderPalette(owner, waiting) {
  const bank = $(`#${owner}-reserve`);
  const focused = bank.contains(document.activeElement) && document.activeElement.dataset.piece;
  bank.classList.add('palette');
  bank.replaceChildren(...[KING, ...BANK_PIECES].map((piece) => {
    const placed = editing.board.some((each) => each?.owner === owner && each.piece === piece);
    const missing = !placed && piece !== KING && !waiting.includes(piece);
    const chosen = editing.piece?.owner === owner && editing.piece.piece === piece;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'bank-piece';
    button.dataset.piece = piece;
    button.classList.toggle('selected', chosen);
    button.classList.toggle('placed', placed || missing);
    button.setAttribute('aria-pressed', String(chosen));
    button.setAttribute('aria-label', `${owner} ${piece}`);
    button.append(pieceElement(owner, piece));
    button.addEventListener('click', () => { editing.piece = { owner, piece }; render(); });
    return button;
  }));
  if (focused) bank.querySelector(`[data-piece="${focused}"]`).focus({ preventScroll: true });
}

/** Other rulesets depend on what happened earlier, which a drawn board cannot say. */
function editorVariant() {
  return [DEFAULT_VARIANT, 'double-time'].includes(chosenVariant) ? chosenVariant : 'canonical';
}

function discardEdit() {
  editing = null;
  render();
}

function startEdited() {
  const position = editedPosition();
  chosenVariant = variantChoice = editorVariant();
  $('#game-variant').value = chosenVariant;
  const url = new URL(location.href); url.searchParams.set('variant', chosenVariant); url.searchParams.delete('seed');
  window.history.replaceState(null, '', url);
  origin = { actions: [], setup: { board: editing.board, turn: editing.turn } };
  keeper.begin();
  editing = null;
  timeline = [position];
  history = [];
  reviewIndex = 0;
  aisPaused = false;
  render();
  scheduleBot();
}
