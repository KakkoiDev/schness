import { pieceElement } from './board-ui.js';
import { movedEnough } from './drag.js';
import { pieceInHand } from './interaction.js';

/**
 * The piece under the pointer, on every playable board: dragged by mouse or
 * touch, or following the mouse once it has been chosen. While a king is being
 * placed, the mouse carries that king over the board.
 *
 * `state()` returns `{ position, selection, canAct }`. `lift(selection)` starts a
 * drag. `drop(square)` ends one; the square is null when the piece goes back.
 */
export function createCarry({ board, host = document.body, state, lift, drop }) {
  let pointer = null;
  let press = null;
  let ghost = null;
  let shown = null;

  document.addEventListener('pointermove', move, { passive: false });
  document.addEventListener('pointerup', release);
  document.addEventListener('pointercancel', (event) => {
    if (press?.pointerId !== event.pointerId) return;
    press = null;
    drop(null);
  });
  document.documentElement.addEventListener('pointerleave', forgetPointer);
  // Someone playing from the keyboard has no use for a piece parked at the mouse.
  document.addEventListener('keydown', forgetPointer);

  function forgetPointer() {
    if (press?.active) return;
    pointer = null;
    refresh();
  }

  function pickUp(event, selection) {
    const { position, canAct } = state();
    const piece = canAct && pieceInHand(position, selection);
    if (!event.isPrimary || event.button !== 0 || !piece) return;
    press = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, selection, piece, active: false };
  }

  function move(event) {
    pointer = { x: event.clientX, y: event.clientY, mouse: event.pointerType === 'mouse' };
    if (press?.pointerId === event.pointerId) {
      if (!press.active && movedEnough(press, event)) {
        press.active = true;
        lift(press.piece.placing ? null : press.selection);
      }
      if (press.active) event.preventDefault();
    }
    refresh();
  }

  function release(event) {
    if (press?.pointerId !== event.pointerId) return;
    const { active } = press;
    press = null;
    if (!active) return;
    event.preventDefault();
    swallowClick();
    const square = squareAt(event.clientX, event.clientY);
    const { position } = state();
    drop(square === null || position.board[square]?.owner === position.turn ? null : square);
  }

  function squareAt(x, y) {
    const cell = document.elementFromPoint(x, y)?.closest('.square');
    return cell && board.contains(cell) ? Number(cell.dataset.square) : null;
  }

  function inHand() {
    if (press?.active) return press.piece;
    if (!pointer?.mouse) return null;
    const dialog = document.querySelector('dialog[open]');
    if (dialog && !dialog.contains(board)) return null;
    const { position, selection, canAct } = state();
    const piece = canAct && pieceInHand(position, selection);
    return piece && (!piece.placing || squareAt(pointer.x, pointer.y) !== null) ? piece : null;
  }

  /** Call after every render: the piece in hand depends on the position and the selection. */
  function refresh() {
    const piece = inHand();
    const name = piece ? `${piece.owner} ${piece.piece}` : null;
    if (name !== shown) {
      ghost?.remove();
      ghost = null;
      shown = name;
      document.documentElement.classList.toggle('piece-in-hand', Boolean(piece));
      if (piece) {
        ghost = pieceElement(piece.owner, piece.piece);
        ghost.classList.add('drag-ghost');
        const size = `${board.querySelector('.square').getBoundingClientRect().width * 0.82}px`;
        Object.assign(ghost.style, { width: size, height: size });
        host.append(ghost);
      }
    }
    if (ghost) Object.assign(ghost.style, { left: `${pointer.x}px`, top: `${pointer.y}px` });
  }

  return {
    pickUp,
    refresh,
    cancel() { press = null; refresh(); },
    /** The selection being dragged, whose own square or slot shows empty. */
    get dragged() { return press?.active ? press.selection : null; },
  };
}

/** A drag that ends on a square or a slot is not also a click on it. */
function swallowClick() {
  const swallow = (event) => { event.stopPropagation(); event.preventDefault(); };
  window.addEventListener('click', swallow, true);
  setTimeout(() => window.removeEventListener('click', swallow, true), 0);
}
