import { pairMoves } from './history.js';
import { pipLabel } from './turn-line.js';

/** Writes only what changed, so a live region speaks once and a button under a finger stays. */
export function setText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

export function renderPips(container, marks) {
  container.hidden = !marks;
  container.replaceChildren(...(marks ?? []).map((mark) => {
    const pip = document.createElement('i');
    pip.className = 'pip';
    pip.dataset.pip = mark;
    return pip;
  }));
  if (!marks) return;
  container.setAttribute('role', 'img');
  container.setAttribute('aria-label', pipLabel(marks));
}

/** The one line above a board. Its buttons are rebuilt only when they change, so a click is never lost. */
export function renderTurnLine({ card, title, detail, actions: box, board }, { tone, title: words, more = '', actions = [], quiet = false }) {
  card.dataset.tone = tone;
  // A countdown is read once, not every second.
  detail.setAttribute('aria-live', quiet ? 'off' : 'polite');
  setText(title, words);
  setText(detail, more);
  detail.hidden = !more;
  box.hidden = !actions.length;
  const wanted = JSON.stringify(actions);
  if (box.dataset.shown === wanted) return;
  box.dataset.shown = wanted;
  const focused = box.contains(document.activeElement);
  box.replaceChildren(...actions.map(({ label, run, primary, disabled = false }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn';
    button.dataset.variant = primary ? 'primary' : 'secondary';
    button.textContent = label;
    button.disabled = disabled;
    button.addEventListener('click', run);
    return button;
  }));
  if (focused) board.focus({ preventScroll: true });
}

/** Keeps the shown action in sight by moving the list, never the page. */
export function scrollToCurrent(list) {
  const row = list.querySelector('[aria-current]')?.closest('li');
  if (row) list.scrollTop = row.offsetTop - list.offsetTop - list.clientHeight + 2 * row.offsetHeight;
}

/** One row per turn number, each side's actions together. */
export function moveRows(history, cell) {
  return pairMoves(history).map(({ number, white, black }) => {
    const row = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = `${number}.`;
    row.append(label, cell(white), cell(black));
    return row;
  });
}

/** One side's actions in a turn, each a button that shows the board after it. */
export function moveCell(entries, shownPly, onMove) {
  const cell = document.createElement('span');
  cell.append(...entries.map(({ notation, note, ply }) => {
    const button = document.createElement('button');
    button.className = 'move-cell';
    button.type = 'button';
    button.textContent = notation;
    // The plain-language note rides along rather than crowding the three columns.
    button.title = note;
    button.setAttribute('aria-label', `${notation}. ${note}`);
    if (ply === shownPly) button.setAttribute('aria-current', 'true');
    button.addEventListener('click', () => onMove(ply));
    return button;
  }));
  return cell;
}

export function plainCell(entries) {
  const cell = document.createElement('span');
  cell.textContent = entries.map(({ notation }) => notation).join(' ');
  return cell;
}
