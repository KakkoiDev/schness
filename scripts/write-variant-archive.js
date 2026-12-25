/**
 * Writes `src/variant-archive.js`: the October screens of rules the app cannot play, from their archived results.
 *   node scripts/write-variant-archive.js
 */
import { readFile, writeFile } from 'node:fs/promises';

const PIECES = { R: 'rook', B: 'bishop', N: 'knight' };
const WAITS = { 1: 'captures wait 1 turn', 2: 'captures wait 2 turns', weighted: 'captured rooks wait 4 turns, others 3' };
// Already playable on the page, or the unchanged rules a screen was compared with.
const PLAYABLE = /^(canonical|mutual-two|bank-\d-quiet|army-RBN|quiet-delay-0|control-delay-1-1)$/;
const OPTIONS = {
  'delay-1-0': ['pieces that go back are ready at once'], 'delay-1-2': ['pieces that go back wait 2 turns'],
  'five-check': ['five checks win'], 'three-check': ['three checks win'], 'center-hold': ['a king held in the centre wins'],
  'home-half-drops': ['drops on your own half only'], 'sliders-range-2': ['rooks and bishops reach two squares'],
  'mandatory-captures': ['you must capture if you can'],
};

function bank(id) {
  const [, size, rest] = id.match(/^bank-(\d)-(.*)$/), parts = [];
  const wait = rest.match(/^delay-(\w+)/), both = rest.match(/mutual-(\d)/), mirrored = rest.match(/mirrored-(\w+)/);
  if (wait) parts.push(WAITS[wait[1]]);
  if (both) parts.push(`drops may check after ${both[1] === '2' ? 'two' : 'three'} each`);
  if (rest.includes('check-cooldown')) parts.push('no two checking drops in a row');
  if (rest.includes('earlyQuiet')) parts.push('no check on a first turn');
  if (rest.includes('whiteHome')) parts.push('White’s first drop on White’s half');
  if (mirrored) parts.push(`both open with a mirrored ${mirrored[1]}`);
  return { size, parts };
}
const waits = (id) => (id.endsWith('delay-1') ? [WAITS[1]] : []);

const GROUPS = [
  { id: 'banks', data: 'balance-v1-2026-10-24', keep: /^bank/, title: 'Capture banks', blurb: 'Captures join your reserve, up to a limit.' },
  { id: 'options', data: 'variant-options-v1-2026-10-25', parts: (id) => OPTIONS[id], title: 'New goals and moves', blurb: 'A reserve of 4, captures wait 1 turn, and one more change.' },
  { id: 'charges', data: 'check-charge-v1-2026-10-25', title: 'Charged checks', blurb: 'A checking drop costs a charge. Other turns earn one back.',
    parts: (id) => [id.includes('charges-1') ? 'one charge at most' : `up to ${id.match(/\d/)[0]} charges`, ...waits(id)] },
  { id: 'policy', data: 'drop-policy-cooldown-v1-2026-10-25', title: 'Checking drops with a waiting reserve', blurb: 'A reserve of 4, with and without the wait.',
    parts: (id) => [id.startsWith('quiet') ? 'quiet drops' : id.startsWith('checking') ? 'checking drops' : 'no drop mate', ...waits(id)] },
  { id: 'armies', data: 'armies-v1-2026-10-24', title: 'Other armies', blurb: 'Classic, with a different set of pieces for both sides.',
    parts: (id) => [[...id.slice(5)].map((letter) => PIECES[letter]).join(', ')] },
  { id: 'home', data: 'home-setup-v1-2026-10-24', title: 'Armies on the home row', blurb: 'Take turns filling your own row before play.',
    parts: (id) => [id.endsWith('checking') ? 'checking drops' : 'quiet drops'] },
];

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const groups = [];
for (const { id, data, keep, parts, title, blurb } of GROUPS) {
  const rates = JSON.parse(await readFile(new URL(`../research/data/${data}/rates.json`, import.meta.url)));
  const rows = [];
  for (const rate of rates.filter((each) => !PLAYABLE.test(each.id) && (!keep || keep.test(each.id)))) {
    const counts = [rate.white, rate.draws, rate.black];
    const { size, parts: words } = keep ? bank(rate.id) : { parts: parts(rate.id) };
    // Reserves of 4, 5 and 6 often play exactly the same games.
    const same = size && rows.find((row) => row.words.join() === words.join() && row.counts.join() === counts.join());
    if (same) same.sizes.push(size); else rows.push({ sizes: size ? [size] : [], words, counts });
  }
  rows.sort((a, b) => a.sizes.join().localeCompare(b.sizes.join()));
  groups.push({ id, title, blurb, rows: rows.map(({ sizes, words, counts }) => {
    const all = sizes.length ? [`Reserve of ${sizes.length > 2 ? `${sizes[0]} to ${sizes.at(-1)}` : sizes.join(' or ')}`, ...words] : words;
    return { rule: all.map((part, i) => (i ? part : capital(part))), counts };
  }) });
}
const lines = groups.map(({ rows, ...group }) => `  { ${Object.entries(group).map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join(', ')}, rows: [\n${
  rows.map(({ rule, counts }) => `    [${JSON.stringify(rule)}, ${JSON.stringify(counts)}],`).join('\n')}\n  ] },`);
await writeFile(new URL('../src/variant-archive.js', import.meta.url), `// Written by scripts/write-variant-archive.js. Rules screened in October by an older bot, looking four actions ahead.
/** Each row is what changed, then games won by White, drawn, and won by Black. */
export const VARIANT_ARCHIVE = Object.freeze([
${lines.join('\n')}
]);
export const ARCHIVE_COUNT = ${groups.reduce((sum, { rows }) => sum + rows.length, 0)};
`);
