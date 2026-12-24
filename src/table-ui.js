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

export function plainCell(entries) {
  const cell = document.createElement('span');
  cell.textContent = entries.map(({ notation }) => notation).join(' ');
  return cell;
}
