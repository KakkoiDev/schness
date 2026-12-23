import { WHITE, BLACK, actionKey, applyAction, createInitialPosition, getResult, legalActions } from './rules.js';
import { recordAction, moverOfPly } from './history.js';
import { CLOCK_PRESETS, isClockReport } from './clock.js';

/**
 * An online match that a reload or a dropped connection interrupted.
 *
 * Each player keeps their own record and offers it when the two meet again.
 * Nothing in a peer's record is trusted: it is replayed through the rules, and
 * it can add at most one move to ours, and only a move the peer was to make.
 */
const MAX_PLIES = 2000;
const storageKey = (gameId) => `schness-match-${gameId}`;

/** Rebuilds a game from action keys. Throws on the first illegal one. */
export function replayActions(keys) {
  let position = createInitialPosition();
  let history = [];
  const timeline = [position];
  for (const key of keys) {
    const action = getResult(position) ? null
      : legalActions(position).find((candidate) => actionKey(candidate) === key);
    if (!action) throw new Error('The saved match contains an illegal move.');
    const next = applyAction(position, action);
    history = recordAction(history, position, action, next);
    timeline.push(next);
    position = next;
  }
  return { position, history, timeline };
}

export function matchRecord({ color, history, clock }) {
  return {
    v: 1,
    color,
    actions: history.map(({ action }) => actionKey(action)),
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
 * longer record wins only by a single move made by the player who holds it:
 * that is a move the other side never received.
 */
export function reconcileActions(mine, theirs, myColor) {
  const [short, long] = mine.length <= theirs.length ? [mine, theirs] : [theirs, mine];
  if (long.length - short.length > 1 || short.some((key, ply) => key !== long[ply])) return null;
  if (long.length === short.length) return mine;
  const holder = long === mine ? myColor : myColor === WHITE ? BLACK : WHITE;
  return moverOfPly(long.length) === holder ? long : null;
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
