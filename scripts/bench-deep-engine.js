/**
 * What each engine reaches in the same time on the same positions, under the Fairy benchmark's rules.
 *   node scripts/bench-deep-engine.js [--millis 100] [--positions 24]
 */
import {analyzeAction} from '../src/bot.js';
import * as R from '../src/rules.js';
import {deepEngine, engineRules} from '../src/deep-engine.js';
import {nativeEngine} from './native-engine-client.js';
import {fileURLToPath} from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
const millis = Number(args.millis ?? 100), wanted = Number(args.positions ?? 24);
const rules = {allowCheckingDrops: false, experiment: 'capture-bank', bankCapacity: 6};
let s = 11;
const random = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const lines = [];
while (lines.length < wanted) {
  let p = R.createInitialPosition(rules);
  const line = [p], length = 6 + lines.length % 12;
  while (line.length <= length && !R.getResult(p)) { const l = R.legalActions(p); p = R.applyAction(p, l[Math.floor(random() * l.length)]); line.push(p); }
  if (!R.getResult(p)) lines.push(line);
}
const deep = await deepEngine(), old = nativeEngine(fileURLToPath(new URL('../engine-rust/target/release/schness-engine', import.meta.url)));
const options = {profile: 'competitive', depth: 40, maxMillis: millis, quiescenceDepth: 6, cacheEvaluation: true};
const engines = {
  'JavaScript (JIT)': (line) => analyzeAction(line.at(-1), options),
  'engine-rust, native': (line) => old.request('schness-v1', line.at(-1), options),
  'engine-deep, WebAssembly': (line) => { deep.newGame(engineRules(rules)); return deep.think(line, millis); },
};
for (const line of lines.slice(0, 4)) for (const run of Object.values(engines)) await run(line);
const rows = Object.fromEntries(Object.keys(engines).map((name) => [name, {ms: 0, nodes: 0, depths: []}]));
for (const line of lines) for (const [name, run] of Object.entries(engines)) {
  const t = performance.now(), found = await run(line), row = rows[name];
  row.ms += performance.now() - t; row.nodes += found.nodes; row.depths.push(found.completedDepth);
}
old.close();
console.table(Object.fromEntries(Object.entries(rows).map(([name, {ms, nodes, depths}]) => [name, {'nodes per ms': Math.round(nodes / ms), 'median depth': depths.sort((a, b) => a - b)[depths.length >> 1]}])));
