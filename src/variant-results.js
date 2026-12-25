export const RESULTS_NOTE = 'Measured over 400 games of the level 5 bot against itself, each after four random actions. A game still going after 200 actions counts as a draw. A random start can favour whoever plays the fifth action. People’s results will differ.';

/** Games won by White, drawn, and won by Black, from `scripts/measure-variant-results.js`. */
export const VARIANT_RESULTS = Object.freeze({
  canonical: [47, 318, 35],
  'double-time': [207, 0, 193],
  'double-fair': [209, 0, 191],
  'double-no-mate': [204, 0, 196],
  'double-checks': [210, 0, 190],
  'double-checks-pick': [214, 0, 186],
  'double-checks-black-first': [205, 0, 195],
  'double-checks-one-each': [373, 0, 27],
  'double-checks-two-each': [46, 0, 354],
  'double-checks-quiet-start': [193, 0, 207],
  'double-checks-after-drop': [241, 0, 159],
  'double-checks-after-two': [190, 0, 210],
  'double-checks-once': [203, 0, 197],
  'double-pick': [223, 2, 175],
  turncoat: [246, 87, 67],
  'four-in-line': [156, 147, 97],
  'over-the-edge': [167, 181, 52],
  'permanent-loss-quiet': [123, 262, 15],
  'permanent-loss-checking': [179, 189, 32],
  'capture-bank-3-quiet': [276, 25, 99],
  'capture-bank-3-checking': [305, 44, 51],
  'capture-bank-4-quiet': [281, 17, 102],
  'capture-bank-4-checking': [285, 47, 68],
  'capture-bank-5-quiet': [281, 17, 102],
  'capture-bank-5-checking': [301, 20, 79],
  'capture-bank-6-quiet': [281, 17, 102],
  'capture-bank-6-checking': [301, 20, 79],
  'home-half-check': [117, 250, 33],
  'distant-check': [179, 200, 21],
  'supported-check': [324, 44, 32],
  'countercheck-only': [35, 336, 29],
  'knight-check': [32, 341, 27],
  'bishop-check': [24, 361, 15],
  'rook-check': [48, 336, 16],
  unrestricted: [329, 2, 69],
  'protected-recurring': [258, 36, 106],
  'protected-opening': [281, 24, 95],
  'first-turn-quiet': [389, 6, 5],
  'protected-first-turn': [319, 44, 37],
  'mutual-one': [357, 15, 28],
  'mutual-two': [206, 102, 92],
  'limited-check': [69, 276, 55],
  cooldown: [173, 174, 53],
  'no-drop-mate': [323, 9, 68],
  grace: [290, 53, 57],
  'quiet-return': [42, 327, 31],
  'setup-white-quiet': [59, 304, 37],
  'setup-white-checking': [201, 109, 90],
  'setup-black-quiet': [35, 287, 78],
  'setup-black-checking': [48, 57, 295],
  'hidden-quiet': [46, 331, 23],
  'hidden-checking': [241, 106, 53],
});

/** White, draw and Black as whole percentages that add up to 100. */
export function resultShares(counts) {
  const total = counts.reduce((sum, count) => sum + count);
  const shares = counts.map((count) => Math.floor(count * 100 / total));
  const byRemainder = [0, 1, 2].sort((a, b) => counts[b] * 100 % total - counts[a] * 100 % total);
  for (let left = 100 - shares.reduce((sum, share) => sum + share), i = 0; left > 0; left -= 1, i += 1) shares[byRemainder[i]] += 1;
  return shares;
}

export function resultText(counts) {
  const [white, draw, black] = resultShares(counts);
  return `Bot vs bot: White wins ${white}% · Draw ${draw}% · Black wins ${black}%`;
}

/** The same in words. Within ten points the sides are even; with half the games drawn, that is what matters most. */
export function resultVerdict(id) { return verdict(VARIANT_RESULTS[id]); }
export function verdict(counts) {
  const [white, draw, black] = resultShares(counts);
  if (draw >= 50) return 'Mostly draws';
  if (Math.abs(white - black) <= 10) return 'Even sides';
  return white > black ? 'Favours White' : 'Favours Black';
}

/**
 * The mixes level 8 finds fair: White scores 45 to 55 of 100 with draws as halves, at most one game in five is
 * drawn, and the figures come from a second, larger run. The most even first.
 */
export function fairMixes(results) {
  const lean = ([white, draw, black]) => Math.abs((white + draw / 2) / (white + draw + black) - .5);
  return Object.keys(results).filter((id) => {
    const [white, draw, black, , level] = results[id], games = white + draw + black;
    return level === 8 && games >= 400 && draw * 5 <= games && lean(results[id]) <= .05;
  }).sort((a, b) => lean(results[a]) - lean(results[b]));
}
