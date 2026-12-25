export const RESULTS_NOTE = 'Measured over 400 games of the level 5 bot against itself, each after four random actions. A game still going after 200 actions counts as a draw. A random start can favour whoever plays the fifth action. People’s results will differ.';

/** Games won by White, drawn, and won by Black, from `scripts/measure-variant-results.js`. */
export const VARIANT_RESULTS = Object.freeze({
  canonical: [10, 380, 10],
  'mix-dkcx': [222, 1, 177],
  'double-time': [185, 0, 215],
  'double-fair': [209, 2, 189],
  'double-no-mate': [190, 0, 210],
  'double-checks': [204, 0, 196],
  'double-checks-pick': [211, 0, 189],
  'double-checks-black-first': [212, 0, 188],
  'double-checks-one-each': [367, 0, 33],
  'double-checks-two-each': [45, 0, 355],
  'double-checks-quiet-start': [200, 0, 200],
  'double-checks-after-drop': [244, 0, 156],
  'double-checks-after-two': [192, 0, 208],
  'double-checks-once': [200, 0, 200],
  'double-pick': [203, 0, 197],
  turncoat: [249, 101, 50],
  'four-in-line': [78, 267, 55],
  'over-the-edge': [169, 208, 23],
  'permanent-loss-quiet': [125, 257, 18],
  'permanent-loss-checking': [194, 177, 29],
  'capture-bank-3-quiet': [301, 26, 73],
  'capture-bank-3-checking': [317, 39, 44],
  'capture-bank-4-quiet': [285, 23, 92],
  'capture-bank-4-checking': [298, 50, 52],
  'capture-bank-5-quiet': [284, 24, 92],
  'capture-bank-5-checking': [309, 15, 76],
  'capture-bank-6-quiet': [284, 24, 92],
  'capture-bank-6-checking': [309, 15, 76],
  'home-half-check': [128, 258, 14],
  'distant-check': [155, 225, 20],
  'supported-check': [322, 39, 39],
  'countercheck-only': [17, 373, 10],
  'knight-check': [18, 368, 14],
  'bishop-check': [12, 378, 10],
  'rook-check': [35, 358, 7],
  unrestricted: [329, 4, 67],
  'protected-recurring': [259, 47, 94],
  'protected-opening': [284, 20, 96],
  'first-turn-quiet': [392, 6, 2],
  'protected-first-turn': [331, 33, 36],
  'mutual-one': [363, 13, 24],
  'mutual-two': [226, 121, 53],
  'limited-check': [51, 322, 27],
  cooldown: [172, 186, 42],
  'no-drop-mate': [323, 9, 68],
  grace: [307, 64, 29],
  'quiet-return': [21, 365, 14],
  'setup-white-quiet': [21, 372, 7],
  'setup-white-checking': [224, 111, 65],
  'setup-black-quiet': [3, 355, 42],
  'setup-black-checking': [32, 76, 292],
  'hidden-quiet': [28, 368, 4],
  'hidden-checking': [282, 68, 50],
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
 * drawn, the figures come from a second, larger run, and White still scores 45 to 55 when both players place
 * their kings well. The most even first, by the worse of the two.
 */
export function fairMixes(results, kings) {
  const lean = ([white, draw, black]) => Math.abs((white + draw / 2) / (white + draw + black) - .5);
  const worse = (id) => Math.max(lean(results[id]), Math.abs(kings[id][0] / 100 - .5));
  return Object.keys(results).filter((id) => {
    const [white, draw, black, , level] = results[id], games = white + draw + black;
    return level === 8 && kings[id]?.[1] === 8 && games >= 400 && draw * 5 <= games && worse(id) <= .0501;
  }).sort((a, b) => worse(a) - worse(b));
}
