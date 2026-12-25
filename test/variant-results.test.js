import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { VARIANT_IDS } from '../src/variants.js';
import { RESULTS_NOTE, VARIANT_RESULTS, resultShares, resultText, resultVerdict } from '../src/variant-results.js';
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
