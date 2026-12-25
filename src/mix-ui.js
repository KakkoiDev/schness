import { MIX_KINGS, MIX_RESULTS } from './mix-results.js';
import { DEFAULT_VARIANT, description, mixChoices, mixClash, mixId, variantName, variantRules } from './variants.js';
import { inviteHref, variantHref } from './variant-catalog.js';
import { shovePictures } from './pictures.js';
import { resultRow } from './variant-picker.js';
import { fairMixes, verdict } from './variant-results.js';

// The board on which players put a game together, one rule at a time.
const form = document.querySelector('#mix'), $ = (id) => document.querySelector(id);

const CAPTURE = ['', 'k', 'g', 't', 's'];
function read() {
  const on = (name) => form.elements[name].checked, chosen = {};
  if (on('two')) chosen.turn = on('different') ? 'd' : '2';
  if (form.elements.capture.value) chosen.capture = form.elements.capture.value;
  if (on('checks')) chosen.drops = on('mates') ? 'm' : 'c';
  if (on('crossing')) chosen.crossing = 'x';
  if (on('line')) chosen.line = 'l';
  if (on('army')) chosen.army = 'a';
  if (on('blackKing')) chosen.balance = 'b';
  if (on('blackDraws')) chosen.balance = 'w';
  return chosen;
}

function write({ turn, capture = '', drops, crossing, line, army, balance }) {
  const set = { two: turn, different: turn === 'd', checks: drops, mates: drops === 'm', crossing, line, army, blackKing: balance === 'b', blackDraws: balance === 'w' };
  for (const [name, on] of Object.entries(set)) form.elements[name].checked = Boolean(on);
  form.elements.capture[CAPTURE.indexOf(capture)].checked = true;
}

/** A rule that cannot stay beside the one just switched on goes off, and the page says why. */
function settle(changed) {
  const box = form.elements;
  if (changed === 'different' && box.different.checked) box.two.checked = true;
  if (changed === 'two' && !box.two.checked) box.different.checked = false;
  if (changed === 'mates' && box.mates.checked) box.checks.checked = true;
  if (changed === 'checks' && !box.checks.checked) box.mates.checked = false;
  if (changed === 'blackKing' && box.blackKing.checked) box.blackDraws.checked = false;
  if (changed === 'blackDraws' && box.blackDraws.checked) box.blackKing.checked = false;
  const clash = mixClash(read());
  if (!clash) return '';
  const goes = box.line.checked && box.army.checked ? [changed === 'army' ? 'line' : 'army']
    : changed === 'blackDraws' ? ['two', 'different'] : ['blackDraws'];
  for (const name of goes) box[name].checked = false;
  return clash;
}

function show(note = '') {
  const id = mixId(read()), measured = MIX_RESULTS[id];
  $('#mix-name').textContent = variantName(id);
  $('#mix-rules').textContent = description(variantRules(id));
  $('#mix-pictures').hidden = form.elements.capture.value !== 's';
  $('#mix-note').textContent = note;
  $('#mix-verdict').textContent = measured ? verdict(measured.slice(0, 3)) : 'Not measured yet';
  $('#mix-results').replaceChildren(...(measured ? [resultRow(measured.slice(0, 3)), facts(measured, MIX_KINGS[id])] : []));
  $('#mix-bot').href = variantHref(id);
  $('#mix-friend').href = inviteHref(id);
  for (const chip of document.querySelectorAll('#fair-mixes button')) chip.setAttribute('aria-pressed', String(chip.value === id));
  return id;
}

/** After a change the address names the game, so it can be shared and survives a refresh. */
function choose(note) {
  history.replaceState(null, '', `?variant=${show(note)}`);
}

function facts([white, draw, black, actions, level], kings) {
  const line = document.createElement('small');
  for (const text of [`${white + draw + black} games at level ${level}.`, `About ${actions} actions a game.`,
    ...(kings ? [`With kings placed well, White scores ${kings[0]}% at level ${kings[1]}.`] : [])]) {
    const part = document.createElement('span');
    part.textContent = text;
    line.append(part, ' ');
  }
  return line;
}

$('#mix-pictures').append(...shovePictures());
const fair = fairMixes(MIX_RESULTS, MIX_KINGS);
$('#fair-mixes').hidden = $('#fair-title').hidden = $('#fair-note').hidden = !fair.length;
$('#fair-mixes').append(...fair.map((id) => {
  const chip = document.createElement('button');
  chip.type = 'button';
  chip.className = 'btn';
  chip.dataset.variant = 'secondary';
  chip.value = id;
  const [name, share] = [document.createElement('span'), document.createElement('small')], [white, draw, black, actions] = MIX_RESULTS[id];
  name.textContent = variantName(id);
  share.textContent = `White ${Math.round((white + draw / 2) * 100 / (white + draw + black))}% · ${actions} actions`;
  chip.append(name, share);
  chip.addEventListener('click', () => { write(mixChoices(id)); choose(); });
  return chip;
}));

form.addEventListener('change', (event) => choose(settle(event.target.name)));
form.addEventListener('submit', (event) => event.preventDefault());
write(mixChoices(new URLSearchParams(location.search).get('variant')) ?? mixChoices(DEFAULT_VARIANT));
show();
