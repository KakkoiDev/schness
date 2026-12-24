import { VARIANT_LABELS, description, variantRules } from './variants.js';
import { TAGLINES, VARIANT_FAMILIES, inviteHref, variantHref } from './variant-catalog.js';
import { RESULTS_NOTE } from './variant-results.js';
import { variantResults } from './variant-picker.js';
import { EXAMPLES, examplePictures } from './pictures.js';
import { initTheme } from './theme.js';
import { initI18n } from './i18n.js';

document.querySelector('#results-note').textContent = RESULTS_NOTE;
const [featured, ...families] = VARIANT_FAMILIES;
document.querySelector('#new-games').append(...featured.ids.map(card));
document.querySelector('#variant-families').append(...families.map((family) =>
  family.ids.length === 1 ? card(family.ids[0]) : section(family)));

initTheme();
initI18n();
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js'));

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
  if (TAGLINES[id]) node.append(element('span', 'variant-tagline', TAGLINES[id]));
  node.append(element('p', '', description(variantRules(id))), variantResults(id), element('div', 'variant-actions', bot, friend));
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
  const summary = element('summary', '', element('strong', '', title), element('small', '', blurb),
    element('span', 'variant-count', String(ids.length)));
  return element('details', 'variant-family', summary, element('div', 'variant-grid', ...ids.map(card)));
}
