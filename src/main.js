import { botRequest as botSearch } from './arena.js';
import {
  BANK_PIECES, BLACK, KING, WHITE,
  actionKey, attackersOf, banksCaptures, getResult, isInCheck, kingSquare,
  legalActions, opponent,
} from './rules.js';
import { colorName, pieceName, squareName } from './notation.js';
import { captureNotice, gameRecord, moveCount, pairMoves, pliesToUndo } from './history.js';
import { isCursorKey, moveCursor, readEntry } from './keyboard.js';
import { refusedDrops, DROP_REFUSAL, actionAt, bankSelection, boardSelection, destinations, setupActionAt, setupDestinations } from './interaction.js';
import { resultLabel } from './watch.js';
import { WIN_COPY, applyActionMessage, makeActionMessage, outcomeSummary } from './game-message.js';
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
import { movedEnough } from './drag.js';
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
botLevel.addEventListener('change', () => setBotDifficulty(botLevel.value));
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
const humanName = document.querySelector('#human-name');
const opponentName = document.querySelector('#opponent-name');
const turnCard = document.querySelector('#turn-card');
const turnTitle = document.querySelector('#turn-title');
const turnDetail = document.querySelector('#turn-detail');
const deselectButton = document.querySelector('#deselect');
const resultOverlay = document.querySelector('#result-overlay');
const resultCard = resultOverlay.querySelector('.result-card');
const resultEyebrow = document.querySelector('#result-eyebrow');
const resultHeadline = document.querySelector('#result-headline');
const resultDetail = document.querySelector('#result-detail');
const resultPrimary = document.querySelector('#result-primary');
const resultSecondary = document.querySelector('#result-secondary');
const resultHome = document.querySelector('#result-home');
const humanClock = document.querySelector('#human-clock');
const opponentClock = document.querySelector('#opponent-clock');
const soundDialog = document.querySelector('#sound-dialog');
const announcement = document.querySelector('#announcement');
const shortcutsDialog = document.querySelector('#shortcuts-dialog');
const reviewCard = document.querySelector('#review-card');
const reviewTitle = document.querySelector('#review-title');
const reviewLive = document.querySelector('#review-live');
const matchRail = document.querySelector('#match-rail');
const movesBody = document.querySelector('#moves-body');
const movesToggle = document.querySelector('#moves-toggle');
const lastMoveText = document.querySelector('#last-move-text');
const copyGame = document.querySelector('#copy-game');
const undoButton = document.querySelector('#undo');
const resignButton = document.querySelector('#resign');
const moveFirst = document.querySelector('#move-first');
const moveBack = document.querySelector('#move-back');
const moveForward = document.querySelector('#move-forward');
const opponentBankLabel = document.querySelector('#opponent-bank-label');
const humanBankLabel = document.querySelector('#human-bank-label');
const networkCard = document.querySelector('#network-card');
const waitingHeadline = document.querySelector('#waiting-headline');
const waitingDetail = document.querySelector('#waiting-detail');
const cardStates = {
  waiting: document.querySelector('#card-waiting'),
  joined: document.querySelector('#card-joined'),
  reconnect: document.querySelector('#card-reconnect'),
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
const claimNote = document.querySelector('#claim-note');
const joinedHeadline = document.querySelector('#joined-headline');
const onAir = document.querySelector('#on-air');
const chatSummary = document.querySelector('#chat-summary');
const pageTitle = document.title;
let connectionTimer = null;
let connectionText = '';
let joinedTimer = null;
const reconnectBar = document.querySelector('#reconnect-bar');
const reconnectLeft = document.querySelector('#reconnect-left');
const claimWin = document.querySelector('#claim-win');
const keepWaiting = document.querySelector('#keep-waiting');
const newOnline = document.querySelector('#new-online');
const botInstead = document.querySelector('#bot-instead');
const connectionStrip = document.querySelector('#connection-strip');
const connectionLabel = document.querySelector('#connection-label');
const connectionNote = document.querySelector('#connection-note');
const resetButton = document.querySelector('#reset');
const swapSideButton = document.querySelector('#swap-side');
const rulesDialog = document.querySelector('#rules-dialog');
const matchChat = document.querySelector('#match-chat');
const chatLog = document.querySelector('#chat-log');
const chatForm = document.querySelector('#chat-form');
const chatMessage = document.querySelector('#chat-message');
const chatNote = document.querySelector('#chat-note');
const chatBody = document.querySelector('#chat-body');
const chatToggle = document.querySelector('#chat-toggle');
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
const mobileChatQuery = window.matchMedia('(max-width: 899px)');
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
let chatEnabled = !mobileChatQuery.matches;
let unreadMessages = 0;
let lastAction = null;
let opponentLabel = 'Bot';
let failure = null;
let history = [];
let timeline = [position];
let reviewPly = null;
// Why the match ended off the board: { reason, loser }. Only `endMatch` sets it.
let ending = null;
let outbox = [];
let sendFailed = false;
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
let offers = [];
let clockAgreed = false;
let rejoinTimer = null;
let drawOffered = false;
let resultDismissed = false;
let resultAnnounced = false;
let clock = createClock(clockMode());
let clockSince = null;
let clockTimer = null;
let sound = soundSettings();
const soundBoard = createSoundBoard(() => sound);
let animatedPlies = 0;
let pointerDrag = null;
let suppressClick = false;

// A `role="grid"` whose children are not rows is not a grid — axe calls it a
// critical violation, and a screen reader gets no row or column position out
// of it. The rows are real elements laying out four cells each, not
// `display: contents` wrappers, which browsers have dropped from the
// accessibility tree before.
createBoard(board, {
  idPrefix: 'square',
  onSquare: (square) => { if (!suppressClick) onSquare(square); },
  onPointerDown: (event, square, button) => beginBoardDrag(event, button),
});

// The board keeps a single tab stop; the cursor is tracked here rather than
// by moving focus, because a square is disabled whenever it is not your turn.
board.addEventListener('keydown', onBoardKey);
board.addEventListener('pointerdown', () => setKeyboardActive(false));

window.addEventListener('pointermove', movePointerDrag, { passive: false });
window.addEventListener('pointerup', endPointerDrag);
window.addEventListener('pointercancel', cancelPointerDrag);
mobileChatQuery.addEventListener('change', ({ matches }) => {
  chatEnabled = !matches;
  unreadMessages = 0;
  updateCommunicationUi();
});

resetButton.addEventListener('click', startNewGame);
swapSideButton.addEventListener('click', () => {
  if (mode !== 'bot') return;
  resetState('bot', opponent(humanColor));
  opponentLabel = 'Bot';
  showMatch();
  requestBotMove();
});
deselectButton.addEventListener('click', () => {
  selection = null;
  render();
});
reviewLive.addEventListener('click', () => goToPly(null));
moveFirst.addEventListener('click', () => goToPly(0));
moveBack.addEventListener('click', () => stepReview(-1));
moveForward.addEventListener('click', () => stepReview(1));
undoButton.addEventListener('click', undoTurn);
resignButton.addEventListener('click', resign);
resultHome.addEventListener('click', () => window.location.assign('./'));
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
movesToggle.addEventListener('click', () => {
  const open = matchRail.classList.toggle('is-open');
  movesToggle.setAttribute('aria-expanded', String(open));
});
// The board owns the arrow keys, so reviewing is bound to the panel itself.
matchRail.addEventListener('keydown', (event) => {
  if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
  event.preventDefault();
  stepReview(event.key === 'ArrowUp' ? -1 : 1);
});
copyInvite.addEventListener('click', copyInviteLink);
cancelSearch.addEventListener('click', () => window.location.assign('./'));
newOnline.addEventListener('click', () => window.location.assign(gameUrl(window.location.href, 'online', createGameId(), variant)));
botInstead.addEventListener('click', playBotInstead);
waitingBot.addEventListener('click', playBotInstead);
claimWin.addEventListener('click', () => {
  if (endMatch({ reason: 'left', loser: opponent(humanColor) })) showCard(null);
});
keepWaiting.addEventListener('click', () => startReconnectCountdown());
window.addEventListener('online', onConnectionChange);
window.addEventListener('offline', onConnectionChange);
// A reload mid-turn must not hand back the time already spent on that turn.
window.addEventListener('pagehide', () => { if (mode === 'online' && !matchOver()) { pauseClock(); rememberMatch(); } });
chatForm.addEventListener('submit', sendChatMessage);
chatToggle.addEventListener('click', toggleChat);
quickChat.addEventListener('click', (event) => {
  if (event.target.closest('[data-quick-action="draw"]')) return offerDraw();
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
// itself teaches the game: the turn card names the one thing to do next.
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));
if (route?.mode === 'bot') startBotMatch();
else if (route?.mode === 'online') startOnlineSearch(route.gameId);
else window.location.replace('./');

function showCard(state) {
  for (const [name, element] of Object.entries(cardStates)) element.hidden = name !== state;
  networkCard.hidden = state === null;
}

/**
 * The strip reports your own connection. Their trouble is a card, so the two
 * never get mistaken for each other.
 */
function renderConnection() {
  if (mode !== 'online' || !network?.matched || disconnected) {
    connectionStrip.hidden = true;
    return;
  }
  const offline = !navigator.onLine;
  connectionStrip.hidden = false;
  connectionStrip.classList.toggle('is-danger', offline);
  connectionStrip.classList.toggle('is-warn', !offline && sendFailed);
  connectionLabel.textContent = offline
    ? 'Offline · moves will send when you’re back'
    : sendFailed ? 'Your connection is unstable' : `Connected · ${opponentLabel} is on the board`;
  // There are no accounts and nothing passes through a server, so the strip
  // says so — and would say the opposite just as plainly.
  connectionNote.textContent = !offline && sendFailed ? 'Retrying' : connectionText;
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
    connectionText = report ? connectionSummary(report) : '';
    renderConnection();
    degradeCall();
  }, 5000);
}

function onConnectionChange() {
  if (navigator.onLine) {
    if (mode === 'online' && !network && !matchOver()) { startOnlineSearch(route.gameId); return; }
    flushOutbox();
    if (mode === 'online') announce('You are back online.');
  } else if (mode === 'online') {
    announce('You are offline. Moves will send when you are back.');
  }
  renderConnection();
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
  renderConnection();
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

function tickReconnect() {
  const total = 60_000;
  const left = Math.max(0, reconnectDeadline - Date.now());
  reconnectBar.style.width = `${Math.round(((total - left) / total) * 100)}%`;
  const secondsLeft = Math.ceil(left / 1000);
  reconnectLeft.textContent = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`;
  /*
   * The rule is that the opponent gets the countdown. A live button that
   * silently refuses and one that lets you claim early both misstate it, so
   * the button is drawn disabled and says when it unlocks. The countdown still
   * never awards the game — the player decides, once it is theirs to decide.
   */
  claimWin.disabled = left > 0;
  claimNote.hidden = left === 0;
  if (left === 0) stopReconnectCountdown();
}

/** The arena is where the bot plays every other ruleset. */
function playBotInstead() {
  window.location.assign(variant === 'canonical' ? gameUrl(window.location.href, 'bot') : variantHref(variant));
}

/** Both players read what they are about to play: on the waiting card, then beside the board. */
function showVariantRules() {
  for (const element of document.querySelectorAll('[data-variant-rules]')) {
    element.hidden = variant === 'canonical';
    element.querySelector('[data-variant-name]').textContent = VARIANT_LABELS[variant];
  }
  for (const text of document.querySelectorAll('[data-variant-text]')) text.textContent = description(variantRules(variant));
}

function startBotMatch() {
  stopNetwork();
  resetState('bot', WHITE);
  opponentLabel = 'Bot';
  showMatch();
}

async function startOnlineSearch(gameId) {
  stopNetwork();
  resetState('online', WHITE);
  showVariantRules();
  board.closest('.play-area').hidden = true;
  // resetState already rendered, so the rail needs telling directly here.
  matchRail.hidden = true;
  inviteUrl.value = window.location.href;
  drawInviteCode(window.location.href);
  if (loadMatch(gameId)) {
    waitingHeadline.textContent = 'Rejoining your match';
    waitingDetail.textContent = 'You are back as soon as your opponent is found. If you were away for over a minute, they may have been able to claim the win.';
  }
  showCard('waiting');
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
    network.onError(announce);
    if (!disconnected) watchRelayReach(relayReach);
  } catch (error) {
    announce(`Could not start online play: ${error.message}`);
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
  announce('Your opponent lost connection.');
  showCard('reconnect');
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
  // Two strangers paired while we wait for our opponent: the claim still stands.
  if (disconnected) return;
  stopNetwork();
  showCard('expired');
}

function beginOnlineMatch(color) {
  clearInterval(searchTimer);
  stopReconnectCountdown();
  reviewPly = null;
  ending = null;
  takebackPending = false;
  drawOffered = false;
  resultDismissed = false;
  resultAnnounced = false;
  selection = null;
  disconnected = false;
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
  opponentLabel = 'Online player';
  /*
   * There was no success state: the card simply vanished, with nothing
   * confirming who had arrived. One rung, held briefly, then the board.
   */
  joinedHeadline.textContent = saved ? 'Back in the match.'
    : color === WHITE ? 'Black has joined — your move.' : 'White has joined — their move.';
  showCard('joined');
  watchConnectionQuality();
  clearTimeout(joinedTimer);
  joinedTimer = setTimeout(() => { if (mode === 'online' && network?.matched) showCard(null); }, 1800);
  board.closest('.play-area').hidden = false;
  updateCommunicationUi();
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
    if (!chatEnabled) {
      unreadMessages += 1;
      updateCommunicationUi();
    }
  } catch {
    // Ignore malformed peer messages without interrupting the match.
  }
}

function canTextChat() {
  return chatAvailable() && !disconnected && chatEnabled;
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
  chatBody.hidden = !chatEnabled;
  /*
   * Focus mode: the whole rail collapses to one bar — who is there, what the
   * link is, and how many messages are waiting. On a phone it is the default,
   * because the board keeps the screen.
   */
  matchChat.classList.toggle('chat-collapsed', !chatEnabled);
  chatToggle.textContent = chatEnabled
    ? (mobileChatQuery.matches ? 'Close' : 'Focus mode')
    : `Chat${unreadMessages ? ` (${unreadMessages})` : ''}`;
  chatToggle.setAttribute('aria-expanded', String(chatEnabled));
  chatSummary.textContent = chatEnabled ? '' : [opponentLabel, connectionText].filter(Boolean).join(' · ');
  const textReady = canTextChat();
  chatMessage.disabled = !textReady;
  chatForm.querySelector('button').disabled = !textReady;
  quickChat.querySelectorAll('button').forEach((button) => { button.disabled = !textReady; });
  const drawButton = quickChat.querySelector('[data-quick-action="draw"]');
  if (drawButton) drawButton.disabled = !textReady || drawOffered || matchEnded();
  chatMessage.placeholder = 'Message your opponent…';
  chatNote.textContent = 'Peer-to-peer · not saved';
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
    setMediaButton(voiceToggle, true, 'Audio');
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
    setMediaButton(videoToggle, true, 'Video');
    voiceStatus.textContent = 'Video is on.';
  } catch (error) {
    voiceStatus.textContent = error.name === 'NotAllowedError'
      ? 'Camera permission was not granted.' : 'Could not start the camera.';
  } finally {
    cameraStarting = false;
  }
}

function setMediaButton(button, enabled, label) {
  button.textContent = `${label} ${enabled ? 'on' : 'off'}`;
  button.classList.toggle('is-on', enabled);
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
  setMediaButton(voiceToggle, false, 'Audio');
  voiceStatus.textContent = 'Audio is off.';
}

function stopCamera() {
  if (!cameraStream) return;
  network?.removeStream(cameraStream);
  cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  localVideo.srcObject = null;
  setMediaButton(videoToggle, false, 'Video');
  videoStage.hidden = !peerVideo.srcObject;
  voiceStatus.textContent = 'Video is off.';
}

function toggleChat() {
  chatEnabled = !chatEnabled;
  if (chatEnabled) unreadMessages = 0;
  peerAudio.muted = !chatEnabled;
  if (!chatEnabled) {
    stopMicrophone();
    stopCamera();
  }
  updateCommunicationUi();
}

function appendChatMessage(text, author) {
  chatLog.querySelector('.chat-empty')?.remove();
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
  chatLog.querySelector('.chat-empty')?.remove();
  const row = document.createElement('p');
  row.className = 'chat-separator';
  row.textContent = `Match started · ${clockTime()}`;
  chatLog.append(row);
}

function clockTime() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** Buttons in the stream answer one moment in the game, and go when it passes. */
function expireOffers(kind = null) {
  offers = offers.filter((offer) => {
    if (kind && offer.kind !== kind) return true;
    offer.row.querySelectorAll('button').forEach((button) => button.remove());
    return false;
  });
  if (kind !== 'draw') takebackPending = takebackAllowed = false;
  if (kind !== 'takeback') drawOffered = false;
}

function appendChatEvent(text, actions = [], kind = null) {
  chatLog.querySelector('.chat-empty')?.remove();
  const row = document.createElement('p');
  row.className = 'chat-event';
  row.append(document.createTextNode(text));
  for (const { label, run } of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.variant = 'secondary';
    button.textContent = label;
    button.addEventListener('click', () => {
      row.querySelectorAll('button').forEach((other) => other.remove());
      run();
    });
    row.append(button);
  }
  if (kind) offers.push({ kind, row });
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
  chatEnabled = !mobileChatQuery.matches;
  unreadMessages = 0;
  lastAction = null;
  failure = null;
  reviewPly = null;
  animatedPlies = 0;
  ending = null;
  offers = [];
  takebackPending = false;
  drawOffered = false;
  resultDismissed = false;
  resultAnnounced = false;
  clock = createClock(nextMode === 'online' ? clockMode() : 'untimed');
  clockSince = null;
  stopClockTicking();
  cursor = 0;
  pendingFile = null;
  announcement.textContent = '';
  matchRail.classList.remove('is-open');
  stopMicrophone();
  stopCamera();
  worker.terminate();
  worker = createWorker();
  showCard(null);
  outbox = [];
  sendFailed = false;
  stopReconnectCountdown();
  matchChat.hidden = true;
  chatLog.replaceChildren(Object.assign(document.createElement('p'), { className: 'chat-empty', textContent: 'No messages yet.' }));
  chatMessage.value = '';
  peerAudio.srcObject = null;
  peerVideo.srcObject = null;
  localVideo.srcObject = null;
  videoStage.hidden = true;
  board.closest('.play-area').hidden = false;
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
  board.closest('.play-area').hidden = false;
  showCard(null);
  resumeClock();
  render();
}

function stopNetwork() {
  clearInterval(connectionTimer);
  connectionText = '';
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
    failure = { title: 'Bot error', detail: 'The bot hit an error. Start a new game to try again.' };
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

/** Only the opponent's turn is announced: you know what you just played. */
function announceOpponentAction() {
  const entry = history.at(-1);
  if (!entry) return;
  const result = getResult(position);
  if (result?.type === 'win') {
    announce(`${entry.sentence}. ${WIN_COPY[result.reason]?.eyebrow ?? 'Checkmate'} — ${result.winner === humanColor ? 'you win' : 'you lose'}.`);
    return;
  }
  if (result?.type === 'draw') {
    announce(`${entry.sentence}. The game is a draw.`);
    return;
  }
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
  const chosen = actionAt(position, selection, square);
  if (chosen) return play(chosen);
  if (refusedDrops(position, selection).has(square)) { announce(DROP_REFUSAL); return; }
  const occupant = position.board[square];
  selection = occupant?.owner === humanColor ? boardSelection(square) : null;
  render();
}

function selectBank(piece) {
  if (!canHumanAct() || placingKing()) return;
  selection = selection?.type === 'bank' && selection.piece === piece ? null : bankSelection(piece);
  render();
}

function beginBoardDrag(event, button) {
  const square = Number(button.dataset.square);
  const occupant = position.board[square];
  if (!event.isPrimary || !canHumanAct() || position.phase !== 'play' || occupant?.owner !== humanColor) return;
  pointerDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
    pieceRect: button.querySelector('.piece')?.getBoundingClientRect(),
    selection: boardSelection(square), sourceSquare: square, owner: occupant.owner, piece: occupant.piece };
}

function beginBankDrag(event, piece) {
  if (!event.isPrimary || !canHumanAct() || placingKing()) return;
  pointerDrag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
    pieceRect: event.currentTarget.querySelector('.piece')?.getBoundingClientRect(),
    selection: bankSelection(piece), sourcePiece: piece, owner: humanColor, piece };
}

function movePointerDrag(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
  if (!pointerDrag.active && movedEnough(pointerDrag, event)) {
    pointerDrag.active = true;
    selection = pointerDrag.selection;
    pointerDrag.ghost = pieceElement(pointerDrag.owner, pointerDrag.piece);
    pointerDrag.ghost.classList.add('drag-ghost');
    if (pointerDrag.pieceRect) {
      pointerDrag.ghost.style.width = `${pointerDrag.pieceRect.width}px`;
      pointerDrag.ghost.style.height = `${pointerDrag.pieceRect.height}px`;
    }
    document.body.append(pointerDrag.ghost);
    render();
  }
  if (!pointerDrag.active) return;
  event.preventDefault();
  pointerDrag.ghost.style.left = `${event.clientX}px`;
  pointerDrag.ghost.style.top = `${event.clientY}px`;
}

function endPointerDrag(event) {
  if (!pointerDrag || event.pointerId !== pointerDrag.pointerId) return;
  const drag = pointerDrag;
  pointerDrag = null;
  drag.ghost?.remove();
  if (!drag.active) return;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.square');
  const action = target ? actionAt(position, drag.selection, Number(target.dataset.square)) : null;
  event.preventDefault();
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  if (action) play(action);
  else {
    const refused = target && refusedDrops(position, drag.selection).has(Number(target.dataset.square));
    selection = refused ? drag.selection : null;
    render();
    if (refused) announce(DROP_REFUSAL);
  }
}

function cancelPointerDrag() {
  pointerDrag?.ghost?.remove();
  pointerDrag = null;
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
  return matchEnded(result) || disconnected;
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
  if (thinking) cancelBot();
  if (disconnected) stopNetwork();
  if (mode === 'online') forgetMatch(route.gameId);
}

/** A peer that breaks the rules ends the match with nobody losing it. */
function failMatch(error) {
  if (!endMatch({ reason: 'fault', loser: null })) return;
  failure = { title: 'Game stopped', detail: error.message };
  render();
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
  resultDismissed = false;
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
    appendChatEvent('You asked to take back your move');
  } catch {
    takebackPending = false;
  }
  render();
}

/** A draw offer is a game event, so it lives in the stream, not a dialog. */
function offerDraw() {
  if (drawOffered || matchOver() || !network?.matched) return;
  // Both want it: that is an agreement, not a second offer.
  if (offers.some(({ kind }) => kind === 'draw')) return agreeToDraw();
  drawOffered = true;
  try {
    network.sendControl({ kind: 'draw-offer' });
    appendChatEvent('You offered a draw');
  } catch {
    drawOffered = false;
  }
  updateCommunicationUi();
}

/** Takes the opponent's standing offer and tells them. */
function agreeToDraw() {
  if (acceptDraw()) network.sendControl({ kind: 'draw-accept' });
}

function acceptDraw() {
  if (!endMatch({ reason: 'draw', loser: null })) return false;
  appendChatEvent('Draw agreed');
  announce('The match is a draw by agreement.');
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
    expireOffers('draw');
    appendChatEvent(`${opponentLabel} offered a draw`, [
      { label: 'Accept', run: agreeToDraw },
      {
        label: 'Decline',
        run: () => {
          network.sendControl({ kind: 'draw-decline' });
          appendChatEvent(`${opponentLabel} offered a draw · declined`);
        },
      },
    ], 'draw');
    return;
  }
  if (payload?.kind === 'draw-accept' && drawOffered) { acceptDraw(); return; }
  if (payload?.kind === 'draw-decline' && drawOffered) {
    drawOffered = false;
    appendChatEvent('You offered a draw · declined');
    updateCommunicationUi();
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
    if (!endMatch({ reason: 'resign', loser: opponent(humanColor) })) return;
    appendChatEvent(`${opponentLabel} resigned`);
    announce(`${opponentLabel} resigned.`);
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
    appendChatEvent(`${opponentLabel} asked to take back move ${moveCount(history)}`, [
      { label: 'Allow', run: () => { network.sendControl({ kind: 'takeback-allow' }); takebackAllowed = true; render(); } },
      { label: 'No', run: () => network.sendControl({ kind: 'takeback-decline' }) },
    ], 'takeback');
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
    appendChatEvent('Take-back allowed');
    return;
  }
  if (payload?.kind === 'takeback-decline' && takebackPending) {
    takebackPending = false;
    appendChatEvent('Take-back declined');
    render();
  }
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
    flashLabel(copyGame, 'Copied', 'Copy game');
  } catch {
    flashLabel(copyGame, 'Copy failed', 'Copy game');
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
  if (!endMatch({ reason: 'time', loser: side })) return false;
  announce(`${side === humanColor ? 'You' : opponentLabel} ran out of time.`);
  return true;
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
    element.classList.toggle('is-low', running === owner && isLow(left));
  }
}

function requestBotMove() {
  thinking = true;
  const request = ++botRequest;
  render();
  // The worker keeps slower devices fluid even at the deeper setting.
  worker.postMessage({ ...botSearch(botDifficulty(), timeline), request });
}

function onBotMessage({ data }) {
  if (!thinking || data.request !== botRequest) return;
  if (data.error) {
    thinking = false;
    failure = { title: 'Bot error', detail: data.error };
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
  botLevel.closest('label').hidden = mode !== 'bot';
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
  board.closest('.play-area').classList.toggle('is-reviewing', reviewPly !== null);
  // Undo and Resign are about a match; while one is being set up there is
  // nothing to undo or resign, so the rail follows the board on or off screen.
  matchRail.hidden = board.closest('.play-area').hidden;
  board.classList.toggle('keyboard-active', keyboardActive);
  if (keyboardActive) board.setAttribute('aria-activedescendant', `square-${cursor}`);
  else board.removeAttribute('aria-activedescendant');
  const checked = checkedSquares(shown);
  renderBoard(board, shown, {
    selected: selection?.type === 'board' ? selection.square : null, targets,
    refused: canHumanAct() ? refusedDrops(position, selection) : new Set(),
    placements: choosingKing ? targets : new Set(), last, checked,
    cursor: keyboardActive ? squareAtCursor() : null,
    dragging: pointerDrag?.active ? pointerDrag.sourceSquare : null, disabled: !canHumanAct(),
    mate: result?.reason === 'checkmate' && reviewPly === null ? kingSquare(shown, shown.turn) : undefined,
    label: (square, occupant, warning) => occupant
      ? `${occupant.owner} ${occupant.piece}, square ${square + 1}${warning ? `, in ${warning}` : ''}`
      : `Empty square ${square + 1}`,
  });
  for (const button of board.querySelectorAll('.square')) button.dataset.name = squareName(Number(button.dataset.square));
  animateLastAction(last, shown);
  renderBank(opponentBank, opponent(humanColor), false, shown);
  renderBank(humanBank, humanColor, true, shown);
  const enemy = opponent(humanColor);
  opponentName.textContent = `${opponentLabel} · ${colorName(enemy)}`;
  humanName.textContent = colorName(humanColor);
  opponentBankLabel.textContent = `${colorName(enemy)} reserve · ${shown.banks[enemy].length}`;
  humanBankLabel.textContent = shown.banks[humanColor].length
    ? 'Your reserve · tap to deploy' : 'Your reserve · empty';
  humanBank.closest('.player').classList.toggle('active-player', position.turn === humanColor && !matchOver(result));
  opponentBank.closest('.player').classList.toggle('active-player', position.turn !== humanColor && !matchOver(result));
  renderTurnCard(result);
  renderMoves();
  renderResult();
  renderClocks();
  renderConnection();
  updateCommunicationUi();
  swapSideButton.hidden = mode !== 'bot';
  swapSideButton.textContent = humanColor === WHITE ? 'Play Black' : 'Play White';
}

function renderTurnCard(result) {
  const { title, detail, waiting, pending, check } = turnCardContent(result);
  turnTitle.textContent = title;
  turnDetail.textContent = detail;
  turnDetail.hidden = !detail;
  turnCard.classList.toggle('is-waiting', waiting);
  turnCard.classList.toggle('is-check', Boolean(check));
  // Distinct from is-waiting, which is also true once the game is over: this
  // one means a turn is genuinely in flight, and is what the dot animates on.
  turnCard.classList.toggle('is-pending', Boolean(pending));
  turnCard.hidden = reviewPly !== null;
  reviewCard.hidden = reviewPly === null;
  reviewTitle.textContent = reviewPly === 0
    ? 'Reviewing · before the first move'
    : `Reviewing · move ${moveCount(history.slice(0, reviewPly ?? 0))} of ${moveCount(history)}`;
  deselectButton.hidden = !selection || !canHumanAct();
}

/** One sentence, generated from the finished position, over the live board. */
function renderResult() {
  const summary = outcomeSummary({
    position, timeline, history, humanColor, ending, opponentName: opponentLabel,
  });
  if (!summary || resultDismissed || reviewPly !== null) {
    resultOverlay.hidden = true;
    resultAnnounced = false;
    return;
  }
  const arriving = resultOverlay.hidden;
  resultOverlay.hidden = false;
  // The overlay says how it ended, over the board. Leaving the turn card up
  // printed the same two sentences again, directly underneath it.
  turnCard.hidden = true;
  resultCard.classList.toggle('is-win', summary.tone === 'win');
  resultEyebrow.textContent = summary.eyebrow;
  resultHeadline.textContent = summary.headline;
  resultDetail.textContent = summary.detail;

  const rematch = mode === 'online' ? 'Invite for a rematch' : 'Play again';
  const lost = summary.tone !== 'win' && summary.eyebrow === 'Checkmate';
  resultPrimary.textContent = lost ? rematch.replace('Play again', 'Rematch') : rematch;
  resultPrimary.onclick = startNewGame;
  // A loss points at the turn where something else was still possible.
  resultSecondary.textContent = lost && history.length > 1 ? 'See that move' : 'Review moves';
  resultSecondary.onclick = () => {
    resultDismissed = true;
    goToPly(lost && history.length > 1 ? Math.max(0, history.length - 2) : 0);
  };

  /*
   * Only on the frame it arrives — renderResult runs on every render, and a
   * card that grabs focus or re-announces itself each time is worse than one
   * that does neither. `announceOpponentAction` covers an ending the opponent
   * delivered; when you are the one who mates, nothing said so at all, and
   * focus stayed on a square the overlay had just covered and disabled.
   */
  if (!arriving || resultAnnounced) return;
  resultAnnounced = true;
  /*
   * Focus is the announcement. The card is named by its headline and
   * described by its detail, so landing on it reads the ending out — and
   * unlike the live region it does not also print those two sentences into
   * the toast, which on a wide screen is a visible pill. The outcome is
   * stated once; see the invariant of that name.
   */
  resultCard.focus({ preventScroll: true });
}

function renderMoves() {
  const shownPly = reviewPly ?? history.length;
  movesBody.replaceChildren(...pairMoves(history).map(({ number, white, black }) => {
    const row = document.createElement('div');
    row.className = 'moves-row';
    row.setAttribute('role', 'row');
    const label = document.createElement('span');
    label.setAttribute('role', 'cell');
    label.textContent = `${number}.`;
    row.append(label, turnCell(white, shownPly), turnCell(black, shownPly));
    return row;
  }));
  lastMoveText.textContent = shownPly === 0
    ? 'Start of the game' : `Last: ${history[shownPly - 1].sentence}`;
  moveFirst.disabled = !history.length || shownPly === 0;
  moveBack.disabled = shownPly === 0;
  moveForward.disabled = reviewPly === null;
  undoButton.disabled = disconnected || Boolean(ending) || takebackPending || (mode === 'online' && matchEnded()) ||
    !pliesToUndo(history, timeline, humanColor);
  undoButton.textContent = mode === 'online' ? 'Ask to undo' : 'Undo';
  resignButton.disabled = !history.length || matchEnded();
}

function turnCell(entries, shownPly) {
  const cell = document.createElement('span');
  cell.setAttribute('role', 'cell');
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
  button.classList.toggle('is-current', entry.ply === shownPly);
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
    dragging: pointerDrag?.active ? pointerDrag.sourcePiece : null,
    disabled: !interactive || !canHumanAct() || placingKing(),
    isDisabled: (piece) => !legalActions(position).some((action) => action.type === 'drop' && action.piece === piece),
    onSelect: (piece) => { if (!suppressClick) selectBank(piece); }, onPointerDown: beginBankDrag,
  });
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
 * The rule the game is built on and the one people get backwards: a captured
 * piece goes to the reserve of whoever owned it, not whoever took it. Showing
 * it travel there teaches that in a way the rules dialog spent months failing
 * to. Your capture flies away from you, to your opponent's tray.
 */
function returnCapturedPiece(last, frame) {
  if (last.from === null) return;                    // a deployment takes nothing
  const victim = positionBeforeLastPly()?.board[last.to];
  if (!victim) return;
  const square = board.querySelector(`#square-${visualOf(last.to)}`);
  const bank = victim.owner === humanColor ? humanBank : opponentBank;
  if (!square || !bank) return;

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

/** Every playable state names both legal action types: move, or deploy. */
function turnCardContent(result) {
  if (failure) return { ...failure, waiting: true };
  if (ending) {
    const mine = ending.loser === humanColor;
    const review = `The match ended on move ${moveCount(history)}. You can still walk back through it.`;
    if (ending.reason === 'draw') {
      return { title: 'Draw', detail: 'You and your opponent agreed to a draw.', waiting: true };
    }
    if (ending.reason === 'left') return { title: 'Opponent left', detail: review, waiting: true };
    const verb = ending.reason === 'time' ? 'ran out of time' : 'resigned';
    return { title: `${mine ? 'You' : opponentLabel} ${verb}`, detail: review, waiting: true };
  }
  if (disconnected) {
    return { title: 'Opponent lost connection', detail: 'Waiting for them to come back.', waiting: true };
  }
  if (result?.type === 'win') {
    return {
      title: WIN_COPY[result.reason]?.eyebrow ?? 'Checkmate',
      detail: result.winner === humanColor ? 'You win.' : 'Your opponent wins.',
      waiting: true,
    };
  }
  if (result?.reason === 'stalemate') {
    return { title: 'Draw', detail: 'Stalemate — no legal move, and no check.', waiting: true };
  }
  if (result?.reason === 'threefold-repetition') {
    return { title: 'Draw', detail: 'The same position came up three times.', waiting: true };
  }
  if (result?.reason === 'setup-blocked') {
    return { title: 'Draw', detail: 'A piece had nowhere to go during setup.', waiting: true };
  }
  if (thinking) {
    return {
      title: position.phase === 'place-black-king' ? 'Bot is placing its king' : 'Bot is thinking',
      detail: 'It is choosing from the same moves and deployments you have.',
      waiting: true,
      pending: true,
    };
  }
  if (position.turn !== humanColor) {
    return { title: 'Opponent’s turn', detail: 'Waiting for their move.', waiting: true, pending: true };
  }
  if (position.phase === 'setup') {
    return { title: 'Set up your army', detail: 'Place a reserve piece where it gives no check.', waiting: false };
  }
  if (position.phase !== 'play') {
    return {
      title: 'Place your king',
      detail: 'Pick any marked square on your home row. White places first, then Black.',
      waiting: false,
    };
  }
  if (isInCheck(position, humanColor)) {
    return { title: 'CHECK — defend your king', detail: playDetail(), waiting: false, check: true };
  }
  return { title: 'Your turn', detail: playDetail(), waiting: false };
}

function playDetail() {
  if (isInCheck(position, humanColor)) {
    const attacker = attackersOf(position, kingSquare(position, humanColor), opponent(humanColor))[0];
    const from = attacker === undefined ? ''
      : ` from the ${position.board[attacker].piece} on ${squareName(attacker)}`;
    return `Your king is in check${from}. Move it, capture the attacker, or deploy a piece to block.`;
  }
  if (selection?.type === 'board') {
    return `${pieceName(position.board[selection.square]?.piece)} on ${squareName(selection.square)} is selected. ` +
      'Move it to a marked square, or pick a reserve piece to deploy instead.';
  }
  if (selection?.type === 'bank') {
    return `${pieceName(selection.piece)} from your reserve is selected. ` +
      'Drop it on a marked empty square, or pick a piece on the board to move instead.';
  }
  if (position.rules?.experiment === 'double-time') {
    return captureNotice(history, timeline) || (position.research.more ? 'First of two actions' : 'Last action this turn');
  }
  if (banksCaptures(position.rules)) return captureNotice(history, timeline);
  // Nothing to say: "Your turn" over a board you can read is the whole message.
  // The standing rules belong in the rules dialog, not on every single turn.
  return '';
}
