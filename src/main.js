import { botRequest as botSearch } from './arena.js';
import {
  BANK_PIECES, BLACK, WHITE,
  actionKey, attackersOf, getResult, isInCheck, kingSquare,
  legalActions, opponent,
} from './rules.js';
import { colorName, squareName } from './notation.js';
import { gameRecord, keptCapture, moveCount, pliesToUndo } from './history.js';
import { isCursorKey, moveCursor, readEntry } from './keyboard.js';
import { refusedDrops, actionAt, bankSelection, boardSelection, destinations, setupActionAt, setupDestinations, settingKings } from './interaction.js';
import { resultLabel } from './watch.js';
import { applyActionMessage, makeActionMessage, outcomeSummary } from './game-message.js';
import { chosenActions, closeMatch, forgetMatch, loadMatch, matchClosed, matchRecord, parseMatchRecord, playOn, reconcileActions, replayActions, saveMatch, startGame } from './match.js';
import { createGameId, gameRoute, gameUrl, matchSeed, rematchId } from './navigation.js';
import { variantHref } from './variant-catalog.js';
import { boardResult, createKeeper } from './saved-games.js';
import { DEFAULT_VARIANT, variantName, description, variantRules } from './variants.js';
import { createChatMessage, parseChatMessage } from './chat.js';
import {
  MEDIA_REASONS, connectionSummary, nextDegradation, onAirLabel, onAirTitle,
} from './communication.js';
import { searchMessage } from './matchmaking.js';
import { actionHighlights, checkedSquares, createBoard, renderBoard, renderReserve, setBoardOrientation } from './board-ui.js';
import { animateAction } from './motion.js';
import { createCarry } from './carry.js';
import { createPace } from './pace.js';
import { pipMarks, turnWords } from './turn-line.js';
import { moveCell, moveRows, plainCell, renderPips, renderTurnLine, scrollToCurrent, setText } from './table-ui.js';
import {
  botDifficulty, botPause, clockMode, setBotDifficulty, setBotPause,
  setSoundSettings, soundSettings,
} from './settings.js';
import {
  SYNC_TOLERANCE, addIncrement, adoptReport, clockReport, createClock, formatClock, isLow, isTimed, spend,
} from './clock.js';
import { SOUND_CUES, createSoundBoard } from './sound.js';
import { initTheme } from './theme.js';
import { initI18n } from './i18n.js';
import { attachAnalysis } from './analysis-ui.js';
import { qrMatrix } from './qr.js';

initTheme();
initI18n();

const board = document.querySelector('#board');
const trainingPanel = document.querySelector('#training-panel');
const botLevel = document.querySelector('#bot-level');
botLevel.value = botDifficulty();
botLevel.addEventListener('change', () => { setBotDifficulty(botLevel.value); render(); });
const pauseSwitch = document.querySelector('#bot-pause');
pauseSwitch.checked = botPause();
pauseSwitch.addEventListener('change', () => setBotPause(pauseSwitch.checked));
const trainingAnalysis = attachAnalysis({
  toggles: { mate: document.querySelector('#training-mate'), advantage: document.querySelector('#training-advantage') },
  bar: document.querySelector('#training-bar'), fill: document.querySelector('#training-fill'),
  scoreLabel: document.querySelector('#training-score'), warning: document.querySelector('#training-warning'),
  getPosition: () => displayedPosition(), enabled: () => mode === 'bot' && displayedPosition().phase === 'play',
  showRisks: () => mode === 'bot' && position.turn === humanColor && reviewPly === null,
});
let analyzedPosition = null;
const humanBank = document.querySelector('#human-bank');
const opponentBank = document.querySelector('#opponent-bank');
const opponentName = document.querySelector('#opponent-name');
const turnParts = {
  card: document.querySelector('#turn-card'), title: document.querySelector('#turn-title'),
  detail: document.querySelector('#turn-detail'), actions: document.querySelector('#turn-actions'), board,
};
const table = document.querySelector('#table');
const humanStatus = document.querySelector('#human-status');
const opponentStatus = document.querySelector('#opponent-status');
const humanPips = document.querySelector('#human-pips');
const opponentPips = document.querySelector('#opponent-pips');
const humanClock = document.querySelector('#human-clock');
const opponentClock = document.querySelector('#opponent-clock');
const soundDialog = document.querySelector('#sound-dialog');
const announcement = document.querySelector('#announcement');
const shortcutsDialog = document.querySelector('#shortcuts-dialog');
const matchRail = document.querySelector('#match-rail');
const sheetClose = document.querySelector('#sheet-close');
const movesBody = document.querySelector('#moves-body');
const recentMoves = document.querySelector('#recent-moves');
const glance = document.querySelector('#glance');
const dock = document.querySelector('#dock');
const dockUndo = document.querySelector('#dock-undo');
const dockTalk = document.querySelector('#dock-talk');
const dockReview = document.querySelector('#dock-review');
const dockMore = document.querySelector('#dock-more');
const copyGame = document.querySelector('#copy-game');
const undoButton = document.querySelector('#undo');
const offerDrawButton = document.querySelector('#offer-draw');
const resignButton = document.querySelector('#resign');
const reviewButton = document.querySelector('#review');
const moveFirst = document.querySelector('#move-first');
const moveBack = document.querySelector('#move-back');
const moveForward = document.querySelector('#move-forward');
const moveLast = document.querySelector('#move-last');
const networkCard = document.querySelector('#network-card');
const cardStates = {
  waiting: document.querySelector('#card-waiting'),
  expired: document.querySelector('#card-expired'),
};
const inviteUrl = document.querySelector('#invite-url');
const copyInvite = document.querySelector('#copy-invite');
const cancelSearch = document.querySelector('#cancel-search');
const searchStatus = document.querySelector('#search-status');
const searchPulse = document.querySelector('#search-pulse');
const waitingRail = document.querySelector('#waiting-rail');
const waitingBot = document.querySelector('#waiting-bot');
const inviteQr = document.querySelector('#invite-qr');
const inviteScan = document.querySelector('#invite-scan');
const onAir = document.querySelector('#on-air');
const pageTitle = document.title;
let connectionTimer = null;
const newOnline = document.querySelector('#new-online');
const botInstead = document.querySelector('#bot-instead');
const swapSideButton = document.querySelector('#swap-side');
const rulesDialog = document.querySelector('#rules-dialog');
const matchChat = document.querySelector('#match-chat');
const chatLog = document.querySelector('#chat-log');
const chatForm = document.querySelector('#chat-form');
const chatMessage = document.querySelector('#chat-message');
const chatNote = document.querySelector('#chat-note');
const quickChat = document.querySelector('#quick-chat');
const voiceStatus = document.querySelector('#voice-status');
const voiceToggle = document.querySelector('#voice-toggle');
const videoToggle = document.querySelector('#video-toggle');
const videoStage = document.querySelector('#video-stage');
const localVideo = document.querySelector('#local-video');
const peerVideo = document.querySelector('#peer-video');
const hearOpponent = document.querySelector('#hear-opponent');
const peerAudio = document.querySelector('#peer-audio');
const route = gameRoute(window.location.search);
const variant = route?.variant ?? 'canonical';
const matchClock = route?.clock ?? clockMode();
// Here from a finished match, whose other player may be on the way.
const isRematch = window.location.hash === '#rematch';
const seed = route ? matchSeed(route.gameId) : 0;
// Where the rail has no room beside the table, it is a sheet behind the dock.
const sheetQuery = window.matchMedia('(max-width: 899px), (max-height: 520px)');

let { position } = startGame(variantRules(variant));
const keeper = createKeeper();
let humanColor = WHITE;
let mode = null;
let selection = null;
let thinking = false;
let botRequest = 0;
const pace = createPace();
let worker = createWorker();
let network = null;
let searchTimer = null;
let disconnected = false;
let microphoneStream = null;
let microphoneStarting = false;
let cameraStream = null;
let cameraStarting = false;
let latestMessage = '';
let lastAction = null;
let opponentLabel = 'Bot';
let botFailed = false;
let botLoading = true;
let history = [];
let timeline = [position];
let reviewPly = null;
// Why the match ended off the board: { reason, loser }. Only `endMatch` sets it.
let ending = null;
let outbox = [];
let sendFailed = false;
// A saved match is on the board, and its opponent has not been found yet.
let rejoining = false;
let reconnectDeadline = null;
let reconnectTimer = null;
let cursor = 0;
let keyboardActive = false;
let pendingFile = null;
let announceTimer = null;
let takebackPending = false;
// We allowed a take-back and wait to hear whether it or a move came first.
let takebackAllowed = false;
// One saved match per pairing: a second could refill a clock.
let resumeHeard = false;
// What the opponent has asked and we have not answered: 'draw', 'takeback'.
let offers = new Set();
let clockAgreed = false;
let rejoinTimer = null;
let drawOffered = false;
let rematchAsked = false;
let resigning = false;
let refused = false;
// One line of news for the player, until they or the opponent act.
let note = '';
let lowTime = false;
let clock = createClock(matchClock);
let clockSince = null;
let clockTimer = null;
let sound = soundSettings();
const soundBoard = createSoundBoard(() => sound);
let animatedPlies = 0;

// A `role="grid"` whose children are not rows is not a grid — axe calls it a
// critical violation, and a screen reader gets no row or column position out
// of it. The rows are real elements laying out four cells each, not
// `display: contents` wrappers, which browsers have dropped from the
// accessibility tree before.
createBoard(board, {
  idPrefix: 'square',
  onSquare,
  onPointerDown: (event, square) => carry.pickUp(event, boardSelection(square)),
});

const carry = createCarry({
  board,
  state: () => ({ position, selection, canAct: canHumanAct() }),
  lift: (chosen) => { selection = chosen; refused = false; note = ''; render(); },
  drop: (square) => {
    if (square === null) selection = null;
    render();
    if (square !== null) onSquare(square);
  },
});

// The board keeps a single tab stop; the cursor is tracked here rather than
// by moving focus, because a square is disabled whenever it is not your turn.
board.addEventListener('keydown', onBoardKey);
board.addEventListener('pointerdown', () => setKeyboardActive(false));

swapSideButton.addEventListener('click', () => {
  if (mode !== 'bot') return;
  resetState('bot', opponent(humanColor));
  opponentLabel = 'Bot';
  showMatch();
  askBot();
});
moveFirst.addEventListener('click', () => goToPly(0));
moveBack.addEventListener('click', () => stepReview(-1));
moveForward.addEventListener('click', () => stepReview(1));
moveLast.addEventListener('click', () => goToPly(null));
undoButton.addEventListener('click', undoTurn);
dockUndo.addEventListener('click', undoTurn);
offerDrawButton.addEventListener('click', offerDraw);
resignButton.addEventListener('click', () => { resigning = true; closeSheet(); render(); });
reviewButton.addEventListener('click', review);
dockReview.addEventListener('click', review);
dockTalk.addEventListener('click', () => openSheet('talk'));
dockMore.addEventListener('click', () => openSheet('moves'));
sheetClose.addEventListener('click', closeSheet);
document.querySelectorAll('[data-open-sound]').forEach((button) =>
  button.addEventListener('click', () => soundDialog.showModal()));
const soundAll = soundDialog.querySelector('#sound-all');
soundAll.addEventListener('change', () =>
  changeSound(Object.fromEntries(SOUND_CUES.map((cue) => [cue, soundAll.checked]))));
soundDialog.querySelectorAll('[data-cue]').forEach((input) =>
  input.addEventListener('change', () => changeSound({ [input.dataset.cue]: input.checked })));
soundDialog.querySelectorAll('[data-listen]').forEach((button) =>
  button.addEventListener('click', () => soundBoard.listen(button.dataset.listen)));
changeSound({});
copyGame.addEventListener('click', copyGameText);
// The board owns the arrow keys, so reviewing is bound to the panel itself.
matchRail.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') return closeSheet();
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  stepReview(event.key === 'ArrowUp' ? -1 : 1);
});
copyInvite.addEventListener('click', copyInviteLink);
cancelSearch.addEventListener('click', () => window.location.assign('./'));
newOnline.addEventListener('click', () => window.location.assign(gameUrl(window.location.href, 'online', createGameId(), variant, matchClock)));
botInstead.addEventListener('click', playBotInstead);
waitingBot.addEventListener('click', playBotInstead);
window.addEventListener('online', onConnectionChange);
window.addEventListener('offline', onConnectionChange);
// A reload mid-turn must not hand back the time already spent on that turn.
window.addEventListener('pagehide', () => { if (mode === 'online' && !matchOver()) { pauseClock(); rememberMatch(); } });
chatForm.addEventListener('submit', sendChatMessage);
quickChat.addEventListener('click', (event) => {
  const text = event.target.closest('[data-quick-message]')?.dataset.quickMessage;
  if (text) sendChatText(text);
});
voiceToggle.addEventListener('click', toggleMicrophone);
videoToggle.addEventListener('click', toggleCamera);
hearOpponent.addEventListener('click', () => {
  peerAudio.play().then(() => {
    hearOpponent.hidden = true;
    voiceStatus.textContent = 'Voice connected.';
  }).catch(() => { voiceStatus.textContent = 'Your browser is still blocking incoming audio.'; });
});
document.querySelectorAll('[data-open-rules]').forEach((button) =>
  button.addEventListener('click', () => rulesDialog.showModal()));
// The rules open from the Rules button and nowhere else. A match that opens
// behind a modal is not the instant start the lobby promises, and the board
// itself teaches the game: the turn line names the one thing to do next.
if (route?.mode === 'bot') startBotMatch();
else if (route?.mode === 'online') startOnlineSearch(route.gameId);
else window.location.replace('./');

function showCard(state) {
  for (const [name, element] of Object.entries(cardStates)) element.hidden = name !== state;
  networkCard.hidden = state === null;
  waitingRail.hidden = state !== 'waiting';
  board.inert = state !== null;
}

/** The link, as the opponent's strip says it: one word, and a dot that is square when it is down. */
function linkState() {
  if (!navigator.onLine) return 'Offline';
  if (disconnected && reconnectDeadline !== null) return 'Reconnecting';
  if (!network?.matched) return 'Not connected';
  return sendFailed ? 'Reconnecting' : 'Connected';
}

function openSheet(name) {
  document.body.dataset.sheet = name;
  chatLog.scrollTop = chatLog.scrollHeight;
  scrollToCurrent(movesBody);
  sheetClose.focus();
}

function closeSheet() {
  const opened = document.body.dataset.sheet;
  delete document.body.dataset.sheet;
  if (opened) (opened === 'talk' ? dockTalk : dockMore).focus();
}

/**
 * The call never outranks the game. When the link is struggling, video goes
 * first and audio second; the clock is never touched.
 */
function degradeCall() {
  const drop = nextDegradation({
    video: Boolean(cameraStream), audio: Boolean(microphoneStream), unstable: sendFailed,
  });
  if (drop === 'video') {
    stopCamera();
    voiceStatus.textContent = 'Video stopped — the connection could not carry it and the game comes first.';
  } else if (drop === 'audio') {
    stopMicrophone();
    voiceStatus.textContent = 'Audio stopped — the connection could not carry it and the game comes first.';
  }
}

/** Polls the peer connection for what the link is and how slow it is. */
function watchConnectionQuality() {
  clearInterval(connectionTimer);
  connectionTimer = setInterval(async () => {
    if (!chatAvailable()) return;
    const report = await network?.connectionReport?.();
    if (report) chatNote.textContent = connectionSummary(report);
    degradeCall();
  }, 5000);
}

function onConnectionChange() {
  if (navigator.onLine) {
    // A match reloaded offline has not looked for its opponent yet.
    if (mode === 'online' && !network && (rejoining || !matchOver())) { startOnlineSearch(route.gameId); return; }
    flushOutbox();
    if (mode === 'online') announce('You are back online.');
  }
  render();
}

/** Moves are queued rather than dropped, which is what the strip promises. */
function sendGameMessage(message) {
  outbox.push(message);
  flushOutbox();
}

function flushOutbox() {
  while (outbox.length && network?.matched) {
    try {
      network.sendGame(outbox[0]);
      outbox.shift();
      sendFailed = false;
    } catch {
      sendFailed = true;
      break;
    }
  }
  renderStrips();
}

function startReconnectCountdown(seconds = 60) {
  stopReconnectCountdown();
  reconnectDeadline = Date.now() + seconds * 1000;
  reconnectTimer = setInterval(tickReconnect, 1000);
  tickReconnect();
}

function stopReconnectCountdown() {
  if (reconnectTimer) clearInterval(reconnectTimer);
  reconnectTimer = null;
  reconnectDeadline = null;
}

/**
 * The rule is that the opponent gets the countdown, so the button that claims
 * the win is drawn disabled until it is over. The countdown never awards the
 * game: the player decides, once it is theirs to decide.
 */
function tickReconnect() {
  if (Date.now() < reconnectDeadline) return renderTurnLine(turnParts, turnLine());
  stopReconnectCountdown();
  render();
}

/** The arena is where the bot plays every other ruleset. */
function playBotInstead() {
  window.location.assign(variant === 'canonical' ? gameUrl(window.location.href, 'bot') : variantHref(variant));
}

/** Both players read what they are about to play. A rail that waits says it only for a game with a name. */
function showVariantRules() {
  // The game everyone plays needs no name.
  const name = variant === DEFAULT_VARIANT ? null : variantName(variant);
  document.querySelector('#room-name').textContent = name ?? '';
  for (const element of document.querySelectorAll('[data-variant-rules]')) {
    element.hidden = !name && 'named' in element.dataset;
    element.querySelector('[data-variant-name]').textContent = name ?? 'How to play';
  }
  for (const text of document.querySelectorAll('[data-variant-text]')) text.textContent = description(variantRules(variant));
}

function startBotMatch() {
  stopNetwork();
  resetState('bot', WHITE);
  opponentLabel = 'Bot';
  showVariantRules();
  showMatch();
  askBot();
}

async function startOnlineSearch(gameId) {
  stopNetwork();
  resetState('online', WHITE);
  showVariantRules();
  const [link] = window.location.href.split('#');
  inviteUrl.value = link;
  drawInviteCode(link);
  opponentLabel = 'Opponent';
  if (matchClosed(gameId)) { showCard('expired'); return render(); }
  const saved = loadMatch(gameId);
  if (saved) {
    // The player is looking at their own game while the opponent is found.
    rejoining = true;
    humanColor = saved.color;
    adoptGame(saved.actions);
    clock = { ...createClock(saved.clock.mode), ...clockReport(saved.clock) };
  }
  showCard(saved ? null : 'waiting');
  render();
  if (!navigator.onLine) {
    searchStatus.textContent = 'You are offline. Matching starts when you are back.';
    return;
  }
  await connect(gameId);
}

async function connect(gameId) {
  try {
    const { joinMatchmaking, relayReach } = await import('./net.js');
    if (mode !== 'online' || matchEnded()) return;
    network = joinMatchmaking(gameId);
    network.onMatch(({ color }) => beginOnlineMatch(color));
    network.onRoomFull(showRoomFull);
    network.onGame(receivePeerAction);
    network.onChat(receiveChatMessage);
    network.onControl(receiveControl);
    network.onPeerStream(receivePeerStream);
    network.onOpponentLeave(onOpponentLeave);
    network.onError(tell);
    if (!disconnected) watchRelayReach(relayReach);
  } catch (error) {
    tell(`Could not start online play: ${error.message}`);
  }
}

function onOpponentLeave() {
  stopMicrophone();
  stopCamera();
  // A finished match has nothing left to claim or to come back to.
  if (matchEnded()) return render();
  // Nobody can move now, so nobody's clock may run: before this, a timed
  // game whose opponent dropped on your turn ended with you flagged.
  pauseClock();
  disconnected = true;
  expireOffers();
  rememberMatch();
  startReconnectCountdown();
  render();
  /*
   * p2p-core closes a pairing for good once its opponent leaves, so the way
   * back is to join the room again. Trystero keeps the old room for about
   * 100ms after leaving and would hand that dying one back; hence the wait.
   */
  network?.leave();
  network = null;
  rejoinTimer = setTimeout(() => connect(route.gameId), 1000);
}

function watchRelayReach(relayReach) {
  const startedAt = Date.now();
  // Enough grace for a normal connect before a dead pool is called dead.
  const grace = 6000;
  const paint = () => {
    const waited = Date.now() - startedAt;
    const stalled = relayReach().open === 0 && waited > grace;
    searchStatus.textContent = searchMessage(waited, stalled);
    searchPulse.hidden = stalled;
  };
  clearInterval(searchTimer);
  paint();
  searchTimer = setInterval(paint, 2500);
}

/**
 * The invite as a scannable code. Peer-to-peer usually means the other player
 * is in the same room on a phone, and copying a URL from a laptop to a phone is
 * the worst step in this flow. Built as SVG elements rather than markup — there
 * is no markup built from strings anywhere in this app, and the CSP carries
 * no unsafe-inline.
 */
function drawInviteCode(url) {
  const matrix = qrMatrix(url);
  inviteScan.hidden = !matrix;
  if (!matrix) return;
  const size = matrix.length;
  const quiet = 2;
  const span = size + quiet * 2;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${span} ${span}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  const ground = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  ground.setAttribute('width', String(span));
  ground.setAttribute('height', String(span));
  ground.setAttribute('fill', 'var(--qr-paper)');
  svg.append(ground);
  // One path of rectangles: 37 squared elements is a lot of DOM for a picture.
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  let commands = '';
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      if (matrix[row][column]) commands += `M${column + quiet} ${row + quiet}h1v1h-1z`;
    }
  }
  path.setAttribute('d', commands);
  path.setAttribute('fill', 'var(--qr-ink)');
  svg.append(path);
  inviteQr.replaceChildren(svg);
}

function showRoomFull() {
  rejoining = false;
  // Two strangers paired while we wait for our opponent: the claim still stands.
  if (disconnected) return;
  stopNetwork();
  showCard('expired');
  render();
}

function beginOnlineMatch(color) {
  clearInterval(searchTimer);
  stopReconnectCountdown();
  reviewPly = null;
  ending = null;
  takebackPending = false;
  drawOffered = false;
  resigning = false;
  note = '';
  selection = null;
  disconnected = false;
  rejoining = false;
  resumeHeard = false;
  outbox = [];
  const saved = loadMatch(route.gameId);
  if (saved) {
    // Colours were settled when the match began; a new pairing may swap them.
    humanColor = saved.color;
    adoptGame(saved.actions);
    clock = { ...createClock(saved.clock.mode), ...clockReport(saved.clock) };
    clockAgreed = true;
    try { network.sendControl({ kind: 'resume', match: saved }); } catch { /* They left again. */ }
  } else {
    humanColor = color;
    adoptGame([]);
    animatedPlies = 0;
    clock = createClock(matchClock);
    clockAgreed = color === WHITE;
    // White owns the clock choice; Black adopts whatever White announces.
    if (color === WHITE) {
      try { network.sendControl({ kind: 'clock', mode: clock.mode }); } catch { /* Untimed for both. */ }
    }
  }
  resumeClock();
  appendChatSeparator();
  watchConnectionQuality();
  showCard(null);
  render();
}

/** Puts a whole game on the board from its action keys. */
function adoptGame(keys) {
  ({ position, history, timeline } = replayActions(keys, variantRules(variant), seed));
  lastAction = history.at(-1)?.action ?? null;
  selection = null;
  animatedPlies = history.length;
}

/** The game as it stands, in the player's own list in the library. */
function keepGame() {
  // A reload goes on with an online match, so its entry follows from the match. Both seats may share a browser.
  if (mode === 'online' && !keeper.id) keeper.begin(`${route.gameId}-${humanColor}`);
  const other = mode === 'online' ? 'Opponent' : botDifficulty().replace(/^./, (letter) => letter.toUpperCase());
  const ended = ending ? { [WHITE]: 'b', [BLACK]: 'w' }[ending.loser] ?? 'd' : boardResult(position);
  keeper.keep({
    variant, seed, actions: chosenActions(history), result: ended,
    white: humanColor === WHITE ? 'You' : other, black: humanColor === BLACK ? 'You' : other,
  });
}

function rememberMatch() {
  if (!matchEnded()) keepGame();
  if (mode !== 'online' || matchEnded()) return;
  // Before pairing the board is empty while the saved match still waits.
  if (!history.length) { if (network?.matched) forgetMatch(route.gameId); return; }
  saveMatch(route.gameId, matchRecord({ color: humanColor, history, clock }));
}

/** The peer's record of an interrupted match, checked against ours. */
function receiveResume(payload) {
  const theirs = parseMatchRecord(payload);
  if (!theirs || resumeHeard || matchEnded()) return;
  resumeHeard = true;
  const fresh = !history.length;
  const mine = chosenActions(history);
  try {
    // An ended match is never kept, so nobody honest still holds one.
    if (fresh && getResult(replayActions(theirs.actions, variantRules(variant), seed).position)) throw new Error('The saved match is already over.');
    const agreed = fresh ? theirs.actions
      : theirs.color === humanColor ? null : reconcileActions(mine, theirs.actions, humanColor, variantRules(variant), seed);
    if (!agreed) throw new Error('The two saved boards do not match.');
    if (agreed !== mine) adoptGame(agreed);
    if (fresh) humanColor = opponent(theirs.color);
  } catch (error) {
    failMatch(error);
    return;
  }
  clock = fresh ? { ...createClock(theirs.clock.mode), ...clockReport(theirs.clock) }
    : adoptReport(clock, opponent(humanColor), theirs.clock);
  clockAgreed = true;
  resumeClock();
  if (getResult(position)) settleMatch();
  rememberMatch();
  render();
}

function sendChatMessage(event) {
  event.preventDefault();
  sendChatText(chatMessage.value);
}

function sendChatText(text) {
  if (!canTextChat()) return;
  try {
    const message = createChatMessage(text);
    network.sendChat(message);
    appendChatMessage(message.text, 'You');
    chatMessage.value = '';
  } catch (error) {
    chatMessage.setCustomValidity(error.message);
    chatMessage.reportValidity();
  }
}

function receiveChatMessage(payload) {
  try {
    const message = parseChatMessage(payload);
    appendChatMessage(message.text, 'Opponent');
    latestMessage = message.text;
    updateCommunicationUi();
  } catch {
    // Ignore malformed peer messages without interrupting the match.
  }
}

function canTextChat() {
  return chatAvailable() && !disconnected;
}

/**
 * There is nobody to talk to until a second player has actually arrived.
 * `mode` is already 'online' while the invite card is still up, so keying the
 * panel off mode alone made the chat button appear in the waiting room on any
 * render that happened to run there — a reload, or a click that redrew.
 */
function chatAvailable() {
  return mode === 'online' && Boolean(network?.matched);
}

function updateCommunicationUi() {
  matchChat.hidden = !chatAvailable();
  const ready = canTextChat();
  chatMessage.disabled = !ready;
  for (const button of [...quickChat.children, chatForm.querySelector('button')]) button.disabled = !ready;
  dockTalk.hidden = !chatAvailable();
  // On a phone the talk is closed, so the last thing said is on the button that opens it.
  setText(dockTalk, latestMessage || 'Talk');
  dockTalk.setAttribute('aria-label', latestMessage ? `Talk: ${latestMessage}` : 'Talk');
}

async function startMicrophone() {
  if (microphoneStream || microphoneStarting || disconnected || !network?.matched) return;
  if (!network.direct) { voiceStatus.textContent = 'Voice and video need a direct connection. This match has none, so use the chat.'; return; }
  microphoneStarting = true;
  await explainMedia('audio');
  try {
    microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    if (disconnected || mode !== 'online') return stopMicrophone();
    network.addStream(microphoneStream);
    voiceStatus.textContent = 'Audio is on.';
    setMediaButton(voiceToggle, true, 'Microphone');
  } catch (error) {
    voiceStatus.textContent = error.name === 'NotAllowedError'
      ? 'Microphone permission was not granted.' : 'Could not start the microphone.';
  } finally {
    microphoneStarting = false;
  }
}

function receivePeerStream(stream) {
  if (stream.getAudioTracks().length) {
    peerAudio.srcObject = stream;
    peerAudio.play().then(() => { hearOpponent.hidden = true; }).catch(() => {
      hearOpponent.hidden = false;
      voiceStatus.textContent = 'Tap “Hear audio” to listen.';
    });
  }
  if (stream.getVideoTracks().length) {
    peerVideo.srcObject = stream;
    videoStage.hidden = false;
    peerVideo.play().catch(() => {});
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      peerVideo.srcObject = null;
      videoStage.hidden = !cameraStream;
    }, { once: true });
  }
}

function toggleMicrophone() {
  if (microphoneStream) stopMicrophone();
  else startMicrophone();
}

async function toggleCamera() {
  if (cameraStream) return stopCamera();
  if (cameraStarting || disconnected || !network?.matched) return;
  if (!network.direct) { voiceStatus.textContent = 'Voice and video need a direct connection. This match has none, so use the chat.'; return; }
  cameraStarting = true;
  await explainMedia('video');
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
    if (disconnected || mode !== 'online') return stopCamera();
    localVideo.srcObject = cameraStream;
    videoStage.hidden = false;
    await localVideo.play().catch(() => {});
    network.addStream(cameraStream);
    setMediaButton(videoToggle, true, 'Camera');
    voiceStatus.textContent = 'Video is on.';
  } catch (error) {
    voiceStatus.textContent = error.name === 'NotAllowedError'
      ? 'Camera permission was not granted.' : 'Could not start the camera.';
  } finally {
    cameraStarting = false;
  }
}

function setMediaButton(button, enabled, label) {
  button.textContent = enabled ? `${label} on` : label;
  button.setAttribute('aria-pressed', String(enabled));
  renderOnAir();
}

/**
 * You should never have to wonder whether you are being seen or heard — and
 * the tab you are not looking at is exactly where that question comes up.
 */
function renderOnAir() {
  const state = { audio: Boolean(microphoneStream), video: Boolean(cameraStream) };
  const label = onAirLabel(state);
  onAir.hidden = !label;
  onAir.textContent = label ?? '';
  document.title = onAirTitle(pageTitle, state);
}

/**
 * The reason goes up before the browser prompt does, and stays up while the
 * prompt is open. Two frames is enough to paint it and well inside the
 * transient activation the gesture gives us.
 */
async function explainMedia(kind) {
  voiceStatus.textContent = MEDIA_REASONS[kind];
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

function stopMicrophone() {
  if (!microphoneStream) return;
  network?.removeStream(microphoneStream);
  microphoneStream.getTracks().forEach((track) => track.stop());
  microphoneStream = null;
  setMediaButton(voiceToggle, false, 'Microphone');
  voiceStatus.textContent = 'Audio is off.';
}

function stopCamera() {
  if (!cameraStream) return;
  network?.removeStream(cameraStream);
  cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  localVideo.srcObject = null;
  setMediaButton(videoToggle, false, 'Camera');
  videoStage.hidden = !peerVideo.srcObject;
  voiceStatus.textContent = 'Video is off.';
}

function appendChatMessage(text, author) {
  const row = document.createElement('p');
  row.className = `chat-message ${author === 'You' ? 'chat-own' : 'chat-peer'}`;
  const bubble = document.createElement('span');
  bubble.className = 'chat-bubble';
  bubble.textContent = text;
  const meta = document.createElement('span');
  meta.className = 'chat-meta';
  meta.textContent = `${author} · ${clockTime()}`;
  row.append(bubble, meta);
  chatLog.append(row);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function appendChatSeparator() {
  const row = document.createElement('p');
  row.className = 'chat-separator';
  row.textContent = `Match started · ${clockTime()}`;
  chatLog.append(row);
}

function clockTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** A question is about one moment in the game, and goes when that passes. */
function expireOffers(kind = null) {
  if (kind !== 'draw') { takebackPending = takebackAllowed = false; offers.delete('takeback'); }
  if (kind !== 'takeback') { drawOffered = false; offers.delete('draw'); }
}

/** The talk keeps a record of what was asked and answered; the asking itself is in the turn line. */
function appendChatEvent(text) {
  const row = document.createElement('p');
  row.className = 'chat-event';
  row.textContent = text;
  chatLog.append(row);
  chatLog.scrollTop = chatLog.scrollHeight;
}

function receivePeerAction(message) {
  if (mode !== 'online' || disconnected || getResult(position) || position.turn === humanColor) return;
  // A move played before they heard of the draw or the resignation: their board has it, so ours does too.
  const late = ending;
  if (late && !['draw', 'resign'].includes(late.reason)) return;
  try {
    const before = position;
    // The engine's own object for the action, not the peer's: the message
    // matched a legal action by key, so `"5"` would have passed for `5` and
    // then failed every `===` against a square from here on.
    const wanted = actionKey(message.action);
    const action = legalActions(before).find((candidate) => actionKey(candidate) === wanted);
    applyActionMessage(before, message);
    ({ position, history, timeline } = playOn({ position, history, timeline }, action, seed));
    lastAction = action;
    if (late) {
      // Mate was on their board first, and they keep it.
      if (getResult(position)) ending = null;
      return render();
    }
    selection = null;
    reviewPly = null;
    note = '';
    chargeClock(before.turn, message.clock);
    afterPly();
    announceOpponentAction();
    render();
  } catch (error) {
    if (!late) failMatch(error);
  }
}

function resetState(nextMode, color) {
  botRequest += 1;
  ({ position, history, timeline } = startGame(variantRules(variant)));
  humanColor = color;
  mode = nextMode;
  keeper.begin();
  selection = null;
  thinking = false;
  disconnected = false;
  rejoining = false;
  latestMessage = '';
  lastAction = null;
  botFailed = false;
  reviewPly = null;
  animatedPlies = 0;
  ending = null;
  offers = new Set();
  takebackPending = false;
  drawOffered = false;
  resigning = false;
  refused = false;
  note = '';
  clock = createClock(nextMode === 'online' ? matchClock : 'untimed');
  clockSince = null;
  stopClockTicking();
  cursor = 0;
  pendingFile = null;
  announcement.textContent = '';
  closeSheet();
  stopMicrophone();
  stopCamera();
  worker.terminate();
  worker = createWorker();
  showCard(null);
  outbox = [];
  sendFailed = false;
  stopReconnectCountdown();
  matchChat.hidden = true;
  chatLog.replaceChildren();
  chatMessage.value = '';
  peerAudio.srcObject = null;
  peerVideo.srcObject = null;
  localVideo.srcObject = null;
  videoStage.hidden = true;
}

function startNewGame() {
  if (mode === 'online') return startRematch();
  window.location.assign(gameUrl(window.location.href, mode ?? 'bot', createGameId(), variant));
}

/** Both presses lead to the same new room. Whoever has not pressed yet is told. */
function startRematch() {
  const next = `${gameUrl(window.location.href, 'online', rematchId(route.gameId), variant, clock.mode)}#rematch`;
  if (!network?.matched) return window.location.assign(next);
  try { network.sendControl({ kind: 'rematch' }); } catch { /* They left already. */ }
  // Leaving at once would close the link before the message is out.
  setTimeout(() => window.location.assign(next), 200);
}

async function copyInviteLink() {
  try {
    await navigator.clipboard.writeText(inviteUrl.value);
    flashLabel(copyInvite, 'Copied', 'Copy');
  } catch {
    inviteUrl.select();
    flashLabel(copyInvite, 'Select link', 'Copy');
  }
}

/** Says what a button just did, then gives the button its name back. */
function flashLabel(button, text, label) {
  button.textContent = text;
  setTimeout(() => { button.textContent = label; }, 2000);
}

function showMatch() {
  showCard(null);
  resumeClock();
  render();
}

function stopNetwork() {
  clearInterval(connectionTimer);
  clearInterval(searchTimer);
  searchTimer = null;
  clearTimeout(rejoinTimer);
  stopReconnectCountdown();
  stopClockTicking();
  stopMicrophone();
  stopCamera();
  network?.leave();
  network = null;
}

function createWorker() {
  const next = new Worker('./src/bot-worker.js', { type: 'module', name: 'says-ready' });
  next.addEventListener('message', pace.hold(onBotMessage, onBotReady));
  next.addEventListener('error', () => {
    thinking = false;
    botFailed = true;
    render();
  });
  return next;
}

function onBoardKey(event) {
  // A click leaves focus on the square itself, so adopt it as the cursor and
  // let that button's own activation handle Enter rather than doubling up.
  const focused = event.target.closest?.('.square');
  if (focused) cursor = Number(focused.dataset.visual);
  if (event.key === '?') {
    shortcutsDialog.showModal();
    event.preventDefault();
    return;
  }
  if (isCursorKey(event.key)) {
    setKeyboardActive(true);
    cursor = moveCursor(cursor, event.key);
    pendingFile = null;
    event.preventDefault();
    // Keep focus and cursor together, so the next Enter acts where the ring is.
    if (focused) board.focus();
    render();
    return;
  }
  if (event.key === 'Enter' || event.key === ' ') {
    if (focused) return;
    setKeyboardActive(true);
    event.preventDefault();
    onSquare(squareAtCursor());
    return;
  }
  if (event.key === 'Escape') {
    setKeyboardActive(true);
    pendingFile = null;
    selection = null;
    render();
    return;
  }
  const entry = readEntry(pendingFile, event.key);
  const handled = entry.pending !== null || entry.square !== null || entry.reserve !== null;
  if (!handled && pendingFile === null) return;
  setKeyboardActive(true);
  pendingFile = entry.pending;
  if (entry.square !== null) cursor = visualOf(entry.square);
  if (entry.reserve !== null) return selectBank(BANK_PIECES[entry.reserve]);
  event.preventDefault();
  render();
}

function setKeyboardActive(active) {
  if (keyboardActive === active) return;
  keyboardActive = active;
  render();
}

/** The cursor lives in visual space; this is the same flip a click uses. */
function visualOf(square) {
  return humanColor === WHITE ? square : 15 - square;
}

function squareAtCursor() {
  return visualOf(cursor);
}

function announce(text) {
  announcement.textContent = text;
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => { announcement.textContent = ''; }, 6000);
}

/** News that has no moment of its own: seen in the turn line, and read out. */
function tell(text) {
  note = text;
  announce(text);
  render();
}

/** Only the opponent's turn is announced: you know what you just played. */
function announceOpponentAction() {
  const entry = history.at(-1);
  if (!entry) return;
  // The turn line is live too, and it says how the game ended.
  if (getResult(position)) return announce(`${entry.sentence}.`);
  if (isInCheck(position, humanColor)) {
    const attacker = attackersOf(position, kingSquare(position, humanColor), opponent(humanColor))[0];
    const from = attacker === undefined ? ''
      : ` from the ${position.board[attacker].piece} on ${squareName(attacker)}`;
    announce(`${entry.sentence}. Your king is in check${from}.`);
    return;
  }
  announce(`${entry.sentence}.${position.turn === humanColor ? ' Your turn.' : ''}`);
}

function onSquare(square) {
  if (!canHumanAct()) return;
  if (placingKing()) {
    const action = setupActionAt(position, square);
    if (action) play(action);
    return;
  }
  note = '';
  const chosen = actionAt(position, selection, square);
  if (chosen) return play(chosen);
  refused = refusedDrops(position, selection).has(square);
  if (refused) return render();
  const occupant = position.board[square];
  selection = occupant?.owner === humanColor ? boardSelection(square) : null;
  render();
}

function selectBank(piece) {
  if (!canHumanAct() || placingKing()) return;
  refused = false;
  note = '';
  selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
  render();
}

/**
 * Nobody is on move once the match has ended, however it ended. Checking only
 * getResult left the on-move marker lit after a resignation, a draw or a lost
 * opponent — invisible while the marker was a still dot, wrong as soon as it
 * started pulsing.
 */
/** Finished for good, as opposed to waiting for an opponent to come back. */
function matchEnded(result = getResult(position)) {
  return Boolean(result) || Boolean(ending);
}

function matchOver(result = getResult(position)) {
  return matchEnded(result) || disconnected || rejoining;
}

/**
 * The one way a match ends off the board. The first ending stands: a flag, an
 * accepted draw or a claim that arrives later returns false and changes nothing.
 */
function endMatch(next) {
  if (matchEnded()) return false;
  pauseClock();
  if (next.reason === 'time') clock = { ...clock, [next.loser]: 0 };
  ending = next;
  settleMatch();
  render();
  return true;
}

/** Everything that must stop with the match, whether the board ended it or not. */
function settleMatch() {
  clockSince = null;
  stopClockTicking();
  expireOffers();
  selection = null;
  reviewPly = null;
  resigning = false;
  if (thinking) cancelBot();
  if (disconnected) stopNetwork();
  if (mode === 'online') closeMatch(route.gameId);
  keepGame();
}

/** A peer that breaks the rules ends the match with nobody losing it. */
function failMatch(error) {
  endMatch({ reason: 'fault', loser: null, detail: error.message });
}

/** A ply was just added: a take-back offer was about the board before it. */
function afterPly() {
  expireOffers('takeback');
  if (getResult(position)) settleMatch();
  else rememberMatch();
}

/** The worker cannot be interrupted, so the search is ended by replacing it. */
function cancelBot() {
  botRequest += 1;
  thinking = false;
  worker.terminate();
  worker = createWorker();
}

function placingKing() {
  return settingKings(position);
}

function canHumanAct() {
  return !thinking && !matchOver() && !takebackAllowed && reviewPly === null && position.turn === humanColor;
}

function displayedPosition() {
  return reviewPly === null ? position : timeline[reviewPly];
}

/** From the last action back. Where the rail is a sheet, its step buttons come with it. */
function review() {
  goToPly(history.length - 1);
  if (sheetQuery.matches) openSheet('moves');
}

function goToPly(ply) {
  reviewPly = ply === null || ply >= history.length ? null : Math.max(0, ply);
  selection = null;
  render();
}

function stepReview(delta) {
  goToPly((reviewPly ?? history.length) + delta);
}

function undoTurn() {
  if (mode === 'online') return requestTakeback();
  takeBack(humanColor);
}

/** Walks the board back to that player's turn: against the bot, a full turn. */
function takeBack(player) {
  const taken = pliesToUndo(history, timeline, player);
  if (!taken) return;
  history = history.slice(0, history.length - taken);
  timeline = timeline.slice(0, timeline.length - taken);
  position = timeline[timeline.length - 1];
  lastAction = history.at(-1)?.action ?? null;
  selection = null;
  reviewPly = null;
  botFailed = false;
  note = '';
  expireOffers('takeback');
  // Any reply already in flight from the worker no longer applies — and the
  // worker itself is still searching the position we just left, so the next
  // request would queue behind it. Start clean.
  if (mode === 'bot') cancelBot();
  rememberMatch();
  // The side now on move starts its clock from here; nothing is refunded.
  if (clockSince !== null) clockSince = Date.now();
  render();
}

function requestTakeback() {
  if (takebackPending || takebackAllowed || offers.has('takeback') || matchOver() || !network?.matched || !pliesToUndo(history, timeline, humanColor)) return;
  takebackPending = true;
  try {
    network.sendControl({ kind: 'takeback-request', ply: history.length });
    note = '';
    appendChatEvent('You asked to undo');
  } catch {
    takebackPending = false;
  }
  render();
}

function offerDraw() {
  if (drawOffered || matchOver() || !network?.matched) return;
  // Both want it: that is an agreement, not a second offer.
  if (offers.has('draw')) return agreeToDraw();
  drawOffered = true;
  try {
    network.sendControl({ kind: 'draw-offer' });
    note = '';
    appendChatEvent('You offered a draw');
  } catch {
    drawOffered = false;
  }
  render();
}

/** Takes the opponent's standing offer and tells them. */
function agreeToDraw() {
  if (acceptDraw()) network.sendControl({ kind: 'draw-accept' });
}

function acceptDraw() {
  if (!endMatch({ reason: 'draw', loser: null })) return false;
  appendChatEvent('Draw agreed');
  return true;
}

function receiveControl(payload) {
  if (payload?.kind === 'resume') return receiveResume(payload.match);
  if (payload?.kind === 'rematch') {
    rematchAsked = matchEnded();
    render();
    return;
  }
  if (payload?.kind === 'clock') {
    // White sets it once, before anyone moves. Later it would refill a clock.
    if (clockAgreed || history.length) return;
    clockAgreed = true;
    clock = createClock(payload.mode);
    resumeClock();
    renderClocks();
    return;
  }
  if (payload?.kind === 'draw-offer') {
    if (matchOver()) return;
    // The two offers crossed, so each side accepts the other's.
    if (drawOffered) { acceptDraw(); return; }
    offers.add('draw');
    appendChatEvent('Opponent offers a draw');
    render();
    return;
  }
  if (payload?.kind === 'draw-accept' && drawOffered) { acceptDraw(); return; }
  if (payload?.kind === 'draw-accept' && ending?.reason === 'resign' && ending.loser === humanColor) {
    // They took our draw before our resignation reached them, and their screen says so.
    ending = { reason: 'draw', loser: null };
    keepGame();
    render();
    return;
  }
  if (payload?.kind === 'draw-decline' && drawOffered) {
    drawOffered = false;
    note = 'They declined the draw.';
    appendChatEvent('They declined the draw');
    render();
    return;
  }
  if (payload?.kind === 'flag') {
    if (!isTimed(clock) || matchOver()) return;
    // Their own flag is theirs to call. A claim that *we* flagged is checked
    // against our own clock, which is the authority on our time.
    const side = payload.side === humanColor ? humanColor : opponent(humanColor);
    if (side === humanColor) {
      const spent = clockSince === null || position.turn !== humanColor ? 0 : (Date.now() - clockSince) / 1000;
      if (clock[humanColor] - spent > SYNC_TOLERANCE) return;
    }
    declareFlag(side);
    return;
  }
  if (payload?.kind === 'resign') {
    // Both gave up at once: ours had not reached them, or they could not have resigned. Neither has won.
    if (ending?.reason === 'resign' && ending.loser === humanColor) {
      ending = { reason: 'draw', loser: null, both: true };
      keepGame();
      appendChatEvent('Opponent resigned');
      render();
      return;
    }
    if (endMatch({ reason: 'resign', loser: opponent(humanColor) })) appendChatEvent('Opponent resigned');
    return;
  }
  if (payload?.kind === 'takeback-request') {
    const asker = opponent(humanColor);
    // Asked about a board that is no longer this one: a move crossed it.
    if (matchOver() || (payload.ply !== undefined && payload.ply !== history.length) ||
        !pliesToUndo(history, timeline, asker)) {
      if (network?.matched) network.sendControl({ kind: 'takeback-decline' });
      return;
    }
    // Both asked at once. One question stands, White's: answering both would undo twice.
    if (takebackPending && humanColor === WHITE) return;
    takebackPending = false;
    offers.add('takeback');
    appendChatEvent('Opponent asks to undo');
    render();
    return;
  }
  /*
   * The asker may have moved while the answer travelled. So the asker acts
   * first and confirms; their move arriving instead cancels the take-back.
   */
  if (payload?.kind === 'takeback-done' && takebackAllowed) { takeBack(opponent(humanColor)); return; }
  if (payload?.kind === 'takeback-allow' && takebackPending) {
    takeBack(humanColor);
    network.sendControl({ kind: 'takeback-done' });
    note = 'They allowed the undo.';
    appendChatEvent('They allowed the undo');
    render();
    return;
  }
  if (payload?.kind === 'takeback-decline' && takebackPending) {
    takebackPending = false;
    note = 'They declined the undo.';
    appendChatEvent('They declined the undo');
    render();
  }
}

/** Answers the opponent's question and puts it away. */
function answer(kind, accepted) {
  offers.delete(kind);
  if (kind === 'draw' && accepted) return agreeToDraw();
  if (kind === 'draw') {
    network.sendControl({ kind: 'draw-decline' });
    appendChatEvent('You declined the draw');
  } else {
    network.sendControl({ kind: accepted ? 'takeback-allow' : 'takeback-decline' });
    takebackAllowed = accepted;
    appendChatEvent(accepted ? 'You allowed the undo' : 'You declined the undo');
  }
  render();
}

function resign() {
  if (!history.length || !endMatch({ reason: 'resign', loser: humanColor })) return;
  if (mode === 'online' && network?.matched) {
    try { network.sendControl({ kind: 'resign' }); } catch { /* Nothing left to tell them. */ }
    appendChatEvent('You resigned');
  }
}

/** How the match ended, for the copied record. */
function outcomeText() {
  if (ending?.loser) return `${colorName(opponent(ending.loser))} wins`;
  return ending ? 'Draw' : resultLabel(getResult(position)) || 'In progress';
}

async function copyGameText() {
  if (!history.length) return;
  const text = gameRecord({ variant: variantName(variant), result: outcomeText(), history });
  try {
    await navigator.clipboard.writeText(text);
    flashLabel(copyGame, 'Copied', 'Copy moves');
  } catch {
    flashLabel(copyGame, 'Copy failed', 'Copy moves');
  }
}

function play(action) {
  // The flag is polled four times a second; a move cannot slip in after zero.
  if (isTimed(clock) && clockSince !== null && clock[humanColor] <= (Date.now() - clockSince) / 1000) {
    flagSide(humanColor);
    return;
  }
  const message = mode === 'online' ? makeActionMessage(position, action) : null;
  commit(action);
  // Built before the move so an illegal one throws before anything changes;
  // the clocks are read after it, because that is the account the peer adopts.
  if (message) sendGameMessage({ ...message, clock: clockReport(clock) });
  render();
  askBot();
}

/** Applies an action and records it, so history and position never diverge. */
function commit(action) {
  const before = position;
  const mover = before.turn;
  const captured = action.type === 'move' && Boolean(before.board[action.to]);
  ({ position, history, timeline } = playOn({ position, history, timeline }, action, seed));
  lastAction = action;
  selection = null;
  refused = false;
  note = '';
  reviewPly = null;
  chargeClock(mover);
  afterPly();
  playCue(action, captured);
}

function playCue(action, captured) {
  if (captured) soundBoard.play('capture');
  else if (action.type === 'drop') soundBoard.play('deploy');
  else soundBoard.play('move');
  soundBoard.vibrate();
  if (isInCheck(position, position.turn)) soundBoard.play('check');
}

/**
 * One clock, kept by two players. Whoever just moved is charged for the time
 * since the clock last changed hands, on both screens — and the mover's move
 * carries its own account of its clock, which the receiver adopts within
 * `SYNC_TOLERANCE`. Without the report the receiver's view of the mover ran
 * behind by one network trip per move; without the tolerance the mover could
 * report anything. Before this, the receiving side charged nobody at all: each
 * player's own clock paid for both sides' thinking, and the opponent's clock
 * on screen jumped back up on every move.
 *
 * The clock runs from the first king placement — both placements are timed,
 * on both screens — and stops only when the match is over.
 */
function chargeClock(mover, report = null) {
  if (!isTimed(clock)) return;
  if (clockSince !== null) clock = spend(clock, mover, Date.now() - clockSince);
  // In Double time a player acts twice; the increment is for the turn.
  if (position.turn !== mover) clock = addIncrement(clock, mover);
  clock = adoptReport(clock, mover, report);
  clockSince = getResult(position) ? null : Date.now();
  renderClocks();
}

/** Banks the time spent on the current turn and stops both clocks. */
function pauseClock() {
  if (isTimed(clock) && clockSince !== null) clock = spend(clock, position.turn, Date.now() - clockSince);
  clockSince = null;
}

function resumeClock() {
  clockSince = isTimed(clock) && !getResult(position) ? Date.now() : null;
  startClockTicking();
}

function startClockTicking() {
  stopClockTicking();
  if (!isTimed(clock)) return;
  clockTimer = setInterval(() => {
    if (clockSince === null) return;
    const running = position.turn;
    const left = clock[running] - (Date.now() - clockSince) / 1000;
    // Your own flag is yours to call, at once. The opponent's clock on this
    // screen runs a network trip behind theirs, so their own screen calls it
    // first and tells us; calling it here after the tolerance is the fallback
    // for a peer that never does.
    const grace = mode === 'online' && running !== humanColor ? SYNC_TOLERANCE : 0;
    if (left <= -grace) {
      flagSide(running);
      return;
    }
    renderClocks();
  }, 250);
}

/** The match ends on time for `side`, however we learned it. */
function declareFlag(side) {
  return endMatch({ reason: 'time', loser: side });
}

/** Calls a flag seen on this screen, and tells the other one. */
function flagSide(running) {
  if (!declareFlag(running) || mode !== 'online' || !network?.matched) return;
  try { network.sendControl({ kind: 'flag', side: running }); } catch { /* They will call it themselves. */ }
}

function stopClockTicking() {
  if (clockTimer) clearInterval(clockTimer);
  clockTimer = null;
}

function renderClocks() {
  const timed = isTimed(clock);
  humanClock.hidden = !timed;
  opponentClock.hidden = !timed;
  if (!timed) return;
  const enemy = opponent(humanColor);
  const running = clockSince === null ? null : position.turn;
  for (const [element, owner] of [[humanClock, humanColor], [opponentClock, enemy]]) {
    const spent = running === owner ? (Date.now() - clockSince) / 1000 : 0;
    const left = Math.max(0, clock[owner] - spent);
    element.textContent = formatClock(left);
    const low = running === owner && isLow(left);
    element.toggleAttribute('data-on', running === owner);
    element.toggleAttribute('data-low', low);
    if (owner === humanColor && low !== lowTime) {
      lowTime = low;
      renderTurnLine(turnParts, turnLine());
    }
  }
}

/** Whenever the bot is to act: a turn can be two actions, and Black can be the one who starts. */
function askBot() {
  if (mode === 'bot' && !getResult(position) && position.turn !== humanColor) requestBotMove();
}

function requestBotMove() {
  thinking = true;
  botFailed = false;
  const request = ++botRequest;
  render();
  // The worker keeps slower devices fluid even at the deeper setting.
  pace.asked();
  worker.postMessage({ ...botSearch(botDifficulty(), timeline), request });
}

/** Only the words change: the engine may finish loading under a finger. */
function onBotReady() {
  if (!botLoading) return;
  botLoading = false;
  if (mode !== 'bot') return;
  renderStrips();
  renderTurnLine(turnParts, turnLine());
}

function onBotMessage({ data }) {
  if (!thinking || data.request !== botRequest) return;
  if (data.error) {
    thinking = false;
    botFailed = true;
    render();
    return;
  }
  if (data.action && position.turn !== humanColor) {
    commit(data.action);
    announceOpponentAction();
  }
  thinking = false;
  render();
  if (data.action) askBot();
}

function render() {
  trainingPanel.hidden = mode !== 'bot';
  if (mode === 'bot' && displayedPosition() !== analyzedPosition) {
    analyzedPosition = displayedPosition();
    trainingAnalysis.refresh();
  } else if (mode !== 'bot' && analyzedPosition !== null) {
    analyzedPosition = null;
    trainingAnalysis.refresh();
  }
  const choosingKing = placingKing() && canHumanAct();
  const targets = choosingKing ? setupDestinations(position) : destinations(position, selection);
  const result = getResult(position);
  const shown = displayedPosition();
  const shownAction = reviewPly === null ? lastAction : history[reviewPly - 1]?.action ?? null;
  const last = actionHighlights(shownAction);
  setBoardOrientation(board, humanColor);
  // Nothing to undo, resign or read while a match is still being set up.
  matchRail.hidden = dock.hidden = glance.hidden = !networkCard.hidden;
  table.toggleAttribute('data-dead', disconnected || rejoining || botFailed);
  board.classList.toggle('keyboard-active', keyboardActive);
  if (keyboardActive) board.setAttribute('aria-activedescendant', `square-${cursor}`);
  else board.removeAttribute('aria-activedescendant');
  const checked = checkedSquares(shown);
  renderBoard(board, shown, {
    selected: selection?.type === 'board' ? selection.square : null, targets,
    refused: canHumanAct() ? refusedDrops(position, selection) : new Set(),
    placements: choosingKing ? targets : new Set(), last, checked,
    cursor: keyboardActive ? squareAtCursor() : null,
    dragging: carry.dragged?.square, disabled: !canHumanAct(),
    mate: result?.reason === 'checkmate' && reviewPly === null ? kingSquare(shown, shown.turn) : undefined,
  });
  for (const button of board.querySelectorAll('.square')) button.dataset.name = squareName(Number(button.dataset.square));
  animateLastAction(shownAction, shown);
  renderBank(opponentBank, opponent(humanColor), false, shown);
  renderBank(humanBank, humanColor, true, shown);
  renderStrips();
  renderTurnLine(turnParts, turnLine());
  renderMoves();
  renderControls();
  renderClocks();
  updateCommunicationUi();
  carry.refresh();
}

/** The switch is on while any sound is. */
function changeSound(change) {
  sound = setSoundSettings({ ...sound, ...change });
  soundAll.checked = SOUND_CUES.some((cue) => sound[cue]);
  for (const input of soundDialog.querySelectorAll('[data-cue]')) input.checked = sound[input.dataset.cue];
}

function turnLine() {
  if (!cardStates.waiting.hidden && isRematch) return { tone: 'calm', title: 'Waiting for your opponent', more: 'The match starts when they press Rematch too.' };
  if (!cardStates.waiting.hidden) return { tone: 'calm', title: 'Send this link', more: 'The match starts when they open it or scan the code.' };
  if (!cardStates.expired.hidden) return { tone: 'calm', title: 'This game is no longer open', more: 'The link was already used, or it expired.' };
  const ended = outcomeSummary({ position, timeline, history, humanColor, ending });
  const asked = ended ? null : question();
  if (asked) return asked;
  if (reviewPly !== null) {
    return {
      tone: 'calm', title: `Turn ${moveCount(history.slice(0, Math.max(1, reviewPly)))} of ${moveCount(history)}`, more: 'Looking back.',
      actions: [{ label: 'Back to the game', run: () => goToPly(null) }],
    };
  }
  if (ended) {
    return {
      tone: 'end', title: ended.title, more: rematchAsked ? 'Your opponent wants a rematch.' : ended.detail,
      actions: [{ label: mode === 'online' ? 'Rematch' : 'Play again', primary: true, run: startNewGame }],
    };
  }
  const words = turnWords({ position, history, timeline }, { me: humanColor, selection, refused, bot: mode === 'bot', loading: botLoading });
  if (words.tone === 'alert' || selection) return words;
  const waiting = drawOffered ? 'Draw offered. Waiting for an answer.'
    : takebackPending ? 'Undo asked. Waiting for an answer.' : '';
  return { ...words, more: waiting || note || (lowTime && 'Under 30 seconds') || words.more };
}

/** What has to be settled before the game goes on, or while it does. */
function question() {
  if (botFailed) {
    return {
      tone: 'ask', title: 'The bot stopped', more: 'Your game is safe. Nothing was lost.',
      actions: [{ label: 'Try again', primary: true, run: () => { cancelBot(); requestBotMove(); } }],
    };
  }
  if (resigning) {
    return {
      tone: 'ask', title: 'Resign this game?', more: '',
      actions: [{ label: 'Keep playing', run: () => { resigning = false; render(); } }, { label: 'Resign', primary: true, run: resign }],
    };
  }
  if (rejoining) return { tone: 'calm', title: 'Rejoining your match', more: note || 'Your board is saved. Waiting for your opponent.' };
  if (mode === 'online' && !navigator.onLine) return { tone: 'alert', title: 'You are offline', more: 'Your move is sent when you are back.' };
  if (disconnected) {
    const claim = { label: 'Claim the win', run: () => endMatch({ reason: 'left', loser: opponent(humanColor) }) };
    if (reconnectDeadline === null) return { tone: 'ask', title: 'You can claim the win', more: 'They did not come back in time.', actions: [{ ...claim, primary: true }] };
    return {
      tone: 'ask', title: 'Opponent is away', quiet: true, actions: [{ ...claim, disabled: true }],
      more: `They have ${formatClock(Math.ceil((reconnectDeadline - Date.now()) / 1000))} to come back`,
    };
  }
  if (offers.has('draw')) {
    return {
      tone: 'ask', title: 'Opponent offers a draw', more: 'The game goes on until you answer.',
      actions: [{ label: 'Decline', run: () => answer('draw', false) }, { label: 'Accept', primary: true, run: () => answer('draw', true) }],
    };
  }
  if (offers.has('takeback')) {
    return {
      tone: 'ask', title: 'Opponent asks to undo', more: 'Their last turn would be undone.',
      actions: [{ label: 'Decline', run: () => answer('takeback', false) }, { label: 'Allow', primary: true, run: () => answer('takeback', true) }],
    };
  }
  return null;
}

function renderStrips() {
  const enemy = opponent(humanColor), link = linkState(), level = botDifficulty();
  setText(opponentName, opponentLabel);
  const waiting = !networkCard.hidden;
  setText(opponentStatus, waiting ? 'Not here yet' : mode === 'online' ? link : botFailed ? 'Stopped' : botLoading ? 'Loading…' : level[0].toUpperCase() + level.slice(1));
  if (waiting) delete opponentStatus.dataset.link;
  else if (mode === 'online') opponentStatus.dataset.link = link === 'Connected' ? 'ok' : 'lost';
  setText(humanStatus, colorName(humanColor));
  opponentBank.setAttribute('aria-label', `${colorName(enemy)} reserve`);
  humanBank.setAttribute('aria-label', 'Your reserve');
  const marks = reviewPly === null && !matchOver() ? pipMarks({ position, history, timeline }) : {};
  renderPips(humanPips, marks[humanColor]);
  renderPips(opponentPips, marks[enemy]);
}

function renderMoves() {
  const shownPly = reviewPly ?? history.length;
  movesBody.replaceChildren(...moveRows(history, (entries) => moveCell(entries, shownPly, goToPly)));
  recentMoves.replaceChildren(...moveRows(history, plainCell));
  scrollToCurrent(movesBody);
  recentMoves.scrollTop = recentMoves.scrollHeight;
  moveFirst.disabled = moveBack.disabled = shownPly === 0;
  moveForward.disabled = moveLast.disabled = reviewPly === null;
}

/** What can be asked for now, in the rail and in the dock. */
function renderControls() {
  const online = mode === 'online', over = matchEnded();
  const canUndo = !disconnected && !rejoining && !ending && !takebackPending && !takebackAllowed && !offers.has('takeback') && !(online && over) &&
    pliesToUndo(history, timeline, humanColor) > 0;
  undoButton.disabled = dockUndo.disabled = !canUndo;
  setText(undoButton, online ? 'Ask to undo' : 'Undo');
  undoButton.hidden = over && !canUndo;
  dockUndo.hidden = online || over;
  offerDrawButton.hidden = !online || over;
  offerDrawButton.disabled = !canTextChat() || drawOffered;
  resignButton.hidden = over;
  resignButton.disabled = !history.length || resigning || rejoining;
  reviewButton.hidden = dockReview.hidden = !over || !history.length;
  copyGame.disabled = !history.length;
  // Only after the match: a link out of a live one would leave the opponent.
  document.querySelector('#your-games').hidden = !matchEnded();
  setText(dockMore, over ? 'Moves' : 'More');
  botLevel.hidden = swapSideButton.hidden = pauseSwitch.parentElement.hidden = online;
  setText(swapSideButton, humanColor === WHITE ? 'Play Black' : 'Play White');
}

/**
 * A reserve never holds two of the same piece, so the three slots keep fixed
 * positions and a missing piece leaves a dashed gap instead of closing up.
 */
function renderBank(container, owner, interactive, shown) {
  const held = shown.banks[owner];
  renderReserve(container, held, owner, {
    interactive,
    selected: selection?.type === 'bank' ? selection.piece : null,
    dragging: carry.dragged?.piece,
    disabled: !interactive || !canHumanAct() || placingKing(),
    isDisabled: (piece) => !legalActions(position).some((action) => action.type === 'drop' && action.piece === piece),
    onSelect: selectBank, onPointerDown: (event, piece) => carry.pickUp(event, bankSelection(piece)),
  });
  const kept = reviewPly === null && keptCapture(history, timeline);
  if (kept && kept.mover === owner) container.querySelector(`[data-piece="${kept.piece}"]`)?.classList.add('joined');
}

/**
 * Guarded twice, because a render happens for many reasons other than a
 * move: only on the live board, and only when the history actually grew.
 */
function animateLastAction(last, shown) {
  const grew = history.length > animatedPlies;
  animatedPlies = history.length;
  if (!grew || reviewPly !== null) return;
  animateAction(board, {
    action: last, before: timeline[history.length - 1], after: shown, carried: carry.holding,
    banks: { [humanColor]: humanBank, [opponent(humanColor)]: opponentBank },
  });
}
