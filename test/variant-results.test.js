import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { VARIANT_IDS } from '../src/variants.js';
import { RESULTS_NOTE, VARIANT_RESULTS, fairMixes, resultShares, resultText, resultVerdict } from '../src/variant-results.js';
import { translateText } from '../src/i18n.js';

test('every variant shows the results that were measured for it', async () => {
  const report = JSON.parse(await readFile(new URL('../research/variant-results-l5.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(VARIANT_RESULTS).sort(), [...VARIANT_IDS].sort());
  for (const id of VARIANT_IDS) {
    const { white, draw, black } = report.results[id];
    assert.deepEqual(VARIANT_RESULTS[id], [white, draw, black], id);
    assert.equal(white + draw + black, report.games, id);
  }
  assert.match(RESULTS_NOTE, new RegExp(`\\b${report.games} games\\b.*level ${report.level}\\b`));
});

test('the verdict in words follows the shares', () => {
  assert.equal(resultVerdict('double-time'), 'Even sides');
  assert.equal(resultVerdict('canonical'), 'Mostly draws');
  assert.equal(resultVerdict('turncoat'), 'Favours White');
  assert.equal(resultVerdict('setup-black-checking'), 'Favours Black');
  for (const id of VARIANT_IDS) assert.notEqual(translateText(resultVerdict(id), 'ja'), resultVerdict(id), id);
});

test('shares are whole percentages that add up to 100', () => {
  for (const id of VARIANT_IDS) assert.equal(resultShares(VARIANT_RESULTS[id]).reduce((a, b) => a + b), 100, id);
  assert.match(resultText(VARIANT_RESULTS.canonical), /^Bot vs bot: White wins \d+% · Draw \d+% · Black wins \d+%$/);
  assert.notEqual(translateText(resultText(VARIANT_RESULTS.canonical), 'ja'), resultText(VARIANT_RESULTS.canonical));
  assert.notEqual(translateText(RESULTS_NOTE, 'ja'), RESULTS_NOTE);
});

test('a mix is called fair only at level 8, over 400 games, and with kings placed well', () => {
  const even = [200, 0, 200, 25, 8];
  const results = { good: even, better: [204, 0, 196, 25, 8], short: [50, 0, 50, 25, 8], weak: [200, 0, 200, 25, 6],
    drawn: [150, 100, 150, 25, 8], kings: even, unchecked: even, early: even };
  const kings = { good: [53, 8], better: [51, 8], short: [50, 8], weak: [50, 8], drawn: [50, 8], kings: [35, 8], early: [50, 6] };
  assert.deepEqual(fairMixes(results, kings), ['better', 'good']);
  assert.notEqual(translateText('With kings placed well, White scores 51% at level 8.', 'ja'), 'With kings placed well, White scores 51% at level 8.');
});
