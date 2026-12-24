// How players browse the rulesets in `variants.js`: families, in the order they are offered.
export const VARIANT_FAMILIES = Object.freeze([
  { id: 'new', title: 'New games', blurb: 'The same pieces and board, a different game.',
    ids: ['double-time', 'turncoat', 'four-in-line', 'over-the-edge'] },
  { id: 'classic', title: 'Classic', blurb: 'The original game: one action a turn, and captures go back to their owner.', ids: ['canonical'] },
  { id: 'captures', title: 'Captured pieces', blurb: 'Keep what you take, or lose it for good.',
    ids: ['permanent-loss-quiet', 'permanent-loss-checking',
      ...[3, 4, 5, 6].flatMap((size) => [`capture-bank-${size}-quiet`, `capture-bank-${size}-checking`])] },
  { id: 'drops', title: 'Drops that give check', blurb: 'Classic never allows them. These do, with limits.',
    ids: ['unrestricted', 'no-drop-mate', 'limited-check', 'cooldown', 'quiet-return', 'grace',
      'first-turn-quiet', 'protected-first-turn', 'protected-opening', 'protected-recurring', 'mutual-one', 'mutual-two',
      'home-half-check', 'distant-check', 'supported-check', 'countercheck-only', 'knight-check', 'bishop-check', 'rook-check'] },
  { id: 'setup', title: 'Armies on the board first', blurb: 'Every piece is placed before the first move.',
    ids: ['setup-white-quiet', 'setup-white-checking', 'setup-black-quiet', 'setup-black-checking', 'hidden-quiet', 'hidden-checking'] },
]);

export const TAGLINES = Object.freeze({
  'double-time': 'Two actions every turn',
  turncoat: 'Attack a piece and it joins you',
  'four-in-line': 'Line up all four pieces to win',
  'over-the-edge': 'Shove pieces off the board',
});

export function variantHref(id) {
  return `./watch.html?variant=${id}`;
}

/** Opens the invitation dialog with this variant chosen. */
export function inviteHref(id) {
  return `./index.html?variant=${id}#online`;
}
