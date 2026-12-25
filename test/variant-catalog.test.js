import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { TAGLINES, VARIANT_FAMILIES, labVariant, variantHref } from '../src/variant-catalog.js';
import { DEFAULT_VARIANT, HOUSE_VARIANTS, VARIANT_IDS, VARIANT_LABELS, description, variantRules } from '../src/variants.js';
import { translateText } from '../src/i18n.js';

const PAGES = ['index.html', 'game.html', 'watch.html', 'variants.html', 'library.html', 'puzzles.html'];
const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('every variant is in exactly one family, and the games come first', () => {
  assert.deepEqual(VARIANT_FAMILIES.flatMap(({ ids }) => ids).sort(), [...VARIANT_IDS].sort());
  assert.deepEqual([...VARIANT_FAMILIES[0].ids].sort(), [DEFAULT_VARIANT, ...Object.keys(HOUSE_VARIANTS), 'canonical'].sort());
  assert.equal(VARIANT_FAMILIES[0].ids[0], DEFAULT_VARIANT);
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

test('only a link that names another variant opens the lab', () => {
  for (const search of ['', '?variant=mix-dkcx', '?variant=nonsense', '?variant=mix-dkcx&seed=4', '?position=library']) assert.equal(labVariant(search), null, search);
  for (const id of ['canonical', 'double-time', 'turncoat', 'random']) assert.equal(labVariant(`?variant=${id}`), id);
});

test('no page but the lab links to the lab, or shows a variant menu before a script opens it', async () => {
  for (const page of PAGES.filter((name) => name !== 'variants.html')) {
    const html = await read(page);
    for (const [link] of html.matchAll(/<a [^>]*variants\.html[^>]*>/g)) assert.match(link, /data-lab hidden/, page);
    for (const [, label] of html.matchAll(/(<label[^>]*>)(?:(?!<\/label>)[\s\S])*?<select id="[a-z]+-variant"/g)) assert.match(label, /data-lab hidden/, page);
  }
});

test('all six pages carry the same destinations', async () => {
  for (const page of PAGES) {
    const nav = (await read(page)).match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0];
    assert.deepEqual([...nav.matchAll(/href="([^"]+)"/g)].map(([, href]) => href),
      ['./index.html#online', './watch.html', './puzzles.html', './library.html'], page);
  }
});

test('the variants page is kept for offline use', async () => {
  const sw = await read('sw.js');
  assert.match(sw, /'\.\/variants\.html'/);
});
