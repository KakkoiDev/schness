import {
  BLACK, WHITE, applyLegalAction, banksCaptures, createInitialPosition, createPosition, getResultUnchecked, isInCheck, legalActionsUnchecked, opponent, positionKey,
} from './rules.js';

const OCCUPANTS = [
  null,
  [WHITE, 'king'], [WHITE, 'rook'], [WHITE, 'bishop'], [WHITE, 'knight'],
  [BLACK, 'king'], [BLACK, 'rook'], [BLACK, 'bishop'], [BLACK, 'knight'],
];

/** Conventional mate distance: one unit is one move by the attacking side. */
export function forcedMate(position, maximum = 4, memo = new Map()) {
  const attacker = position.turn;
  for (let moves = 1; moves <= maximum; moves += 1) {
    const actions = winningActions(position, attacker, moves, memo);
    if (actions.length) return { moves, actions };
  }
  return null;
}

export function winningActions(position, attacker, moves, memo = new Map()) {
  if (position.turn !== attacker || moves < 1) return [];
  return legalActionsUnchecked(position).filter((action) => {
    const next = applyLegalAction(position, action);
    return forcesMate(next, attacker, moves - 1, memo);
  });
}

export function solutionLine(position, firstAction, moves, memo = new Map()) {
  const attacker = position.turn;
  const line = [firstAction];
  let current = applyLegalAction(position, firstAction);
  let remaining = moves - 1;
  while (!terminalResult(current)) {
    const actions = legalActionsUnchecked(current);
    let chosen;
    if (current.turn === attacker) {
      chosen = actions.find((action) => forcesMate(applyLegalAction(current, action), attacker, remaining - 1, memo));
      remaining -= 1;
    } else {
      // The root proof established that every defense loses. The first one that
      // cannot be mated sooner is played, so the line lasts as long as promised.
      chosen = actions.find((action) => !forcesMate(applyLegalAction(current, action), attacker, remaining - 1, memo)) ?? actions[0];
    }
    if (!chosen) throw new Error('Forced-mate proof could not produce a continuation');
    line.push(chosen);
    current = applyLegalAction(current, chosen);
  }
  return line;
}

/** The line from `action` to mate within `moves` of the solver's moves, or null if it does not force one. */
export function lineThrough(position, action, moves) {
  if (!forcesMate(applyLegalAction(position, action), position.turn, moves - 1)) return null;
  return solutionLine(position, action, moves);
}

export function encodePuzzlePosition(position) {
  const code = (owner, piece) => OCCUPANTS.findIndex((item) => item?.[0] === owner && item?.[1] === piece);
  return {
    b: position.board.map((occupant) => code(occupant?.owner, occupant?.piece)),
    t: position.turn === WHITE ? 'w' : 'b',
    // Where captures change sides, the board does not say who holds the rest.
    ...(banksCaptures(position.rules) ? { r: [WHITE, BLACK].flatMap((owner) => position.banks[owner].map((piece) => code(owner, piece))) } : {}),
  };
}

/** Repetition history starts fresh, and in Double time so does the turn: both actions are left. */
export function decodePuzzlePosition(encoded, rules) {
  const board = encoded.b.map((code) => {
    const item = OCCUPANTS[code];
    return item ? { owner: item[0], piece: item[1] } : null;
  });
  const banks = { [WHITE]: [], [BLACK]: [] };
  if (encoded.r) for (const [owner, piece] of encoded.r.map((code) => OCCUPANTS[code])) banks[owner].push(piece);
  else for (const owner of [WHITE, BLACK]) {
    for (const piece of ['rook', 'bishop', 'knight']) {
      if (!board.some((occupant) => occupant?.owner === owner && occupant.piece === piece)) banks[owner].push(piece);
    }
  }
  const turn = encoded.t === 'b' ? BLACK : WHITE;
  const { research } = createInitialPosition(rules);
  if ('more' in research) research.more = 1;
  const base = createPosition({ board, banks, turn, phase: 'play', rules, research });
  return createPosition({ board, banks, turn, phase: 'play', rules, research, repetitions: { [positionKey(base)]: 1 } });
}

/**
 * True only if mate survives every legal defense. `memo` keeps, for each position, the fewest moves
 * proved to be enough and the most proved not to be, so one depth's work serves every other.
 */
export function forcesMate(position, attacker, moves, memo = new Map()) {
  // With no moves left it must be mate already, and mate is check.
  if (moves <= 0 && !isInCheck(position, opponent(attacker))) return false;
  const key = searchKey(position, attacker), known = memo.get(key);
  if (known) {
    if (moves >= known.enough) return true;
    if (moves <= known.short) return false;
  }
  const actions = legalActionsUnchecked(position), result = getResultUnchecked(position, actions);
  let answer;
  if (result) return result.reason === 'checkmate' && result.winner === attacker;
  else if (moves < 0 || (moves === 0 && position.turn === attacker)) return false;
  else if (position.turn === attacker) answer = actions.some((action) => forcesMate(applyLegalAction(position, action), attacker, moves - 1, memo));
  else answer = moves > 0 && actions.every((action) => forcesMate(applyLegalAction(position, action), attacker, moves, memo));
  const bounds = memo.get(key) ?? { enough: Infinity, short: -1 };
  if (answer) bounds.enough = Math.min(bounds.enough, moves); else bounds.short = Math.max(bounds.short, moves);
  memo.set(key, bounds);
  return answer;
}

function terminalResult(position) {
  return getResultUnchecked(position, legalActionsUnchecked(position));
}

function searchKey(position, attacker) {
  const repeated = Object.entries(position.repetitions)
    .filter(([, count]) => count > 1)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => `${key}:${count}`)
    .join(';');
  return `${attacker}|${positionKey(position)}|${repeated}`;
}
