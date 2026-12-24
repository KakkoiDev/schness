import { VARIANT_LABELS, description, variantRules } from './variants.js';
import { TAGLINES, VARIANT_FAMILIES, variantHref } from './variant-catalog.js';
import { initTheme } from './theme.js';
import { initI18n } from './i18n.js';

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
  const link = element('a', 'variant-card btn', element('strong', '', VARIANT_LABELS[id]));
  link.href = variantHref(id);
  link.dataset.variant = 'secondary';
  if (TAGLINES[id]) link.append(element('span', 'variant-tagline', TAGLINES[id]));
  link.append(element('small', '', description(variantRules(id))));
  return link;
}

function section({ title, blurb, ids }) {
  const summary = element('summary', '', element('strong', '', title), element('small', '', blurb),
    element('span', 'variant-count', String(ids.length)));
  return element('details', 'variant-family', summary, element('div', 'variant-grid', ...ids.map(card)));
}
