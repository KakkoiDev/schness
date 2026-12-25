/**
 * Writes src/mix-results.js from the games of `measure-rule-mixes.py`. A later file replaces an earlier one,
 * mix by mix, so give the weakest measurement first. Reports of `measure-king-starts.js` end in .json.
 *   node scripts/write-mix-results.js research/rule-mixes-v1/level-6.jsonl research/rule-mixes-v1/level-8.jsonl ...
 */
import { readFile, writeFile } from 'node:fs/promises';
import { mixChoices, mixId } from '../src/variants.js';

const LETTERS = {
  two: { turn: '2' }, 'two-different': { turn: 'd' }, keep: { capture: 'k' }, gone: { capture: 'g' }, turn: { capture: 't' }, shove: { capture: 's' },
  crossing: { crossing: 'x' }, line: { line: 'l' }, 'crossing+line': { crossing: 'x', line: 'l' }, army: { army: 'a' },
  'black-king-first': { balance: 'b' }, 'black-draws': { balance: 'w' },
};
export function idOf([turn, capture, drops, goal, start, balance]) {
  // "mate" names a kind of drop and also the plain goal, so the drops are read apart.
  return mixId(Object.assign({ quiet: {}, check: { drops: 'c' }, mate: { drops: 'm' } }[drops],
    ...[turn, capture, goal, start, balance].map((word) => LETTERS[word])));
}
if (process.argv.length < 3) throw new Error("Name the files to read.");
const found = {}, kings = {}, files = process.argv.slice(2);
for (const file of files.filter((name) => name.endsWith('.jsonl'))) for (const line of (await readFile(file, 'utf8')).trim().split('\n')) {
  const { mix, level, won: [white, black, draw], actions } = JSON.parse(line);
  const row = found[idOf(mix)] = [white, draw, black, actions, level];
  // These games start from random kings, so who places first changes nothing in them.
  if (mix[5] === 'none') found[idOf([...mix.slice(0, 5), 'black-king-first'])] = row;
}
for (const file of files.filter((name) => name.endsWith('.json'))) {
  for (const [name, { again }] of Object.entries(JSON.parse(await readFile(file, 'utf8')).report)) {
    const [id, , level, first] = name.split(' '), chosen = mixChoices(id);
    if (first === 'black' && chosen.balance) continue; // draws to Black and Black's king first are one switch
    kings[mixId(first === 'black' ? { ...chosen, balance: 'b' } : chosen)] = [Math.round(again), Number(level)];
  }
}
const text = `// Written by scripts/write-mix-results.js. White wins, draws, Black wins, actions in a typical game, bot level.
export const MIX_RESULTS = Object.freeze({
${Object.keys(found).sort().map((id) => `  '${id}': [${found[id].join(', ')}],`).join('\n')}
});
// White's score when both players place their kings well, bot level.
export const MIX_KINGS = Object.freeze({
${Object.keys(kings).sort().map((id) => `  '${id}': [${kings[id].join(', ')}],`).join('\n')}
});
`;
await writeFile(new URL('../src/mix-results.js', import.meta.url), text);
console.log(`${Object.keys(found).length} mixes`);
