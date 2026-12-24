import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TAGLINES, VARIANT_FAMILIES, variantHref } from '../src/variant-catalog.js';
import { HOUSE_VARIANTS, VARIANT_IDS, VARIANT_LABELS, description, variantRules } from '../src/variants.js';
import { translateText } from '../src/i18n.js';

const PAGES = ['index.html', 'game.html', 'watch.html', 'variants.html', 'library.html', 'puzzles.html'];
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('every variant is in exactly one family, and the games come first', () => {
  assert.deepEqual(VARIANT_FAMILIES.flatMap(({ ids }) => ids).sort(), [...VARIANT_IDS].sort());
  assert.deepEqual([...VARIANT_FAMILIES[0].ids].sort(), [...Object.keys(HOUSE_VARIANTS), 'canonical'].sort());
  assert.equal(VARIANT_FAMILIES[0].ids[0], 'double-time');
  assert.deepEqual(Object.keys(TAGLINES).sort(), [...VARIANT_FAMILIES[0].ids].sort());
  assert.equal(variantHref('double-time'), './watch.html?variant=double-time');
});

test('everything the variant picker says has Japanese', () => {
  const copy = [
    ...VARIANT_FAMILIES.flatMap(({ title, blurb }) => [title, blurb]),
    ...Object.values(TAGLINES),
    ...VARIANT_IDS.flatMap((id) => [VARIANT_LABELS[id], description(variantRules(id))]),
  ];
  for (const text of copy) assert.notEqual(translateText(text, 'ja'), text, text);
});

test('a rule description is written for a player', () => {
  for (const id of VARIANT_IDS) {
    const text = description(variantRules(id));
    assert.doesNotMatch(text, /canonical|sampling|seeded|non-king|AI\b|setup-blocked/i, id);
    assert.doesNotMatch(text, /(^|\. )[a-z]/, `${id} starts a sentence in lower case`);
  }
});

test('all six pages carry the same destinations, Variants included', async () => {
  for (const page of PAGES) {
    const nav = (await read(page)).match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(([, href]) => href),
      ['./index.html#online', './watch.html', './variants.html', './puzzles.html', './library.html'], page);
  }
});

test('the variants page works offline as itself, not as the lobby', async () => {
  const sw = await read('sw.js');
  assert.match(sw, /'\.\/variants\.html'/);
  assert.match(sw, /endsWith\('\/variants\.html'\) \? '\.\/variants\.html'/);
});
