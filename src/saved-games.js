import { BANK_PIECES, BLACK, KING, WHITE, getResult } from './rules.js';
import { buildEditedPosition } from './arena.js';
import { gameRecord } from './history.js';
import { replayActions } from './match.js';
import { VARIANT_IDS, VARIANT_LABELS, variantRules } from './variants.js';

/**
 * The games a person played, kept in this browser.
 *
 * Each game has its own storage entry, so two open tabs never overwrite each other's list. A game is its
 * ruleset, its seed, the board it began from if that was drawn by hand, and its actions. Files are
 * untrusted: `checkGame` replays every action through the rules before a game is accepted.
 */
const PREFIX = 'schness-game-';
const LABELS = { w: 'White won', b: 'Black won', r: 'Threefold draw', s: 'Stalemate', d: 'Draw', '': 'Unfinished' };

export const savedResultLabel = (code) => LABELS[code];

/** The letter for how a board ended, or an empty string while it has not. */
export function boardResult(position) {
  const result = getResult(position);
  if (!result) return '';
  if (result.type === 'win') return result.winner === WHITE ? 'w' : 'b';
  return { 'threefold-repetition': 'r', stalemate: 's' }[result.reason] ?? 'd';
}

/** The game on a board again, move by move. Throws when it breaks a rule. */
export function replaySaved({ variant, seed = 0, setup, actions }) {
  const rules = variantRules(variant);
  if (!setup) return replayActions(actions, rules, seed);
  const position = buildEditedPosition(setup.board, setup.turn, rules);
  return replayActions(actions, rules, seed, { position, history: [], timeline: [position] });
}

/** A well-formed copy of a game from a file. Throws when it is not a game that can be played. */
export function checkGame(value) {
  if (value?.v !== 1 || !VARIANT_IDS.includes(value.variant) || !Array.isArray(value.actions) || value.actions.length > 2000) {
    throw new Error('Not a saved game.');
  }
  const at = new Date(value.at ?? Date.now());
  const game = {
    v: 1,
    id: /^[\w-]{1,80}$/.test(value.id) ? value.id : crypto.randomUUID(),
    at: at.toISOString(),
    variant: value.variant,
    seed: Number.isInteger(value.seed) ? value.seed : 0,
    ...(value.setup ? { setup: checkSetup(value.setup) } : {}),
    actions: value.actions.map(String),
    white: String(value.white ?? 'White').slice(0, 40),
    black: String(value.black ?? 'Black').slice(0, 40),
  };
  const { position } = replaySaved(game);
  return { ...game, result: boardResult(position) || (Object.hasOwn(LABELS, value.result) ? value.result : '') };
}

function checkSetup({ board, turn }) {
  if (![WHITE, BLACK].includes(turn) || !Array.isArray(board)) throw new Error('Not a saved game.');
  return { turn, board: board.map((occupant) => {
    if (!occupant) return null;
    const { owner, piece } = occupant;
    if (![WHITE, BLACK].includes(owner) || ![KING, ...BANK_PIECES].includes(piece)) throw new Error('Not a saved game.');
    return { owner, piece };
  }) };
}

function read(id, storage) {
  try { return JSON.parse(storage.getItem(PREFIX + id)); } catch { return null; }
}

/** False when the browser refuses: private storage, or no space left. */
export function storeGame(game, storage = globalThis.localStorage) {
  try { storage.setItem(PREFIX + game.id, JSON.stringify(game)); return true; } catch { return false; }
}

export function deleteGame(id, storage = globalThis.localStorage) {
  try { storage.removeItem(PREFIX + id); } catch { /* Nothing was kept. */ }
}

/** Every kept game, newest first. */
export function storedGames(storage = globalThis.localStorage) {
  try {
    return Object.keys(storage).filter((name) => name.startsWith(PREFIX))
      .map((name) => read(name.slice(PREFIX.length), storage))
      .filter((game) => game?.v === 1).sort((a, b) => b.at.localeCompare(a.at));
  } catch { return []; }
}

const sameActions = (a, b) => a.actions.join() === b.actions.join();

/**
 * Keeps one game up to date while it is played, from the first action after the kings. A finished game is never overwritten: undoing its last
 * move and playing on starts another.
 */
export function createKeeper(storage = globalThis.localStorage) {
  let id = null;
  return {
    get id() { return id; },
    begin(known = null) { id = known; },
    keep(game) {
      if (!game.setup && game.actions.length < 3) return true;
      id ??= crypto.randomUUID();
      let before = read(id, storage);
      if (before?.result && !sameActions(before, game)) {
        id = crypto.randomUUID();
        before = null;
      }
      return storeGame({ v: 1, ...game, id, at: before?.at ?? new Date().toISOString() }, storage);
    },
  };
}

/** Text a person can read, with one line of data under each game for `readGames`. */
export function gamesFile(games) {
  return games.map((game) => [
    gameRecord({ variant: VARIANT_LABELS[game.variant], result: game.result ? LABELS[game.result] : 'In progress', history: replaySaved(game).history }),
    `White: ${game.white}`, `Black: ${game.black}`, `Played: ${game.at.slice(0, 10)}`, JSON.stringify(game), '',
  ].join('\n')).join('\n');
}

/** The games in a file, and how many of its data lines are not playable games. */
export function readGames(text) {
  const games = [];
  let refused = 0;
  for (const line of text.split(/\r?\n/).filter((each) => each.startsWith('{'))) {
    try { games.push(checkGame(JSON.parse(line))); } catch { refused += 1; }
  }
  return { games, refused };
}

/** Adds games from a file to the ones already here. The same game twice is kept once. */
export function addGames(games, storage = globalThis.localStorage) {
  const count = { added: 0, known: 0, full: 0 };
  for (const game of games) {
    const there = read(game.id, storage);
    if (there && sameActions(there, game)) { count.known += 1; continue; }
    const kept = storeGame(there ? { ...game, id: crypto.randomUUID() } : game, storage);
    count[kept ? 'added' : 'full'] += 1;
  }
  return count;
}
