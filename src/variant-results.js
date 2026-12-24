export const RESULTS_NOTE = 'Measured over 400 games of the level 5 bot against itself, each after four random actions. A game still going after 200 actions counts as a draw. People’s results will differ.';

/** Games won by White, drawn, and won by Black, from `scripts/measure-variant-results.js`. */
export const VARIANT_RESULTS = Object.freeze({
  canonical: [47, 318, 35],
  'double-time': [207, 0, 193],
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
export function resultShares(id) {
  const counts = VARIANT_RESULTS[id], total = counts.reduce((sum, count) => sum + count);
  const shares = counts.map((count) => Math.floor(count * 100 / total));
  const byRemainder = [0, 1, 2].sort((a, b) => counts[b] * 100 % total - counts[a] * 100 % total);
  for (let left = 100 - shares.reduce((sum, share) => sum + share), i = 0; left > 0; left -= 1, i += 1) shares[byRemainder[i]] += 1;
  return shares;
}

export function resultText(id) {
  const [white, draw, black] = resultShares(id);
  return `Bot vs bot: White wins ${white}% · Draw ${draw}% · Black wins ${black}%`;
}

/** The same in words. Within ten points the sides are even; with half the games drawn, that is what matters most. */
export function resultVerdict(id) {
  const [white, draw, black] = resultShares(id);
  if (draw >= 50) return 'Mostly draws';
  if (Math.abs(white - black) <= 10) return 'Even sides';
  return white > black ? 'Favours White' : 'Favours Black';
}
