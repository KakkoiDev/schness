import { actionKey, getResult, opponent } from './rules.js';
import { actionAt, actionsForSelection, bankSelection, boardSelection, isResting } from './interaction.js';
import { decodeAction, encodeAction } from './library.js';
import { decodePuzzlePosition } from './puzzle.js';
import { viewPuzzle, viewsFor } from './puzzle-view.js';
import { normalizePuzzleLevels, puzzlePool } from './puzzle-settings.js';
import { colorName } from './notation.js';
import { playOn } from './match.js';
import { createCarry } from './carry.js';
import { animateAction } from './motion.js';
import { createBoard, renderBoard, renderReserve } from './board-ui.js';
import { pipMarks, puzzleWords } from './turn-line.js';
import { moveRows, plainCell, renderPips, setText } from './table-ui.js';
import { initTheme } from './theme.js';
import { initI18n } from './i18n.js';
import { DEFAULT_VARIANT, variantRules } from './variants.js';
import { collectionFile, labVariant, openLab } from './variant-catalog.js';

initTheme();
initI18n();
const $ = (selector) => document.querySelector(selector);
const board = $('#puzzle-board');
const levelInputs = [...document.querySelectorAll('[name="puzzle-level"]')];
let corpus;
let queue = [];
let puzzle;
let game;
let attacker;
let selection;
let chosenLine;
let state;
let timer;
let checker;

for (const input of levelInputs) input.addEventListener('change', changeLevels);
$('#puzzle-variant').addEventListener('change', load);
$('#puzzle-hide-depth').addEventListener('change', () => { savePreferences(); render(); });
$('#puzzle-auto-next').addEventListener('change', savePreferences);
const commands = { hint, answer, skip: nextPuzzle, next: nextPuzzle, again: () => start(puzzle) };
for (const button of document.querySelectorAll('[data-do]')) button.addEventListener('click', () => commands[button.dataset.do]());
const carry = createCarry({
  board,
  state: () => ({ position: game?.position, selection, canAct: canAct() }),
  lift: (chosen) => { selection = chosen; render(); },
  drop: (square) => {
    if (square === null) selection = null;
    render();
    if (square !== null) chooseSquare(square);
  },
});
loadPreferences();
const asked = labVariant(location.search);
if (asked) openLab();
$('#puzzle-variant').value = collectionFile(asked, 'puzzles') ? asked : DEFAULT_VARIANT;
render();
load();

function isOver() { return state === 'solved' || state === 'shown'; }
function canAct() { return Boolean(game) && !isOver() && state !== 'checking' && game.position.turn === attacker; }

async function load() {
  try {
    const variant = $('#puzzle-variant').value;
    const response = await fetch(collectionFile(variant, 'puzzles'));
    if (!response.ok) throw new Error(`Puzzle collection unavailable (${response.status})`);
    const loaded = await response.json();
    if (variant !== $('#puzzle-variant').value) return;
    corpus = { ...loaded, variant };
    renderLevels();
    queue = shuffle(pool());
    nextPuzzle();
  } catch (error) {
    $('#puzzle-turn').dataset.tone = 'alert';
    $('#puzzle-title').textContent = 'Puzzles could not load';
    $('#puzzle-detail').textContent = 'Reload the page to try again.';
    console.error(error);
  }
}

function pool() { return puzzlePool(corpus.puzzles, selectedLevels()); }

function nextPuzzle() {
  if (!queue.length) queue = shuffle(pool());
  // Seen from another side each time, a puzzle has to be solved again, not remembered.
  const views = viewsFor(variantRules(corpus.variant));
  start(viewPuzzle(queue.pop(), views[randomBelow(views.length)]));
}

function start(next) {
  stopWaiting();
  puzzle = next;
  const position = decodePuzzlePosition(puzzle.position, variantRules(corpus.variant));
  game = { position, history: [], timeline: [position] };
  attacker = position.turn;
  selection = null;
  chosenLine = null;
  state = 'ready';
  createBoard(board, {
    orientation: attacker, onSquare: chooseSquare,
    onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)),
  });
  $('#puzzle-sources').replaceChildren(...puzzle.sources.slice(0, 30).map(([id, ply]) => textElement(`Game #${id}, after ply ${ply}`)));
  render();
}

function chooseSquare(square) {
  if (!canAct()) return;
  const action = actionAt(game.position, selection, square);
  if (action) return tryAction(action);
  const occupant = game.position.board[square];
  selection = occupant?.owner === attacker ? boardSelection(square) : null;
  render();
}

function chooseReserve(piece) {
  if (!canAct()) return;
  selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
  render();
}

function tryAction(action) {
  const step = game.history.length;
  const follows = (line) => line?.[step] && actionKey(decodeAction(line[step])) === actionKey(action);
  const line = chosenLine ?? puzzle.solutions.find(follows);
  selection = null;
  if (!line) return refuse();
  if (follows(line)) return accept(line);
  // The archive keeps one line per first move; any other move that still mates in time is as good.
  state = 'checking';
  render();
  checker = new Worker('./src/puzzle-worker.js', { type: 'module' });
  checker.onmessage = ({ data: rest }) => {
    stopWaiting();
    if (rest) accept([...line.slice(0, step), ...rest.map(encodeAction)]); else refuse();
  };
  checker.postMessage({ position: game.position, action, moves: puzzle.mate - game.history.filter(({ mover }) => mover === attacker).length });
}

function refuse() {
  state = 'wrong';
  board.classList.remove('puzzle-wrong');
  requestAnimationFrame(() => board.classList.add('puzzle-wrong'));
  render();
}

function accept(line) {
  chosenLine = line;
  state = 'right';
  playNext();
  if (getResult(game.position)) return solve();
  if (!canAct()) timer = setTimeout(playReply, 550);
}

/** A new puzzle or the answer overtakes a reply, or a check, that is still on its way. */
function stopWaiting() {
  clearTimeout(timer);
  checker?.terminate();
}

/** Plays the next action of the chosen line. */
function playNext() {
  const { position: before } = game, carried = carry.holding, action = decodeAction(chosenLine[game.history.length]);
  game = playOn(game, action);
  render();
  animateAction(board, { action, before, after: game.position, carried, banks: { [attacker]: $('#puzzle-you-bank'), [opponent(attacker)]: $('#puzzle-opp-bank') } });
}

function playReply() {
  playNext();
  if (!canAct()) timer = setTimeout(playReply, 550);
}

function solve() {
  state = 'solved';
  render();
  if ($('#puzzle-auto-next').checked) timer = setTimeout(nextPuzzle, 1500);
}

function hint() {
  if (!canAct()) return;
  const { type, piece, from } = decodeAction((chosenLine ?? puzzle.solutions[0])[game.history.length]);
  selection = type === 'drop' ? bankSelection(piece) : boardSelection(from);
  state = 'hint';
  render();
}

function answer() {
  if (!game) return;
  stopWaiting();
  chosenLine ??= puzzle.solutions[0];
  selection = null;
  state = 'shown';
  const step = () => {
    playNext();
    if (!getResult(game.position)) timer = setTimeout(step, 450);
  };
  step();
}

function render() {
  renderActions();
  if (!game) return;
  const { position, history } = game;
  const legal = selection ? actionsForSelection(position, selection) : [];
  renderBoard(board, position, {
    selected: selection?.type === 'board' ? selection.square : null,
    targets: new Set(legal.map((action) => action.to)), last: history.at(-1)?.action,
    dragging: carry.dragged?.square,
    disabled: !canAct(),
  });
  const marks = isOver() ? {} : pipMarks(game);
  renderSeat('opp', opponent(attacker), marks);
  renderSeat('you', attacker, marks);
  const { tone, title, more } = puzzleWords(state, { attacker, counted: $('#puzzle-hide-depth').checked && !isOver() ? null : mateText() });
  $('#puzzle-turn').dataset.tone = tone;
  setText($('#puzzle-title'), title);
  setText($('#puzzle-detail'), isResting(position, selection) ? 'That piece has acted. Use a different one.' : more);
  setText($('#puzzle-name'), `Puzzle ${puzzle.id}`);
  setText($('#puzzle-count'), `${pool().length} in this set`);
  const moves = $('#puzzle-moves');
  moves.replaceChildren(...moveRows(history, plainCell));
  moves.scrollTop = moves.scrollHeight;
  carry.refresh();
}

function renderSeat(place, owner, marks) {
  setText($(`#puzzle-${place}-name`), colorName(owner));
  renderPips($(`#puzzle-${place}-pips`), marks[owner]);
  const bank = $(`#puzzle-${place}-bank`);
  bank.setAttribute('aria-label', owner === attacker ? 'Your reserve' : `${colorName(owner)} reserve`);
  renderReserve(bank, game.position.banks[owner], owner, {
    interactive: owner === attacker,
    selected: selection?.type === 'bank' ? selection.piece : null,
    dragging: carry.dragged?.piece,
    disabled: !canAct(),
    onSelect: chooseReserve,
    onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
  });
}

/** Before the end: hint, answer, skip. After it: the next puzzle, or this one again. */
function renderActions() {
  const focused = document.activeElement;
  for (const button of document.querySelectorAll('[data-do]')) {
    button.hidden = ['next', 'again'].includes(button.dataset.do) !== isOver();
    button.disabled = !game || (button.dataset.do === 'hint' && !canAct());
  }
  if (focused?.dataset?.do && focused.hidden) focused.parentElement.querySelector('[data-do]:not([hidden])').focus();
}

/** Classic counts the solver's moves. Where a turn is two actions, those are counted. */
function counted(number) {
  const unit = corpus.variant !== 'canonical' ? 'action' : 'move';
  return `${number} ${unit}${number === 1 ? '' : 's'}`;
}

function mateText() { return `Mate in ${counted(puzzle.mate)}`; }

function renderLevels() {
  $('#puzzle-levels-title').textContent = corpus.variant !== 'canonical' ? 'Actions to mate' : 'Moves to mate';
  for (const input of levelInputs) {
    input.closest('label').hidden = !corpus.counts[input.value];
    input.nextElementSibling.textContent = counted(Number(input.value));
  }
}

function selectedLevels() {
  const offered = levelInputs.map((input) => Number(input.value)).filter((level) => corpus.counts[level]);
  const chosen = offered.filter((level) => levelInputs.some((input) => input.checked && Number(input.value) === level));
  return chosen.length ? chosen : offered;
}

function changeLevels({ currentTarget }) {
  // One must stay.
  if (!levelInputs.some((input) => input.checked && !input.closest('label').hidden)) currentTarget.checked = true;
  savePreferences();
  if (!corpus) return;
  queue = shuffle(pool().filter(({ id }) => id !== puzzle.id));
  if (selectedLevels().includes(puzzle.mate)) render(); else nextPuzzle();
}

function loadPreferences() {
  try {
    const saved = JSON.parse(localStorage.getItem('schness-puzzle-settings'));
    if (Array.isArray(saved?.levels) && saved.levels.length) {
      const levels = normalizePuzzleLevels(saved.levels);
      for (const input of levelInputs) input.checked = levels.includes(Number(input.value));
    }
    $('#puzzle-hide-depth').checked = saved?.hideDepth === true;
    $('#puzzle-auto-next').checked = saved?.autoNext === true;
  } catch { /* Invalid local preferences fall back to the visible defaults. */ }
}

function savePreferences() {
  try {
    localStorage.setItem('schness-puzzle-settings', JSON.stringify({
      levels: levelInputs.filter((input) => input.checked).map((input) => Number(input.value)), hideDepth: $('#puzzle-hide-depth').checked, autoNext: $('#puzzle-auto-next').checked,
    }));
  } catch { /* The puzzle remains fully usable when storage is unavailable. */ }
}

function textElement(text) {
  const item = document.createElement('p');
  item.textContent = text;
  return item;
}

function randomBelow(limit) { return crypto.getRandomValues(new Uint32Array(1))[0] % limit; }

function shuffle(items) {
  const result = [...items];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const random = randomBelow(index + 1);
    [result[index], result[random]] = [result[random], result[index]];
  }
  return result;
}
