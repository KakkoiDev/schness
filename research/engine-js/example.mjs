/** One position as both engines hold it: the figures in docs/engine-old-vs-new-2026-12-25.md. `node example.mjs [file]` saves it for `ops`. */
import {writeFileSync} from 'node:fs';
import v8 from 'node:v8';
import {boardMasks, masksInCheck} from '../../src/board-masks.js';
import {decodeMove, engineRules} from '../../src/deep-engine.js';
import * as R from '../../src/rules.js';
import * as P from './position.js';
import {newGame} from './search.js';

const NAMES = {k: 'king', r: 'rook', b: 'bishop', n: 'knight'};
const position = R.createPosition({
  board: [...'.k.......R.n...K'].map((c) => c === '.' ? null : {owner: c < 'a' ? 'white' : 'black', piece: NAMES[c.toLowerCase()]}),
  banks: {white: ['bishop', 'knight'], black: ['rook', 'bishop']}, turn: 'black',
  rules: {allowCheckingDrops: false, experiment: 'capture-bank', bankCapacity: 6},
});
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify([position]));
const name = (i) => 'abcd'[i & 3] + (4 - (i >> 2));
const hex = (x, digits = 4) => `0x${(x >>> 0).toString(16).padStart(digits, '0')}`, bits = (x, n) => x.toString(2).padStart(n, '0');
const grid = (f) => [0, 1, 2, 3].map((y) => `${4 - y}  ${[0, 1, 2, 3].map((x) => f(y * 4 + x)).join(' ')}`).join('\n') + '\n   a b c d';
const mask = (m) => `${hex(m)} = ${bits(m, 16).replace(/(.{4})(?=.)/g, '$1 ')}\n${grid((i) => m >> i & 1 ? '1' : '.')}`;
const say = (title, text) => console.log(`\n## ${title}\n${text}`);

say('Board', grid((i) => { const o = position.board[i]; return !o ? '.' : (o.owner === 'white' ? (x) => x.toUpperCase() : (x) => x)(Object.keys(NAMES).find((k) => NAMES[k] === o.piece)); }));
say('Old: JavaScript object', `${JSON.stringify(position)}\nkey, ${R.positionKey(position).length} letters: ${R.positionKey(position)}`);
v8.setFlagsFromString('--expose-gc');
const collect = (await import('node:vm')).runInNewContext('gc'), kept = Array(20000).fill(null);
collect();
const before = process.memoryUsage().heapUsed;
for (let i = 0; i < kept.length; i++) kept[i] = R.createSearchPosition(position);
collect();
console.log(`bytes for one copy: ${Math.round((process.memoryUsage().heapUsed - before) / kept.length)}`);

newGame(engineRules(position.rules));
P.load(position);
const low = P.key(0);
say('New: numbers', ['white', 'black'].map((side, s) => `${side}: ${['king', 'rook', 'bishop', 'knight'].map((p, i) => `${p} ${hex(P.masks[s * 4 + i])}`).join(', ')}; all ${hex(P.masks[8 + s])}; reserve R B N ${[...P.bytes.subarray(20 + s * 3, 23 + s * 3)]}`).join('\n')
  + `\nturn ${P.bytes[P.TURN]}, phase ${P.bytes[P.PHASE]}, more ${P.bytes[P.MORE]}, memory ${P.masks[P.MEMORY]}\n32 bytes: ${Buffer.from(P.bytes.subarray(0, 32)).toString('hex').replace(/(.{4})(?=.)/g, '$1 ')}\nkey: ${hex(P.high[0], 8)}${hex(low, 8).slice(2)}`);
const occupied = P.masks[8] | P.masks[9], rook = P.first(P.masks[1]), king = P.first(P.masks[4]), slides = P.slide(0, rook, occupied);
say('White rook', mask(P.masks[1]));
say('Occupied squares', mask(occupied));
say(`Rook on ${name(rook)} (square ${rook}) attacks: slide[rook][${rook}][${hex(occupied)}]`, `${mask(slides)}\nand not White's own: ${hex(slides & ~P.masks[8])}`);
const seen = P.slide(0, king, occupied);
say(`Is the king on ${name(king)} (square ${king}) in check?`, `slide[rook][${king}][${hex(occupied)}] = ${mask(seen)}\n& White's rook ${hex(P.masks[1])} = ${hex(seen & P.masks[1])}\n${P.inCheck(0, 1)}, and the old one says ${masksInCheck(boardMasks(position.board), 'black')}`);
const n = P.legal(0), list = Array.from(P.moves.subarray(0, n));
say('Legal moves', `${n}: ${list.map((m) => `${hex(m)} ${JSON.stringify(decodeMove(m))}`).join('\n   ')}\nold: ${R.legalActions(position).length}`);
const block = list.find((m) => decodeMove(m).from === 11);
P.play(0, block, 1);
say('One move', `${hex(block)} = ${block} = ${bits(block, 11).replace(/(..)(....)(.....)/, '$1 $2 $3')}\npiece ${block >> 9}, to ${block >> 5 & 15} (${name(block >> 5 & 15)}), from ${block & 31} (${name(block & 31)})\nblack knight before ${hex(P.masks[7])}, after ${hex(P.masks[23])}, flipped ${hex(P.masks[7] ^ P.masks[23])}; still in check: ${P.inCheck(1, 1)}`);
