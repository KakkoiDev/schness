import { initTutorial } from './tutorial.js';
const dialog = document.querySelector('#rules-dialog');
document.querySelectorAll('[data-open-rules]').forEach(button => button.addEventListener('click', () => {
  if (!dialog.open) dialog.showModal();
  dialog.dispatchEvent(new Event('rules-open'));
}));
// Nothing opens the rules for you: on a first visit the dialog would cover a game that is already running.
initTutorial();

let coordinates = false;
const coordinateButtons = [];
for (const host of document.querySelectorAll('#watch-analysis-score, label:has(#replay-advantage)')) {
  const label = document.createElement('label');
  label.className = 'coordinate-option';
  const button = document.createElement('input');
  button.type = 'checkbox';
  button.className = 'coordinate-toggle';
  const text = document.createElement('span');
  text.textContent = 'Coordinates';
  label.append(button, text);
  button.addEventListener('click', () => {
    coordinates = button.checked;
    updateCoordinates();
  });
  host.before(label);
  coordinateButtons.push(button);
}
function updateCoordinates() {
  document.documentElement.dataset.coordinates = String(coordinates);
  for (const button of coordinateButtons) button.checked = coordinates;
}
updateCoordinates();
