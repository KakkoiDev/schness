import { BANK_PIECES } from './rules.js';
import { pieceElement } from './board-ui.js';

const FLIGHT = { duration: 700, delay: 90, easing: 'cubic-bezier(.45,.05,.25,1)', fill: 'backwards' };
const SLIDE = { duration: 180, easing: 'cubic-bezier(.2,.7,.3,1)' };

/**
 * Shows the action that led from `before` to `after`, on any board: the piece
 * slides, and a piece it took flies to the reserve that takes it in. `banks`
 * holds each side's reserve element. `carried` means the player brought the piece
 * there by hand, so it does not slide. Call it after the board has been drawn.
 *
 * What moves is always a copy on the page, never the piece itself. A board is
 * redrawn at any moment, and a redraw throws its pieces away mid-flight.
 */
export function animateAction(board, { action, before, after, banks, carried = false }) {
  if (action?.type !== 'move' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cell = (square) => board.querySelector(`[data-square="${square}"]`);
  const to = cell(action.to);
  const victim = before.board[action.to];
  if (victim) flyToReserve(to, victim, { before, after, banks });
  if (after.board[action.to] && !carried) slide(cell(action.from), to, after.board[action.to]);
}

function flyToReserve(from, { owner, piece }, { before, after, banks }) {
  const count = (position, side) => position.banks[side].filter((held) => held === piece).length;
  const taker = Object.keys(banks).find((side) => count(after, side) > count(before, side));
  if (!taker) return;
  const bank = banks[taker];
  const start = from.getBoundingClientRect();
  const end = bank.children[BANK_PIECES.indexOf(piece)].getBoundingClientRect();
  // The slot stays empty until the piece lands in it. The mark is on the reserve, which outlives a redraw.
  if (!count(before, taker)) bank.dataset.landing = piece;
  fly(owner, piece, start, {
    transform: `translate(${middle(end).x - middle(start).x}px, ${middle(end).y - middle(start).y}px) scale(${end.width / start.width})`,
  }, FLIGHT, () => { if (bank.dataset.landing === piece) delete bank.dataset.landing; });
}

function slide(from, to, { owner, piece }) {
  const start = from.getBoundingClientRect(), end = to.getBoundingClientRect();
  to.classList.add('is-sliding');
  fly(owner, piece, start, { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px)` },
    SLIDE, () => to.classList.remove('is-sliding'));
}

function fly(owner, piece, start, landed, timing, done) {
  const ghost = document.createElement('div');
  ghost.className = 'square piece-ghost';
  Object.assign(ghost.style, {
    width: `${start.width}px`, height: `${start.height}px`,
    left: `${start.left + scrollX}px`, top: `${start.top + scrollY}px`,
  });
  ghost.append(pieceElement(owner, piece));
  document.body.append(ghost);
  const land = () => { ghost.remove(); done(); };
  ghost.animate([{ transform: 'none' }, landed], timing).finished.then(land, land);
}

function middle({ left, top, width, height }) {
  return { x: left + width / 2, y: top + height / 2 };
}
