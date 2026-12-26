import { WHITE, BLACK, actionKey, applyAction, createInitialPosition, getResult, kingSquare, legalActions } from './rules.js';
import { recordAction } from './history.js';
import { hiddenSetupPlacements } from './tournament.js';
import { CLOCK_PRESETS, isClockReport } from './clock.js';

/**
 * An online match that a reload or a dropped connection interrupted.
 *
 * Each player keeps their own record and offers it when the two meet again.
 * Nothing in a peer's record is trusted: it is replayed through the rules, and
 * it can add at most one turn to ours, and only actions the peer was to take.
 */
const MAX_PLIES = 2000;
const storageKey = (gameId) => `schness-match-${gameId}`;

export function startGame(rules) {
  const position = createInitialPosition(rules);
  return { position, history: [], timeline: [position] };
}

/** One action onto a game. Hidden armies are dealt from `seed` once both kings are down. */
export function playOn(game, action, seed) {
  const played = addPly(game, action);
  const { position } = played;
  if (position.phase !== 'setup' || !position.rules.hiddenSetup) return played;
  const armies = hiddenSetupPlacements({ [WHITE]: kingSquare(position, WHITE), [BLACK]: kingSquare(position, BLACK) }, seed);
  return armies[WHITE].flatMap((drop, slot) => [drop, armies[BLACK][slot]])
    .reduce((dealt, drop) => addPly(dealt, drop, { dealt: true }), played);
}

function addPly({ position, history, timeline }, action, extra = {}) {
  const next = applyAction(position, action);
  const recorded = recordAction(history, position, action, next);
  Object.assign(recorded.at(-1), extra);
  return { position: next, history: recorded, timeline: [...timeline, next] };
}

/** Rebuilds a game from action keys. Throws on the first illegal one. */
export function replayActions(keys, rules, seed, start = startGame(rules)) {
  return keys.reduce((game, key) => {
    const action = getResult(game.position) ? null
      : legalActions(game.position).find((candidate) => actionKey(candidate) === key);
    if (!action) throw new Error('The saved match contains an illegal move.');
    return playOn(game, action, seed);
  }, start);
}

/** The action keys a player chose; dealt armies follow from the seed. */
export function chosenActions(history) {
  return history.filter(({ dealt }) => !dealt).map(({ action }) => actionKey(action));
}

export function matchRecord({ color, history, clock }) {
  return {
    v: 1,
    color,
    actions: chosenActions(history),
    clock: { mode: clock.mode, [WHITE]: clock[WHITE], [BLACK]: clock[BLACK] },
  };
}

/** Returns a well-formed record, or null. Accepts storage and peer input. */
export function parseMatchRecord(value) {
  if (!value || value.v !== 1 || ![WHITE, BLACK].includes(value.color)) return null;
  if (!Array.isArray(value.actions) || !value.actions.length || value.actions.length > MAX_PLIES) return null;
  if (!value.actions.every((key) => typeof key === 'string' && key.length < 32)) return null;
  if (!CLOCK_PRESETS.some(({ id }) => id === value.clock?.mode) || !isClockReport(value.clock)) return null;
  return {
    v: 1, color: value.color, actions: [...value.actions],
    clock: { mode: value.clock.mode, [WHITE]: value.clock[WHITE], [BLACK]: value.clock[BLACK] },
  };
}

/**
 * The game both records agree on, or null when they cannot be one match. The
 * longer record wins only by actions of the player who holds it, one or both of
 * a turn: those are what the other side never received.
 */
export function reconcileActions(mine, theirs, myColor, rules, seed) {
  const [short, long] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
  if (long.length - short.length > 2 || short.some((key, ply) => key !== long[ply])) return null;
  if (long.length === short.length) return mine;
  const holder = long === mine ? myColor : myColor === WHITE ? BLACK : WHITE;
  const { history } = replayActions(long, rules, seed);
  return history.filter(({ dealt }) => !dealt).slice(short.length).every(({ mover }) => mover === holder) ? long : null;
}

export function saveMatch(gameId, record, storage = globalThis.sessionStorage) {
  try { storage.setItem(storageKey(gameId), JSON.stringify(record)); } catch { /* Private storage: a reload loses the match. */ }
}

export function loadMatch(gameId, storage = globalThis.sessionStorage) {
  try { return parseMatchRecord(JSON.parse(storage.getItem(storageKey(gameId)))); } catch { return null; }
}

export function forgetMatch(gameId, storage = globalThis.sessionStorage) {
  try { storage.removeItem(storageKey(gameId)); } catch { /* Nothing was saved. */ }
}

/** This tab saw the match end, so its link leads nowhere any more. */
export function closeMatch(gameId, storage = globalThis.sessionStorage) {
  forgetMatch(gameId, storage);
  try { storage.setItem(`schness-over-${gameId}`, '1'); } catch { /* A reload offers the old link again. */ }
}

export function matchClosed(gameId, storage = globalThis.sessionStorage) {
  try { return storage.getItem(`schness-over-${gameId}`) === '1'; } catch { return false; }
}
