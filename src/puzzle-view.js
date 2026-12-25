/** Four quarter turns, mirrored or not, in either colour: the same puzzle, seen sixteen ways. */
export const VIEWS = Object.freeze([false, true].flatMap((swap) => [false, true].flatMap((mirror) => [0, 1, 2, 3].map((turns) => Object.freeze({ turns, mirror, swap })))));

/** Where a king wins by crossing, forward has to stay forward: left and right may change, and the colours only with top and bottom. */
export const viewsFor = (rules) => (rules.crossing ? VIEWS.filter(({ turns, swap }) => turns === (swap ? 2 : 0)) : VIEWS);

export function viewPuzzle(puzzle, { turns, mirror, swap }) {
  const seen = (square) => {
    let row = square >> 2, column = square & 3;
    if (mirror) column = 3 - column;
    for (let turn = 0; turn < turns; turn += 1) [row, column] = [column, 3 - row];
    return row * 4 + column;
  };
  // White's pieces are 1 to 4 and Black's 5 to 8, in the same order.
  const occupant = (code) => (swap && code ? (code + 3) % 8 + 1 : code);
  const { b, t, r } = puzzle.position, board = Array(16);
  b.forEach((code, square) => { board[seen(square)] = occupant(code); });
  // In an encoded action the last item is always a square, and the middle one is only in a move.
  const action = ([type, ...rest]) => (type === 'm' ? [type, ...rest.map(seen)] : [type, ...rest.slice(0, -1), seen(rest.at(-1))]);
  return {
    ...puzzle,
    position: { b: board, t: swap ? (t === 'w' ? 'b' : 'w') : t, ...(r ? { r: r.map(occupant) } : {}) },
    solutions: puzzle.solutions.map((line) => line.map(action)),
  };
}

/** The same pieces, standing in the same pattern `rows` down and `columns` right; null if one would leave the board. */
export function slidePosition(position, rows, columns) {
  const board = Array(16).fill(0);
  for (const [square, code] of position.b.entries()) {
    if (!code) continue;
    const row = (square >> 2) + rows, column = (square & 3) + columns;
    if (row < 0 || row > 3 || column < 0 || column > 3) return null;
    board[row * 4 + column] = code;
  }
  return { ...position, b: board };
}

/** One name for a position and all its views, so a set never holds the same puzzle twice. */
export function viewKey(position) {
  return VIEWS.map((view) => {
    const { b, t, r = [] } = viewPuzzle({ position, solutions: [] }, view).position;
    return JSON.stringify([b, t, [...r].sort()]);
  }).sort()[0];
}
