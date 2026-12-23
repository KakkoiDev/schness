/**
 * Plays the deep engine against the pinned Fairy-Stockfish build in one Chromium page, one thread each.
 *   node scripts/run-deep-fairy.js --output FILE [--millis 100] [--deep-millis 90] [--starts 16] [--part 0/1] [--plies 0]
 * Rules are the six-slot capture bank with quiet drops, the only Schness rules Fairy can also play.
 * `--plies` adds that many seeded random actions after the kings, so repeats of one start differ.
 */
import {chromium} from '@playwright/test';
import {createServer} from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {extname, resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((x) => x.trim().split(' ')));
const here = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const millis = Number(args.millis ?? 100), deepMillis = Number(args['deep-millis'] ?? 90), starts = Number(args.starts ?? 16);
const [part, parts] = (args.part ?? '0/1').split('/').map(Number), plies = Number(args.plies ?? 0), seed = Number(args.seed ?? 1);
const types = {'.js': 'text/javascript', '.html': 'text/html', '.wasm': 'application/wasm'};
const server = createServer(async (request, response) => {
  try {
    const path = resolve(here, '.' + new URL(request.url, 'http://x').pathname);
    if (!path.startsWith(here + '/')) throw Error('outside');
    const body = await readFile(path);
    response.writeHead(200, {'content-type': types[extname(path)] ?? 'text/plain', 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp'});
    response.end(body);
  } catch { response.writeHead(404).end(); }
}).listen(0, '127.0.0.1');
await new Promise((done) => server.on('listening', done));
const browser = await chromium.launch(), games = [];
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(0);
  await page.goto(`http://127.0.0.1:${server.address().port}/research/fairy-match-v1/harness.html`);
  await page.evaluate(async () => {
    await ready;
    sf.FS.writeFile('/variant.ini', await (await fetch('/research/fairy-match-v1/variant.ini')).text());
    for (const c of ['Use NNUE value false', 'Threads value 1', 'Hash value 16', 'Move Overhead value 0', 'VariantPath value /variant.ini', 'UCI_Variant value schnessbench']) sf.postMessage('setoption name ' + c);
    await command('isready', /^readyok/);
  });
  const tasks = Array.from({length: starts}, (_, index) => ['white', 'black'].map((color) => ({index, color}))).flat().filter((_, i) => i % parts === part);
  for (const task of tasks) {
    const game = await page.evaluate(async ({task, millis, deepMillis, plies, seed}) => {
      const r = await import('/src/rules.js'), {deepEngine, engineRules} = await import('/src/deep-engine.js');
      const rules = {allowCheckingDrops: false, experiment: 'capture-bank', bankCapacity: 6};
      window.deep ??= await deepEngine(await (await fetch('/assets/deep.wasm')).arrayBuffer());
      deep.newGame(engineRules(rules));
      const codes = {king: 'k', rook: 'r', bishop: 'b', knight: 'n'}, square = (i) => 'abcd'[i % 4] + (4 - (i >> 2));
      const uci = (a) => (a.type === 'drop' ? codes[a.piece].toUpperCase() + '@' + square(a.to) : square(a.from) + square(a.to));
      const fen = (p) => [0, 1, 2, 3].map((y) => [0, 1, 2, 3].map((x) => {
        const o = p.board[y * 4 + x];
        return o ? (o.owner === 'white' ? codes[o.piece].toUpperCase() : codes[o.piece]) : '1';
      }).join('').replace(/1+/g, (x) => x.length)).join('/') + '[' + p.banks.white.map((x) => codes[x].toUpperCase()).join('') + p.banks.black.map((x) => codes[x]).join('') + '] ' + p.turn[0] + ' - - 0 1';
      let s = seed * 7919 + task.index * 104729;
      const random = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      const past = [], actions = [], moves = [], log = [];
      let p = r.createInitialPosition(rules);
      const play = (a) => { p = r.applyAction(p, a); actions.push(r.actionKey(a)); past.push(p); };
      play({type: 'place-king', to: 12 + task.index % 4});
      play({type: 'place-king', to: (task.index >> 2) % 4});
      for (let i = 0; i < plies && !r.getResult(p); i++) { const l = r.legalActions(p); play(l[Math.floor(random() * l.length)]); }
      const start = fen(p), opening = actions.length;
      sf.postMessage('ucinewgame'); sf.postMessage('setoption name Clear Hash');
      await command('isready', /^readyok/);
      let result;
      while (!(result = r.getResult(p)) && actions.length < 200) {
        const legal = r.legalActions(p), t = performance.now();
        let action, note;
        if (p.turn === task.color) {
          const found = deep.think(past, deepMillis);
          action = found.action;
          note = {deep: true, ms: performance.now() - t, depth: found.completedDepth, nodes: found.nodes, score: found.score};
        } else {
          sf.postMessage('position fen ' + start + (moves.length ? ' moves ' + moves.join(' ') : ''));
          const out = await command('go movetime ' + millis, /^bestmove /), best = out.find((x) => x.startsWith('bestmove ')).split(' ')[1];
          action = legal.find((a) => uci(a) === best);
          const info = out.filter((x) => /^info depth .* nodes /.test(x) && !/bound /.test(x)).at(-1);
          note = {deep: false, ms: performance.now() - t, depth: Number(info?.match(/ depth (\d+)/)?.[1]), nodes: Number(info?.match(/ nodes (\d+)/)?.[1]), score: info?.match(/score (\S+ \S+)/)?.[1]};
        }
        if (!action) throw Error('No legal action from ' + (note?.deep ? 'deep' : 'fairy'));
        moves.push(uci(action));
        log.push(note);
        play(action);
      }
      return {...task, opening, result: result ?? {type: 'draw', reason: 'ply-limit'}, actions, log};
    }, {task, millis, deepMillis, plies, seed});
    games.push(game);
    console.log(`${task.color} ${task.index}: ${game.result.winner ? (game.result.winner === task.color ? 'WIN' : 'loss') : 'draw'} ${game.result.reason} ${game.actions.length}`);
    await writeFile(args.output, games.map((g) => JSON.stringify(g)).join('\n') + '\n');
  }
} finally { await browser.close(); server.close(); }
const count = (color, f) => games.filter((g) => g.color === color && f(g)).length, median = (v) => v.sort((a, b) => a - b)[v.length >> 1];
for (const color of ['white', 'black']) console.log(`deep as ${color}: ${count(color, (g) => g.result.winner === color)} wins, ${count(color, (g) => g.result.winner && g.result.winner !== color)} losses, ${count(color, (g) => !g.result.winner)} draws`);
for (const deep of [true, false]) {
  const notes = games.flatMap((g) => g.log).filter((n) => n.deep === deep), ms = notes.reduce((a, n) => a + n.ms, 0);
  console.log(deep ? 'deep ' : 'fairy', 'ms/move', (ms / notes.length).toFixed(1), 'median depth', median(notes.map((n) => n.depth || 0)), 'nodes/ms', Math.round(notes.reduce((a, n) => a + (n.nodes || 0), 0) / ms));
}
