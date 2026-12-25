import { VARIANT_LABELS, description, variantRules } from './variants.js';
import { TAGLINES, VARIANT_FAMILIES, inviteHref, variantHref } from './variant-catalog.js';
import { RESULTS_NOTE, resultVerdict } from './variant-results.js';
import { resultRow, variantResults } from './variant-picker.js';
import { VARIANT_ARCHIVE } from './variant-archive.js';
import { EXAMPLES, examplePictures } from './pictures.js';
import './mix-ui.js';
import { initTheme } from './theme.js';
import { initI18n, translateText } from './i18n.js';

document.querySelector('#results-note').textContent = RESULTS_NOTE;
const [featured, ...families] = VARIANT_FAMILIES;
document.querySelector('#new-games').append(...featured.ids.map(card));
document.querySelector('#variant-families').append(...families.map((family) =>
  family.ids.length === 1 ? card(family.ids[0]) : section(family)));
document.querySelector('#archive').append(...VARIANT_ARCHIVE.map(archived));

initTheme();
initI18n();

function element(tag, className, ...content) {
  const node = document.createElement(tag);
  node.className = className;
  node.append(...content);
  return node;
}

function card(id) {
  const name = VARIANT_LABELS[id];
  const bot = action('primary', 'Play the bot', `${name}: play the bot`, variantHref(id));
  const friend = action('secondary', 'Invite a friend', `${name}: invite a friend`, inviteHref(id));
  const node = element('article', 'variant-card');
  if (EXAMPLES[id]) node.append(examplePictures(id, name));
  node.append(element('h3', '', name));
  const rules = element('p', '', description(variantRules(id)));
  const pitch = TAGLINES[id] ? element('p', 'variant-tagline', TAGLINES[id]) : rules;
  const more = element('details', 'fold', element('summary', '', TAGLINES[id] ? 'Every rule' : 'Results in numbers'));
  if (TAGLINES[id]) more.append(rules);
  more.append(variantResults(id));
  node.append(pitch, element('strong', 'variant-verdict', resultVerdict(id)), element('div', 'variant-actions', bot, friend), more);
  return node;
}

function action(variant, text, label, href) {
  const link = element('a', 'btn', text);
  link.dataset.variant = variant;
  link.setAttribute('aria-label', label);
  link.href = href;
  return link;
}

function section({ title, blurb, ids }) {
  return family(title, blurb, ids.map(card));
}

/** Rules the app cannot play: what changed, and who won. */
function archived({ title, blurb, rows }) {
  return family(title, blurb, rows.map(([rule, counts]) =>
    element('div', 'archive-row', element('p', '', rule.map((part) => translateText(part)).join(' · ')), resultRow(counts))));
}

function family(title, blurb, cards) {
  const summary = element('summary', '', element('strong', '', title), element('small', '', blurb),
    element('span', 'variant-count', String(cards.length)));
  return element('details', 'variant-family', summary, element('div', 'variant-grid', ...cards));
}
