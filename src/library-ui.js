import { applyAction, BLACK, createInitialPosition, WHITE } from './rules.js';
import { gameRecord, moveCount } from './history.js';
import { chosenActions, playOn, startGame } from './match.js';
import { addGames, deleteGame, gamesFile, readGames, replaySaved, savedResultLabel, storedGames } from './saved-games.js';
import { matchesFilters, decodeAction, profilePairs, resultLabel, resultTone, sortGames } from './library.js';
import { createBoard, renderBoard, renderReserve } from './board-ui.js';
import { initTheme } from './theme.js';
import { initI18n } from './i18n.js';
import { DEFAULT_VARIANT, variantName, variantRules } from './variants.js';
import { collectionFile, labVariant, openLab } from './variant-catalog.js';
import { moveCell, moveRows, scrollToCurrent, setText } from './table-ui.js';
import { attachAnalysis } from './analysis-ui.js';
import { picture } from './pictures.js';

initTheme();
initI18n();

const $ = (selector) => document.querySelector(selector);
const PAGE_SIZE = 60;
const PICKS = {
  'mix-dkcx': [
    [81, 'The shortest', 'Checkmate after 6 actions.'],
    [2494, 'The best comeback', 'Only the king was left. It crossed the board.'],
    [1074, 'The longest', '93 actions.'],
  ],
  'double-time': [
    [1402, 'The shortest', 'Checkmate after 9 actions.'],
    [232, 'The best comeback', 'Down four pieces, then mate.'],
    [620, 'The longest', '167 actions.'],
  ],
};
let library;
let filtered = [];
let shown = PAGE_SIZE;
/** The game in the replay: its names, how it ended, and how to go on with it. */
let currentGame;
let yoursShown = 12;
let deleting = false;
let timeline = [];
let history = [];
let ply = 0;
let autoplay = false;
let timer;
const replayAnalysis = attachAnalysis({
  toggles: { advantage: $('#replay-advantage') }, bar: $('#replay-bar'), fill: $('#replay-fill'),
  scoreLabel: $('#replay-score'), warning: $('#replay-warning'),
  getPosition: () => timeline[ply], enabled: () => Boolean(currentGame && timeline[ply]?.phase === 'play'),
});

const asked = labVariant(location.search);
if (asked) { openLab(); $('#more-filters').open = true; }
$('#library-variant').value = collectionFile(asked, 'games') ? asked : DEFAULT_VARIANT;
buildBoard();
bindControls();
renderYours();
openLibrary();

async function openLibrary() {
  try { await loadLibrary(); } catch (error) {
    $('#library-summary').textContent = 'Games could not load. Reload the page to try again.';
    console.error(error);
  }
}

async function loadLibrary() {
  const variant = $('#library-variant').value;
  const response = await fetch(collectionFile(variant, 'games'));
  if (!response.ok) throw new Error(`Could not load games (${response.status})`);
  const loaded = await response.json();
  if (variant !== $('#library-variant').value) return;
  library = { ...loaded, variant };
  finalPositions.clear();
  $('#filter-version').value = '';
  $('#filter-version').closest('label').hidden = variant !== 'canonical';
  const profiles = [...new Set(library.games.flatMap(profilePairs).flatMap((pair) => pair.split(' vs ')))].sort();
  for (const id of ['#filter-white', '#filter-black']) {
    $(id).replaceChildren($(id).options[0], ...profiles.map((profile) => new Option(profile, profile)));
  }
  const decisive = library.games.filter((game) => game.result === 'w' || game.result === 'b').length;
  const average = library.games.reduce((sum, game) => sum + game.plies, 0) / library.uniqueGames;
  $('#stat-unique').textContent = library.uniqueGames.toLocaleString();
  $('#stat-records').textContent = library.records.toLocaleString();
  $('#stat-decisions').textContent = `${Math.round(decisive / library.uniqueGames * 100)}%`;
  $('#stat-length').textContent = average.toFixed(1);
  $('#library-summary').textContent = variant !== 'canonical' ? 'Bots of levels 3 to 6 play each other. The first four actions of each game are random.'
    : `${library.duplicatesRemoved.toLocaleString()} repeated records collapsed by exact move sequence.`;
  $('#picks').hidden = $('#picks-title').hidden = !PICKS[variant];
  if (PICKS[variant]) $('#picks').replaceChildren(...PICKS[variant].map(pick));
  applyFilters();
}

function pick([id, name, words]) {
  const game = library.games.find((candidate) => candidate.id === id);
  const button = document.createElement('button'), title = document.createElement('strong'), line = document.createElement('small');
  button.type = 'button';
  button.className = 'library-pick btn';
  button.dataset.variant = 'ghost';
  title.textContent = name;
  line.textContent = words;
  button.append(picture(finalPosition(game), { label: 'Final position' }), title, line);
  button.addEventListener('click', () => openReplay(game));
  return button;
}

function bindControls() {
  $('.library-filters').addEventListener('change', applyFilters);
  $('#library-variant').addEventListener('change', openLibrary);
  $('#sort-games').addEventListener('change', applyFilters);
  $('#load-more').addEventListener('click', () => { shown += PAGE_SIZE; renderList(); });
  $('#replay-close').addEventListener('click', () => $('#replay-dialog').close());
  const steps = { first: () => 0, previous: () => ply - 1, next: () => ply + 1, last: () => history.length };
  for (const button of document.querySelectorAll('[data-step]')) button.addEventListener('click', () => goTo(steps[button.dataset.step]()));
  $('#replay-copy').addEventListener('click', copyMoves);
  $('#replay-download').addEventListener('click', () => download([currentGame.saved]));
  $('#replay-delete').addEventListener('click', () => {
    if (!deleting) return armDelete(true);
    deleteGame(currentGame.saved.id);
    $('#replay-dialog').close();
    renderYours();
  });
  $('#yours-more').addEventListener('click', () => { yoursShown += PAGE_SIZE; renderYours(); });
  $('#yours-download').addEventListener('click', () => download(playable(storedGames()).map(({ saved }) => saved)));
  $('#yours-upload').addEventListener('click', () => $('#yours-file').click());
  $('#yours-file').addEventListener('change', upload);
  // A game played in another tab, or before coming back with the Back button.
  window.addEventListener('storage', () => renderYours());
  window.addEventListener('pageshow', ({ persisted }) => { if (persisted) renderYours(); });
  $('#replay-auto').addEventListener('click', () => {
    autoplay = !autoplay;
    if (!autoplay) return pause();
    $('#replay-auto').textContent = 'Pause';
    $('#replay-auto').setAttribute('aria-pressed', 'true');
    if (ply === history.length) ply = 0;
    next();
  });
  $('#replay-dialog').addEventListener('close', () => { pause(); replayAnalysis.stop(); });
  $('#replay-play-here').addEventListener('click', () => {
    sessionStorage.setItem('schness-arena-position', JSON.stringify({
      ...currentGame.start, actions: chosenActions(history.slice(0, ply)),
      ...(goesOn() ? { id: currentGame.saved.id } : {}),
    }));
    window.location.assign('./watch.html?position=library');
  });
}

function applyFilters() {
  if (!library) return;
  shown = PAGE_SIZE;
  const filters = {
    white: $('#filter-white').value, black: $('#filter-black').value,
    result: $('#filter-result').value, version: $('#filter-version').value,
  };
  filtered = sortGames(library.games.filter((game) => matchesFilters(game, filters)), $('#sort-games').value);
  renderList();
}

function renderList() {
  $('#filter-count').textContent = `${filtered.length.toLocaleString()} unique ${filtered.length === 1 ? 'game' : 'games'}`;
  $('#game-list').replaceChildren(...filtered.slice(0, shown).map(gameCard));
  $('#load-more').hidden = shown >= filtered.length;
}

/**
 * 1,099 cards that all said the same thing in the same weight. The result is a
 * colour and a shape now: a swatch, and the final position at about 13px a
 * square — which is the size at which you read the *shape* of a position
 * rather than identify the pieces, and that is the right thing to optimise.
 */
function card({ tone, result, tag, names, detail, position, open }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'library-game btn';
  button.dataset.variant = 'secondary';
  button.dataset.result = tone;

  const mini = document.createElement('div');
  mini.className = 'library-mini board';
  createBoard(mini, { interactive: false });
  renderBoard(mini, position);
  mini.setAttribute('aria-hidden', 'true');

  const lines = document.createElement('span');
  lines.className = 'library-game-lines';
  const head = document.createElement('span');
  head.className = 'library-game-head';
  const ended = document.createElement('strong');
  ended.className = 'library-result';
  ended.textContent = result;
  const id = document.createElement('span');
  id.className = 'library-game-id';
  id.textContent = tag;
  head.append(ended, id);
  const matchup = document.createElement('span');
  matchup.className = 'library-matchup';
  matchup.textContent = names;
  const length = document.createElement('small');
  length.append(...detail);

  lines.append(head, matchup, length);
  button.append(mini, lines);
  button.addEventListener('click', open);
  return button;
}

function gameCard(game) {
  const pairs = profilePairs(game);
  return card({
    tone: resultTone(game.result), result: resultLabel(game.result), tag: `#${game.id}`,
    // Wrapped, not clipped: "Sharp v2 vs Learni…" is not a matchup.
    names: pairs.length <= 2 ? pairs.join(' · ') : `${pairs[0]} · +${pairs.length - 1} more`,
    detail: [`${library.variant !== 'canonical' ? `${game.plies} actions` : `${game.plies} plies · ${Math.ceil(game.plies / 2)} moves`}${game.sources.length > 1 ? ` · seen ${game.sources.length}×` : ''}`],
    position: finalPosition(game), open: () => openReplay(game),
  });
}

/** Leaves out games that no longer follow the rules, as after a ruleset changed. They stay in the browser. */
function playable(games) {
  return games.flatMap((saved) => {
    try { return [{ saved, played: replaySaved(saved) }]; } catch { return []; }
  });
}

function renderYours(note) {
  const games = storedGames();
  $('#yours-note').textContent = note ?? (games.length ? 'Saved in this browser as you play.' : 'Every game you play is saved here, in this browser.');
  $('#yours-list').replaceChildren(...playable(games.slice(0, yoursShown)).map(({ saved, played }) => card({
    tone: resultTone(saved.result), result: savedResultLabel(saved.result), tag: playedOn(saved),
    names: `${saved.white} vs ${saved.black}`,
    detail: [variantName(saved.variant), ' · ', `${saved.actions.length} actions`],
    position: played.position, open: () => openSaved(saved, played),
  })));
  $('#yours-more').hidden = games.length <= yoursShown;
  $('#yours-download').hidden = !games.length;
}

function playedOn({ at }) {
  return new Date(at).toLocaleDateString(document.documentElement.lang, { year: 'numeric', month: 'short', day: 'numeric' });
}

async function upload({ target }) {
  const texts = await Promise.all([...target.files].map((file) => file.text()));
  target.value = '';
  const { games, refused } = readGames(texts.join('\n'));
  const { added, known, full } = addGames(games);
  const words = [
    added && `${added} ${added === 1 ? 'game' : 'games'} added.`,
    known && `${known} already here.`,
    refused && `${refused} could not be read.`,
    full && `${full} did not fit: this browser has no space left.`,
  ].filter(Boolean);
  renderYours(words.join(' ') || 'No game found. Upload a file made with Download.');
}

function download(games) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([gamesFile(games)], { type: 'text/plain' }));
  link.download = `schness-${games.length === 1 ? games[0].variant : 'games'}-${new Date().toISOString().slice(0, 10)}.txt`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

/** Deleting takes two presses: nothing else keeps the game. */
function armDelete(armed) {
  deleting = armed;
  $('#replay-delete').textContent = armed ? 'Delete for good?' : 'Delete';
}

const finalPositions = new Map();

/** Replayed once per game, then remembered: filtering redraws the same cards. */
function finalPosition(game) {
  if (finalPositions.has(game.id)) return finalPositions.get(game.id);
  let position = createInitialPosition(variantRules(library.variant));
  for (const encoded of game.actions) position = applyAction(position, decodeAction(encoded));
  finalPositions.set(game.id, position);
  return position;
}

function openReplay(game) {
  const pairs = profilePairs(game).map((pair) => pair.split(' vs '));
  const names = (index) => [...new Set(pairs.map((pair) => pair[index]))].join(' / ');
  const played = game.actions.map(decodeAction).reduce((so, action) => playOn(so, action, 0), startGame(variantRules(library.variant)));
  show({
    title: `Game #${game.id}`, result: resultLabel(game.result), length: `${game.plies} ${library.variant !== 'canonical' ? 'actions' : 'plies'}`,
    white: names(0), black: names(1), start: { variant: library.variant },
    sources: game.sources.map(([run, index, white, black]) => `Run ${run}, game ${index + 1}: ${white} vs ${black}`),
  }, played, 0);
}

function openSaved(saved, played) {
  const { variant, seed, setup, white, black, result } = saved;
  show({
    title: variantName(variant), result: savedResultLabel(result), length: `${saved.actions.length} actions`, white, black, saved,
    start: { variant, seed, setup, side: black === 'You' ? BLACK : WHITE }, sources: [],
  }, played, result ? 0 : played.history.length);
}

function show(game, played, at) {
  currentGame = game;
  ({ history, timeline } = played);
  ply = at;
  $('#replay-title').textContent = game.title;
  $('#replay-meta').textContent = `${game.result} · ${game.length}`;
  $('#replay-origin').hidden = !game.sources.length;
  $('#replay-sources').replaceChildren(...game.sources.map((text) => {
    const p = document.createElement('p');
    p.textContent = text;
    return p;
  }));
  $('#replay-download').hidden = $('#replay-delete').hidden = !game.saved;
  armDelete(false);
  renderReplay();
  $('#replay-dialog').showModal();
}

/** Whether "Play from here" goes on with a saved game that never finished, rather than trying another line. */
function goesOn() {
  return Boolean(currentGame.saved && !currentGame.saved.result && ply === history.length);
}

function next() {
  if (ply >= history.length) return pause();
  ply += 1;
  renderReplay();
  if (autoplay && ply < history.length) timer = setTimeout(next, 1000);
  else if (ply >= history.length) pause();
}

function goTo(index) {
  pause();
  ply = Math.max(0, Math.min(history.length, index));
  renderReplay();
}

async function copyMoves() {
  const button = $('#replay-copy');
  const record = gameRecord({ variant: variantName(currentGame.start.variant), result: currentGame.result, history });
  button.textContent = await navigator.clipboard.writeText(record).then(() => 'Copied', () => 'Copy failed');
  setTimeout(() => { button.textContent = 'Copy moves'; }, 2000);
}

function pause() {
  autoplay = false;
  clearTimeout(timer);
  $('#replay-auto').textContent = 'Play it through';
  $('#replay-auto').setAttribute('aria-pressed', 'false');
}

function buildBoard() {
  createBoard($('#replay-board'), { interactive: false });
}

function renderReplay() {
  replayAnalysis.refresh();
  const position = timeline[ply];
  const last = history[ply - 1]?.action;
  renderBoard($('#replay-board'), position, { last });
  for (const side of [WHITE, BLACK]) {
    setText($(`#replay-${side}`), currentGame[side]);
    renderReserve($(`#replay-${side}-reserve`), position.banks[side], side);
  }
  setText($('#replay-status'), ply === 0 ? 'Starting position' : ply === history.length ? (goesOn() ? 'Where you stopped' : 'Final position')
    : `Turn ${moveCount(history.slice(0, ply))} of ${moveCount(history)}`);
  setText($('#replay-detail'), ply === history.length ? currentGame.result : history[ply - 1]?.sentence ?? '');
  for (const button of document.querySelectorAll('[data-step]')) {
    button.disabled = ply === (['first', 'previous'].includes(button.dataset.step) ? 0 : history.length);
  }
  $('#replay-play-here').disabled = position.phase !== 'play' || (ply === history.length && !goesOn());
  $('#replay-moves').replaceChildren(...moveRows(history, (entries) => moveCell(entries, ply, goTo)));
  scrollToCurrent($('#replay-moves'));
}
