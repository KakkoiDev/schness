import { VARIANT_FAMILIES } from './variant-catalog.js';
import { VARIANT_LABELS } from './variants.js';
import { VARIANT_RESULTS, resultShares, resultText } from './variant-results.js';
import { translateText } from './i18n.js';

/** Every variant, grouped, for a select. The page translator does not reach an optgroup's label. */
export function variantOptions() {
  return VARIANT_FAMILIES.map(({ title, ids }) => {
    const group = document.createElement('optgroup');
    group.label = translateText(title);
    group.append(...ids.map((id) => new Option(VARIANT_LABELS[id], id)));
    return group;
  });
}

/** How often each side won in the measured games: a bar, and the same in words. */
export function variantResults(id) {
  return resultRow(VARIANT_RESULTS[id]);
}

/** `counts`: games won by White, drawn, and won by Black. */
export function resultRow(counts) {
  const bar = document.createElement('div');
  bar.className = 'result-bar';
  bar.setAttribute('aria-hidden', 'true');
  bar.append(...resultShares(counts).map((share, index) => {
    const part = document.createElement('i');
    part.className = ['is-white', 'is-draw', 'is-black'][index];
    part.style.flexGrow = share;
    return part;
  }));
  const words = document.createElement('small');
  words.textContent = resultText(counts);
  const row = document.createElement('div');
  row.className = 'variant-results';
  row.append(bar, words);
  return row;
}
