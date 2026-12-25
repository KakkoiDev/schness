/**
 * What the data layout brings, and what Rust brings: the same positions through five engines, under the Fairy
 * benchmark's rules. Builds the native ones first; the numbers are those of docs/engine-old-vs-new-2026-12-25.md.
 *   node scripts/bench-deep-engine.js [--positions 24] [--millis 100] [--shallow 6] [--deep 10] [--repeats 5]
 * About a minute and a half on one core. CARGO_TARGET_DIR says where to build, as for cargo.
 */
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), self = fileURLToPath(import.meta.url);
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
const sum = (list) => list.reduce((a, b) => a + b, 0);
const COMPETITIVE = {profile: 'competitive', quiescenceDepth: 6, cacheEvaluation: true};

/** An engine that searches one position to a depth, or until its time is up. */
const open = {
  async 'old layout, JavaScript'() {
    const {analyzeAction} = await import('../src/bot.js');
    return (position, depth, millis) => analyzeAction(position, {...COMPETITIVE, depth, ...(millis && {maxMillis: millis})});
  },
  async 'new layout, JavaScript'() {
    const {newGame, think} = await import('../research/engine-js/search.js'), {engineRules} = await import('../src/deep-engine.js');
    return (position, depth, millis = 1e9) => { newGame(engineRules(position.rules)); return () => think([position], millis, depth); };
  },
  async 'new layout, WebAssembly'() {
    const {deepEngine, engineRules} = await import('../src/deep-engine.js'), engine = await deepEngine();
    return (position, depth, millis = 1e9) => { engine.newGame(engineRules(position.rules)); return () => engine.think([position], millis, depth); };
  },
};
/** One search. The new engines first empty their table, which is not timed, and return the rest as a function. */
async function measure(search, position, depth, millis, ready = () => {}) {
  let start = performance.now(), found = search(position, depth, millis);
  if (typeof found === 'function') { ready(); start = performance.now(); found = found(); }
  found = await found;
  return {nodes: found.nodes, depth: found.completedDepth, ms: performance.now() - start, score: found.score};
}

if (process.argv[2] === '--cold') {
  // A fresh process: the time until the engine can think, and its first search.
  const [, , , name, file, index, depth, millis] = process.argv, position = JSON.parse(readFileSync(file))[index];
  const start = performance.now(), search = await open[name]();
  let ready = performance.now() - start;
  const found = await measure(search, position, Number(depth), Number(millis) || undefined, () => { ready = performance.now() - start; });
  console.log(JSON.stringify({ready, ...found}));
  process.exit();
}

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ').map((v, i) => i ? Number(v) : v)));
const {positions: wanted, millis, shallow, deep, repeats} = {positions: 24, millis: 100, shallow: 6, deep: 10, repeats: 5, ...args};
const R = await import('../src/rules.js'), {nativeEngine} = await import('./native-engine-client.js');
const rules = {allowCheckingDrops: false, experiment: 'capture-bank', bankCapacity: 6}, positions = [];
let s = 11;
const random = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
while (positions.length < wanted) {
  let p = R.createInitialPosition(rules);
  for (let i = 0, length = 6 + positions.length % 12; i <= length && !R.getResult(p); i++) {
    const l = R.legalActions(p);
    p = R.applyAction(p, l[Math.floor(random() * l.length)]);
  }
  if (!R.getResult(p)) positions.push(p);
}
const folder = mkdtempSync(join(tmpdir(), 'schness-bench-')), file = join(folder, 'positions.json');
writeFileSync(file, JSON.stringify(positions));
function binary(crate, name) {
  execFileSync('cargo', ['build', '--release', '--locked', '--quiet', '--manifest-path', join(root, crate, 'Cargo.toml')], {stdio: 'inherit'});
  return join(resolve(process.env.CARGO_TARGET_DIR ?? join(root, crate, 'target')), 'release', name);
}
const ops = binary('research/engine-operations', 'ops'), old = nativeEngine(binary('engine-rust', 'schness-engine'));
const run = (command, ...list) => execFileSync(command, list.map(String), {encoding: 'utf8', maxBuffer: 1 << 26});

/** Every engine on every position: {name: [{nodes, depth, ms, score}]}. */
const engines = {};
for (const name in open) engines[name] = await open[name]();
engines['old layout, Rust native'] = (position, depth, time) => old.request('schness-v1', position, {...COMPETITIVE, depth, ...(time && {maxMillis: time})});
const NATIVE = 'new layout, Rust native', NEW = ['new layout, JavaScript', 'new layout, WebAssembly', NATIVE];
const ORDER = ['old layout, JavaScript', 'old layout, Rust native', ...NEW];
async function all(names, depth, time) {
  const rows = Object.fromEntries(names.map((name) => [name, []]));
  for (const p of positions) for (const name of names) if (name !== NATIVE) rows[name].push(await measure(engines[name], p, depth, time));
  if (names.includes(NATIVE)) rows[NATIVE] = run(ops, file, depth, time ?? 1e9).trim().split('\n').map((l) => { const [nodes, d, ms, score] = l.split(' ').map(Number); return {nodes, depth: d, ms, score}; });
  return rows;
}
/** Total milliseconds of each run over all positions, and the middle one. */
async function fixed(names, depth, repeats) {
  const runs = [];
  for (let i = 0; i < repeats; i++) runs.push(await all(names, depth));
  for (const [i] of positions.entries()) {
    const [first, ...rest] = names.filter((name) => NEW.includes(name)).map((name) => runs[0][name][i]);
    for (const x of rest) if (x.nodes !== first.nodes || x.score !== first.score) throw new Error(`Different searches at depth ${depth}, position ${i}`);
  }
  return Object.fromEntries(names.map((name) => {
    const times = runs.map((rows) => sum(rows[name].map((x) => x.ms))), nodes = sum(runs[0][name].map((x) => x.nodes));
    return [name, {ms: middle(times), low: Math.min(...times), high: Math.max(...times), nodes, speed: nodes / middle(times)}];
  }));
}
const round = (x) => x >= 100 ? Math.round(x) : Number(x.toPrecision(3));
const show = (title, names, columns) => {
  console.log(`\n${title}`);
  console.table(Object.fromEntries(names.map((name) => [name, Object.fromEntries(Object.entries(columns).map(([label, f]) => [label, f(name)]))])));
};
const times = (table) => ({'ms, middle run': (n) => round(table[n].ms), 'lowest to highest': (n) => `${round(table[n].low)} to ${round(table[n].high)}`,
  'positions looked at': (n) => table[n].nodes, 'positions per ms': (n) => round(table[n].speed)});

await all(ORDER.filter((name) => name !== NATIVE), shallow - 1);
const near = await fixed(ORDER, shallow, 3);
show(`All ${wanted} positions, ${shallow} actions ahead`, ORDER, times(near));
const far = await fixed(NEW, deep, repeats);
show(`All ${wanted} positions, ${deep} actions ahead`, NEW, times(far));
const timed = await all(ORDER, 40, millis);
show(`${millis} ms a position`, ORDER, {'positions per ms': (n) => round(sum(timed[n].map((x) => x.nodes)) / sum(timed[n].map((x) => x.ms))), 'median depth': (n) => middle(timed[n].map((x) => x.depth))});

const some = positions.map((_, i) => i).filter((i) => i % 3 === 0), cold = {}, level = {};
for (const name of ORDER) if (open[name]) {
  cold[name] = some.map((i) => JSON.parse(run(process.execPath, self, '--cold', name, file, i, 40, millis)));
  level[name] = some.map((i) => JSON.parse(run(process.execPath, self, '--cold', name, file, i, 5, 0)));
}
show(`The first search of a fresh process, ${some.length} positions`, Object.keys(cold), {
  'ms to get ready': (n) => round(middle([...cold[n], ...level[n]].map((x) => x.ready))),
  [`positions per ms, first ${millis} ms`]: (n) => round(middle(cold[n].map((x) => x.nodes / x.ms))),
  'the same, warmed up': (n) => round(middle(some.map((i) => timed[n][i].nodes / timed[n][i].ms))),
  'median depth, first and warm': (n) => `${middle(cold[n].map((x) => x.depth))}, ${middle(some.map((i) => timed[n][i].depth))}`,
  'ms for a first level 5 move': (n) => round(middle(level[n].map((x) => x.ms))),
});

const operations = {};
for (const [language, text] of [['JavaScript', run(process.execPath, join(root, 'research/engine-operations/operations.mjs'), file)], ['Rust', run(ops, file)]]) {
  for (const [, age, name, ns] of text.matchAll(/^(old|new): (.+?) +([\d.]+) ns/gm)) (operations[name.replace(/ (and undo )?a move.*/, ' a move')] ??= {})[`${age}, ${language}`] = Number(ns);
}
console.log('\nNanoseconds for one operation');
console.table(operations);
old.close();
rmSync(folder, {recursive: true});
