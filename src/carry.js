import { pieceElement } from './board-ui.js';
import { movedEnough } from './drag.js';
import { pieceInHand } from './interaction.js';

/**
 * The piece under the pointer, on every playable board: dragged by mouse or
 * touch, or following the mouse once it has been chosen. While a king is being
 * placed, the mouse carries that king over the board.
 *
 * `state()` returns `{ position, selection, canAct }`. `lift(selection)` chooses
 * the pressed piece, and runs again when a drag starts. `drop(square)` ends a
 * drag; the square is null when the piece goes back.
 */
export function createCarry({ board, host = document.body, state, lift, drop }) {
  let pointer = null;
  let press = null;
  let ghost = null;
  let shown = null;
  let dropping = false;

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
    const { position, selection: chosen, canAct } = state();
    const piece = canAct && pieceInHand(position, selection);
    if (!event.isPrimary || event.button !== 0 || !piece) return;
    press = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, selection, piece, active: false, chose: false };
    if (piece.placing || sameSelection(chosen, selection)) return;
    press.chose = true;
    lift(selection);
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
    const { active, chose } = press;
    press = null;
    // The press already chose the piece; its click would put it back.
    if (active || chose) swallowClick();
    if (!active) return;
    event.preventDefault();
    const square = squareAt(event.clientX, event.clientY);
    const { position } = state();
    dropping = true;
    drop(square === null || position.board[square]?.owner === position.turn ? null : square);
    dropping = false;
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
    /** Whether the player has a piece in hand, or is putting one down right now. */
    get holding() { return dropping || Boolean(shown); },
    /** The selection being dragged, whose own square or slot shows empty. */
    get dragged() { return press?.active ? press.selection : null; },
  };
}

function sameSelection(a, b) {
  return a?.type === b.type && a.square === b.square && a.piece === b.piece;
}

/** Ignores the click that ends this press. After a touch it can arrive in a later task. */
function swallowClick() {
  const done = new AbortController();
  const options = { capture: true, signal: done.signal };
  window.addEventListener('click', (event) => {
    event.stopPropagation();
    event.preventDefault();
    done.abort();
  }, options);
  // No click follows when the press redrew its own button.
  window.addEventListener('pointerdown', () => done.abort(), options);
  window.addEventListener('keydown', () => done.abort(), options);
}
