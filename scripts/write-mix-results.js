/**
 * Writes src/mix-results.js from the games of `measure-rule-mixes.py`. A later file replaces an earlier one,
 * mix by mix, so give the weakest measurement first.
 *   node scripts/write-mix-results.js research/rule-mixes-v1/level-6.jsonl research/rule-mixes-v1/level-8.jsonl ...
 */
import { readFile, writeFile } from 'node:fs/promises';
import { mixId } from '../src/variants.js';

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
const found = {};
for (const file of process.argv.slice(2)) for (const line of (await readFile(file, 'utf8')).trim().split('\n')) {
  const { mix, level, won: [white, black, draw], actions } = JSON.parse(line);
  found[idOf(mix)] = [white, draw, black, actions, level];
}
const text = `// Written by scripts/write-mix-results.js. White wins, draws, Black wins, actions in a typical game, bot level.
export const MIX_RESULTS = Object.freeze({
${Object.keys(found).sort().map((id) => `  '${id}': [${found[id].join(', ')}],`).join('\n')}
});
`;
await writeFile(new URL('../src/mix-results.js', import.meta.url), text);
console.log(`${Object.keys(found).length} mixes`);
