import { BLACK, WHITE, applyAction, createPosition, legalActions } from './rules.js';
import { createBoard, renderBoard } from './board-ui.js';
import { variantRules } from './variants.js';

const PIECES = { K: 'king', R: 'rook', B: 'bishop', N: 'knight' };
const NOBODY = new Set();
const SVG = 'http://www.w3.org/2000/svg';

/** `{ 13: 'wK' }` as a board. Square 0 is a4 and square 15 is d1. */
const boardOf = (pieces) => Array.from({ length: 16 }, (_, square) => pieces[square]
  ? { owner: pieces[square][0] === 'w' ? WHITE : BLACK, piece: PIECES[pieces[square][1]] } : null);

/** Not a legal position, so it says itself who is in check: the rules cannot be asked. */
const drawing = (pieces, options) => picture({ board: boardOf(pieces) }, { checked: NOBODY, mate: null, ...options });

/** A small board that cannot be played. Arrows run between squares; 'in' and 'out' are the edge below. */
export function picture(position, { arrows = [], checked, mate, label }) {
  const board = document.createElement('div');
  board.className = 'board';
  board.setAttribute('aria-hidden', 'true');
  createBoard(board, { interactive: false });
  renderBoard(board, position, { checked, mate });
  const root = document.createElement('div');
  root.className = 'mini';
  root.setAttribute('role', 'img');
  root.setAttribute('aria-label', label);
  root.append(board, arrowLayer(arrows));
  return root;
}

function arrowLayer(arrows) {
  const layer = svgElement('svg', { viewBox: '0 0 100 100', class: 'arrows', 'aria-hidden': 'true' });
  const point = (end, other) => typeof end === 'string' ? [point(other)[0], 107] : [12.5 + 25 * (end % 4), 12.5 + 25 * Math.floor(end / 4)];
  for (const [from, to] of arrows) {
    const [x1, y1] = point(from, to), [x2, y2] = point(to, from);
    const length = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / length, uy = (y2 - y1) / length;
    const start = from === 'in' ? 0 : 9, stop = to === 'out' ? 0 : 8;
    const ex = x2 - ux * stop, ey = y2 - uy * stop;
    layer.append(
      svgElement('line', { x1: x1 + ux * start, y1: y1 + uy * start, x2: ex - ux * 5, y2: ey - uy * 5 }),
      svgElement('polygon', { points: `${ex},${ey} ${ex - ux * 8 - uy * 5},${ey - uy * 8 + ux * 5} ${ex - ux * 8 + uy * 5},${ey - uy * 8 - ux * 5}` }),
    );
  }
  return layer;
}

function svgElement(tag, attributes) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

/** What makes the default game itself, one picture each. */
export function factPictures() {
  return [
    ['Two actions, two different pieces', drawing({ 1: 'bK', 13: 'wK', 12: 'wR', 11: 'wN' }, { arrows: [[12, 4], ['in', 11]], label: 'Two actions, two different pieces' })],
    ['You keep what you capture', drawing({ 0: 'bK', 12: 'wK', 13: 'wB', 7: 'bN' }, { arrows: [[13, 7], [7, 'out']], label: 'You keep what you capture' })],
    ['Cross the board to win', drawing({ 11: 'bK', 5: 'wK', 14: 'wR' }, { arrows: [[5, 1]], label: 'Cross the board to win' })],
  ];
}

/** One turn of each game. The moves are played by the rules, so a picture cannot show what a game does not do. */
export const EXAMPLES = Object.freeze({
  'mix-dkcx': { pieces: { 4: 'wK', 13: 'wR', 9: 'bN', 3: 'bK' }, white: ['bishop', 'knight'], black: ['rook', 'bishop'],
    moves: [{ type: 'move', from: 13, to: 9 }, { type: 'move', from: 4, to: 0 }] },
  'double-time': { pieces: { 12: 'wK', 1: 'bK', 8: 'wR', 11: 'bB' }, white: ['bishop', 'knight'], black: ['rook', 'knight'],
    moves: [{ type: 'move', from: 8, to: 11 }, { type: 'drop', piece: 'bishop', to: 9 }] },
  turncoat: { pieces: { 13: 'wN', 14: 'wK', 3: 'bK', 8: 'bR', 0: 'bB' }, white: ['rook', 'bishop'], black: ['knight'],
    moves: [{ type: 'move', from: 13, to: 6 }] },
  'four-in-line': { pieces: { 12: 'wK', 13: 'wB', 14: 'wN', 1: 'bK', 7: 'bR', 4: 'bB' }, white: ['rook'], black: ['knight'],
    moves: [{ type: 'drop', piece: 'rook', to: 15 }] },
  'over-the-edge': { pieces: { 14: 'wR', 12: 'wK', 2: 'bN', 4: 'bK' }, white: ['bishop', 'knight'], black: ['rook', 'bishop'],
    moves: [{ type: 'move', from: 14, to: 2 }] },
  canonical: { pieces: { 15: 'wB', 12: 'wK', 5: 'bR', 3: 'bK' }, white: ['rook', 'knight'], black: ['bishop', 'knight'],
    moves: [{ type: 'move', from: 15, to: 5 }] },
});

/** The positions before and after a game's example turn. */
export function playExample(id) {
  const { pieces, white, black, moves } = EXAMPLES[id], rules = variantRules(id);
  // Only a turn of two actions reads `more`: one action left after this one.
  const research = { turns: { white: 0, black: 0 }, deployed: { white: [], black: [] }, more: 1 };
  const before = createPosition({ board: boardOf(pieces), banks: { [WHITE]: white, [BLACK]: black }, rules, turn: WHITE, research });
  let after = before;
  for (const move of moves) {
    const action = legalActions(after).find((legal) => Object.entries(move).every(([key, value]) => legal[key] === value));
    if (!action) throw new Error(`${id} does not allow ${JSON.stringify(move)}`);
    after = applyAction(after, action);
  }
  return { before, after };
}

export function examplePictures(id, name) {
  const { before, after } = playExample(id);
  const arrows = EXAMPLES[id].moves.map(({ type, from, to }) => [type === 'drop' ? 'in' : from, to]);
  const root = document.createElement('div');
  root.className = 'swap';
  const arrow = document.createElement('span');
  arrow.setAttribute('aria-hidden', 'true');
  arrow.textContent = '→';
  root.append(captioned(picture(before, { arrows, label: `${name}: before` }), 'Before'), arrow,
    captioned(picture(after, { label: `${name}: after` }), 'After'));
  return root;
}

/** A capture that shoves, by what is behind the piece. Each is one legal move of the shoving game. */
export const SHOVES = Object.freeze([
  { words: 'Empty square behind: it slides there.', pieces: { 12: 'wR', 15: 'wK', 4: 'bN', 3: 'bK' }, move: [12, 4], to: 0 },
  { words: 'Edge of the board: it is gone for good.', pieces: { 4: 'wR', 15: 'wK', 12: 'bN', 3: 'bK' }, move: [4, 12], to: 'gone' },
  { words: 'Another piece behind: it goes back to its owner’s reserve.', pieces: { 12: 'wR', 15: 'wK', 4: 'bN', 0: 'bR', 3: 'bK' }, move: [12, 4], to: 'home' },
  { words: 'A knight takes: always gone. It pushes by a second jump, which never fits.', pieces: { 13: 'wN', 15: 'wK', 4: 'bR', 3: 'bK' }, move: [13, 4], to: 'gone', arrow: [] },
]);

export const shovePosition = ({ pieces }) => createPosition({ board: boardOf(pieces), banks: { [WHITE]: [], [BLACK]: [] }, rules: variantRules('over-the-edge'), turn: WHITE });

export function shovePictures() {
  return SHOVES.map((shove) => captioned(picture(shovePosition(shove), {
    arrows: [shove.move, ...(shove.arrow ?? (shove.to === 'home' ? [] : [[shove.move[1], shove.to === 'gone' ? 'out' : shove.to]]))], label: shove.words,
  }), shove.words));
}

function captioned(shown, words) {
  const figure = document.createElement('figure'), caption = document.createElement('figcaption');
  caption.textContent = words;
  figure.append(shown, caption);
  return figure;
}
