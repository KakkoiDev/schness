import { botRequest as botSearch } from './arena.js';
import {
  BANK_PIECES, WHITE,
  actionKey, attackersOf, getResult, isInCheck, kingSquare,
  legalActions, opponent,
} from './rules.js';
import { colorName, squareName } from './notation.js';
import { capturedInto, gameRecord, keptCapture, moveCount, pairMoves, pliesToUndo } from './history.js';
import { isCursorKey, moveCursor, readEntry } from './keyboard.js';
import { refusedDrops, actionAt, bankSelection, boardSelection, destinations, setupActionAt, setupDestinations } from './interaction.js';
import { resultLabel } from './watch.js';
import { applyActionMessage, makeActionMessage, outcomeSummary } from './game-message.js';
import { chosenActions, forgetMatch, loadMatch, matchRecord, parseMatchRecord, playOn, reconcileActions, replayActions, saveMatch, startGame } from './match.js';
import { createGameId, gameRoute, gameUrl, matchSeed } from './navigation.js';
import { variantHref } from './variant-catalog.js';
import { VARIANT_LABELS, description, variantRules } from './variants.js';
import { createChatMessage, parseChatMessage } from './chat.js';
import {
  MEDIA_REASONS, connectionSummary, nextDegradation, onAirLabel, onAirTitle,
} from './communication.js';
import { searchMessage } from './matchmaking.js';
import { actionHighlights, checkedSquares, createBoard, pieceElement, renderBoard, renderReserve, setBoardOrientation } from './board-ui.js';
import { createCarry } from './carry.js';
import { pipLabel, pipMarks, turnWords } from './turn-line.js';
import {
  botDifficulty, clockMode, setBotDifficulty,
  setSoundSettings, soundSettings,
} from './settings.js';
import {
  SYNC_TOLERANCE, addIncrement, adoptReport, clockReport, createClock, formatClock, isLow, isTimed, spend,
} from './clock.js';
import { createSoundBoard } from './sound.js';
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
const turnCard = document.querySelector('#turn-card');
const turnTitle = document.querySelector('#turn-title');
const turnDetail = document.querySelector('#turn-detail');
const turnActions = document.querySelector('#turn-actions');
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
const seed = route ? matchSeed(route.gameId) : 0;
// Where the rail has no room beside the table, it is a sheet behind the dock.
const sheetQuery = window.matchMedia('(max-width: 899px), (max-height: 520px)');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let { position } = startGame(variantRules(variant));
let humanColor = WHITE;
let mode = null;
let selection = null;
let thinking = false;
let botRequest = 0;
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
let resigning = false;
let refused = false;
// One line of news for the player, until they or the opponent act.
let note = '';
let lowTime = false;
let clock = createClock(clockMode());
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
  requestBotMove();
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
soundDialog.querySelectorAll('[data-cue]').forEach((input) => {
  input.checked = sound[input.dataset.cue] === true;
  input.addEventListener('change', () => {
    sound = setSoundSettings({ ...sound, [input.dataset.cue]: input.checked });
    // Play the cue back so the switch is self-explanatory, and it is a gesture.
    if (input.checked && input.dataset.cue !== 'haptics') soundBoard.play(input.dataset.cue);
  });
});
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
newOnline.addEventListener('click', () => window.location.assign(gameUrl(window.location.href, 'online', createGameId(), variant)));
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
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
if (route?.mode === 'bot') startBotMatch();
else if (route?.mode === 'online') startOnlineSearch(route.gameId);
else window.location.replace('./');

function showCard(state) {
  for (const [name, element] of Object.entries(cardStates)) element.hidden = name !== state;
  networkCard.hidden = state === null;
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
    if (mode === 'online' && !network && !matchOver()) { startOnlineSearch(route.gameId); return; }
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
  if (Date.now() < reconnectDeadline) return renderTurnLine();
  stopReconnectCountdown();
  render();
}

/** The arena is where the bot plays every other ruleset. */
function playBotInstead() {
  window.location.assign(variant === 'canonical' ? gameUrl(window.location.href, 'bot') : variantHref(variant));
}

/** Both players read what they are about to play: on the waiting card, then beside the board. */
function showVariantRules() {
  document.querySelector('#room-name').textContent = VARIANT_LABELS[variant];
  for (const element of document.querySelectorAll('[data-variant-rules]')) {
    element.hidden = false;
    element.querySelector('[data-variant-name]').textContent = VARIANT_LABELS[variant];
  }
  for (const text of document.querySelectorAll('[data-variant-text]')) text.textContent = description(variantRules(variant));
}

function startBotMatch() {
  stopNetwork();
  resetState('bot', WHITE);
  opponentLabel = 'Bot';
  showVariantRules();
  showMatch();
}

async function startOnlineSearch(gameId) {
  stopNetwork();
  resetState('online', WHITE);
  showVariantRules();
  inviteUrl.value = window.location.href;
  drawInviteCode(window.location.href);
  opponentLabel = 'Opponent';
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
    clock = createClock(clockMode());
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

function rememberMatch() {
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
  if (mode !== 'online' || disconnected || matchOver() || position.turn === humanColor) return;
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
    selection = null;
    reviewPly = null;
    note = '';
    chargeClock(before.turn, message.clock);
    afterPly();
    announceOpponentAction();
    render();
  } catch (error) {
    failMatch(error);
  }
}

function resetState(nextMode, color) {
  botRequest += 1;
  ({ position, history, timeline } = startGame(variantRules(variant)));
  humanColor = color;
  mode = nextMode;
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
  clock = createClock(nextMode === 'online' ? clockMode() : 'untimed');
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
  window.location.assign(gameUrl(window.location.href, mode ?? 'bot', createGameId(), variant));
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
  const next = new Worker('./src/bot-worker.js', { type: 'module' });
  next.addEventListener('message', onBotMessage);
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
  if (mode === 'online') forgetMatch(route.gameId);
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
  return position.phase.startsWith('place-');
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
  if (takebackPending || matchOver() || !network?.matched || !pliesToUndo(history, timeline, humanColor)) return;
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
  const text = gameRecord({ variant: VARIANT_LABELS[variant], result: outcomeText(), history });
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
  if (mode === 'bot' && !getResult(position) && position.turn !== humanColor) requestBotMove();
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
      renderTurnLine();
    }
  }
}

function requestBotMove() {
  thinking = true;
  botFailed = false;
  const request = ++botRequest;
  render();
  // The worker keeps slower devices fluid even at the deeper setting.
  worker.postMessage({ ...botSearch(botDifficulty(), timeline), request });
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
  const last = actionHighlights(reviewPly === null ? lastAction : history[reviewPly - 1]?.action ?? null);
  setBoardOrientation(board, humanColor);
  // Nothing to undo, resign or read while a match is still being set up.
  table.hidden = matchRail.hidden = dock.hidden = glance.hidden = !networkCard.hidden;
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
    label: (square, occupant, warning) => occupant
      ? `${occupant.owner} ${occupant.piece}, square ${square + 1}${warning ? `, in ${warning}` : ''}`
      : `Empty square ${square + 1}`,
  });
  for (const button of board.querySelectorAll('.square')) button.dataset.name = squareName(Number(button.dataset.square));
  animateLastAction(last, shown);
  renderBank(opponentBank, opponent(humanColor), false, shown);
  renderBank(humanBank, humanColor, true, shown);
  renderStrips();
  renderTurnLine();
  renderMoves();
  renderControls();
  renderClocks();
  updateCommunicationUi();
  carry.refresh();
}

/** Writes only what changed, so a live region speaks once and a button under a finger stays. */
function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

/** One line over the board says what to do, what happened or what is asked, and holds the answer. */
function renderTurnLine() {
  const { tone, title, more, actions = [], quiet = false } = turnLine();
  turnCard.dataset.tone = tone;
  // A countdown is read once, not every second.
  turnDetail.setAttribute('aria-live', quiet ? 'off' : 'polite');
  setText(turnTitle, title);
  setText(turnDetail, more);
  turnDetail.hidden = !more;
  turnActions.hidden = !actions.length;
  const wanted = JSON.stringify(actions);
  if (turnActions.dataset.shown === wanted) return;
  turnActions.dataset.shown = wanted;
  const focused = turnActions.contains(document.activeElement);
  turnActions.replaceChildren(...actions.map(({ label, run, primary, disabled = false }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.variant = primary ? 'primary' : 'secondary';
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener('click', run);
    return button;
  }));
  if (focused) board.focus({ preventScroll: true });
}

function turnLine() {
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
      tone: 'end', title: ended.title, more: ended.detail,
      actions: [{ label: mode === 'online' ? 'Rematch' : 'Play again', primary: true, run: startNewGame }],
    };
  }
  const words = turnWords({ position, history, timeline }, { me: humanColor, selection, refused, bot: mode === 'bot' });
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
  setText(opponentStatus, mode === 'online' ? link : botFailed ? 'Stopped' : level[0].toUpperCase() + level.slice(1));
  if (mode === 'online') opponentStatus.dataset.link = link === 'Connected' ? 'ok' : 'lost';
  setText(humanStatus, colorName(humanColor));
  opponentBank.setAttribute('aria-label', `${colorName(enemy)} reserve`);
  humanBank.setAttribute('aria-label', 'Your reserve');
  const marks = reviewPly === null && !matchOver() ? pipMarks({ position, history, timeline }) : {};
  renderPips(humanPips, marks[humanColor]);
  renderPips(opponentPips, marks[enemy]);
}

function renderPips(container, marks) {
  container.hidden = !marks;
  container.replaceChildren(...(marks ?? []).map((mark) => {
    const pip = document.createElement('i');
    pip.className = 'pip';
    pip.dataset.pip = mark;
    return pip;
  }));
  if (!marks) return;
  container.setAttribute('role', 'img');
  container.setAttribute('aria-label', pipLabel(marks));
}

function renderMoves() {
  const shownPly = reviewPly ?? history.length, turns = pairMoves(history);
  const rows = (cell) => turns.map(({ number, white, black }) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = `${number}.`;
    row.append(label, cell(white), cell(black));
    return row;
  });
  movesBody.replaceChildren(...rows((entries) => turnCell(entries, shownPly)));
  recentMoves.replaceChildren(...rows((entries) => {
    const cell = document.createElement('span');
    cell.textContent = entries.map(({ notation }) => notation).join(' ');
    return cell;
  }));
  scrollToCurrent(movesBody);
  recentMoves.scrollTop = recentMoves.scrollHeight;
  moveFirst.disabled = moveBack.disabled = shownPly === 0;
  moveForward.disabled = moveLast.disabled = reviewPly === null;
}

/** Keeps the shown action in sight by moving the list, never the page. */
function scrollToCurrent(list) {
  const row = list.querySelector('[aria-current]')?.closest('li');
  if (row) list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight + 2 * row.offsetHeight;
}

/** What can be asked for now, in the rail and in the dock. */
function renderControls() {
  const online = mode === 'online', over = matchEnded();
  const canUndo = !disconnected && !rejoining && !ending && !takebackPending && !(online && over) &&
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
  setText(dockMore, over ? 'Moves' : 'More');
  botLevel.hidden = swapSideButton.hidden = online;
  setText(swapSideButton, humanColor === WHITE ? 'Play Black' : 'Play White');
}

function turnCell(entries, shownPly) {
  const cell = document.createElement('span');
  cell.append(...entries.map((entry) => moveButton(entry, shownPly)));
  return cell;
}

function moveButton(entry, shownPly) {
  const button = document.createElement('button');
  button.className = 'move-cell';
  button.type = 'button';
  button.textContent = entry.notation;
  // The plain-language note rides along rather than crowding the three columns.
  button.title = entry.note;
  button.setAttribute('aria-label', `${entry.notation}. ${entry.note}`);
  if (entry.ply === shownPly) button.setAttribute('aria-current', 'true');
  button.addEventListener('click', () => goToPly(entry.ply));
  return button;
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
 * Motion on the board is always a copy of a piece, never the piece itself. The
 * board is rebuilt on every render — and renders come thick and fast, the bot
 * starting to think triggers one — so anything animating inside a square gets
 * thrown away mid-flight. It looks like it works and nothing moves. The copy
 * is parked on the frame, which a render leaves alone.
 */
function releaseGhost(owner, piece, start, frame) {
  const origin = frame.getBoundingClientRect();
  const ghost = document.createElement('div');
  ghost.className = 'square piece-ghost';
  ghost.style.width = `${start.width}px`;
  ghost.style.height = `${start.height}px`;
  ghost.style.left = `${start.left - origin.left}px`;
  ghost.style.top = `${start.top - origin.top}px`;
  ghost.append(pieceElement(owner, piece));
  frame.append(ghost);
  return ghost;
}

function flyGhost(ghost, dx, dy, { duration, easing, shrink = false }) {
  const landed = { transform: `translate(${dx}px, ${dy}px)${shrink ? ' scale(.42)' : ''}` };
  if (shrink) landed.opacity = '0';
  const travel = ghost.animate([{ transform: 'none', opacity: '1' }, landed], { duration, easing });
  const clear = () => ghost.remove();
  travel.finished.then(clear, clear);
  return travel;
}

/** Where a piece sits before this ply, which is the only place to learn what
 * was standing on the square that just got taken. */
function positionBeforeLastPly() {
  return timeline[history.length - 1];
}

/**
 * A captured piece travels to the reserve that takes it in: the capturer's in
 * Double time, its owner's in Classic. Seeing it land teaches whose it is now.
 */
function returnCapturedPiece(last, frame) {
  if (last.from === null) return;                    // a deployment takes nothing
  const victim = positionBeforeLastPly()?.board[last.to];
  if (!victim) return;
  const square = board.querySelector(`#square-${visualOf(last.to)}`);
  const taker = capturedInto(history, timeline);
  if (!square || !taker) return;
  const bank = taker === humanColor ? humanBank : opponentBank;

  const start = square.getBoundingClientRect();
  const end = bank.getBoundingClientRect();
  const ghost = releaseGhost(victim.owner, victim.piece, start, frame);
  flyGhost(
    ghost,
    (end.left + end.width / 2) - (start.left + start.width / 2),
    (end.top + end.height / 2) - (start.top + start.height / 2),
    { duration: 300, easing: 'cubic-bezier(.4,0,.2,1)', shrink: true },
  );
}

/** A piece that teleports reads as a redraw; the same move over 150ms reads
 * as a move. The real piece waits under a class on its square — a square
 * survives a render, so the hiding holds however often the board redraws. */
function slideMovedPiece(last, shown, frame) {
  if (last.from === null) return;
  const from = board.querySelector(`#square-${visualOf(last.from)}`);
  const to = board.querySelector(`#square-${visualOf(last.to)}`);
  const occupant = shown.board[last.to];
  if (!from || !to || !occupant) return;

  const start = from.getBoundingClientRect();
  const end = to.getBoundingClientRect();
  const ghost = releaseGhost(occupant.owner, occupant.piece, start, frame);
  to.classList.add('is-sliding');
  flyGhost(ghost, end.left - start.left, end.top - start.top,
    { duration: 150, easing: 'cubic-bezier(.2,.7,.3,1)' })
    .finished.then(() => to.classList.remove('is-sliding'),
                   () => to.classList.remove('is-sliding'));
}

/**
 * Guarded three ways, because a render happens for many reasons other than a
 * move: only on the live board, only when the history actually grew, and never
 * when motion is unwelcome.
 */
function animateLastAction(last, shown) {
  const grew = history.length > animatedPlies;
  animatedPlies = history.length;
  if (!grew || reviewPly !== null || last.to === null) return;
  if (reducedMotion.matches) return;
  const frame = board.closest('.board-frame');
  if (!frame) return;
  returnCapturedPiece(last, frame);
  slideMovedPiece(last, shown, frame);
}
