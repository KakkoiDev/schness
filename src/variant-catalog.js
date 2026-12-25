import { DEFAULT_VARIANT, DOUBLE_VARIANTS, variantRules } from './variants.js';

// How players browse the rulesets in `variants.js`: families, in the order they are offered.
export const VARIANT_FAMILIES = Object.freeze([
  { id: 'games', title: 'Games', blurb: 'The same pieces and board, a different game.',
    ids: [DEFAULT_VARIANT, 'double-time', 'turncoat', 'four-in-line', 'over-the-edge', 'canonical'] },
  { id: 'double', title: 'A faster Double time', blurb: 'Drops that give check, and ways to keep it fair.', 
    // Picking a side came out unfair when bots really played it, so it is not a candidate any more.
    ids: Object.keys(DOUBLE_VARIANTS).sort((a, b) => /pick|fair/.test(a) - /pick|fair/.test(b)) },
  { id: 'captures', title: 'Captured pieces', blurb: 'Keep what you take, or lose it for good.',
    ids: ['permanent-loss-quiet', 'permanent-loss-checking',
      ...[3, 4, 5, 6].flatMap((size) => [`capture-bank-${size}-quiet`, `capture-bank-${size}-checking`])] },
  { id: 'drops', title: 'Drops that give check', blurb: 'Most games never allow them. These do, with limits.',
    ids: ['unrestricted', 'no-drop-mate', 'limited-check', 'cooldown', 'quiet-return', 'grace',
      'first-turn-quiet', 'protected-first-turn', 'protected-opening', 'protected-recurring', 'mutual-one', 'mutual-two',
      'home-half-check', 'distant-check', 'supported-check', 'countercheck-only', 'knight-check', 'bishop-check', 'rook-check'] },
  { id: 'setup', title: 'Armies on the board first', blurb: 'Every piece is placed before the first move.',
    ids: ['setup-white-quiet', 'setup-white-checking', 'setup-black-quiet', 'setup-black-checking', 'hidden-quiet', 'hidden-checking'] },
]);

/** The games and puzzles each game has of its own: files in `data/`. */
const COLLECTIONS = Object.freeze({ [DEFAULT_VARIANT]: 'standard-', 'double-time': 'double-time-', canonical: '' });
export const collectionFile = (id, kind) => (Object.hasOwn(COLLECTIONS, id) ? `./data/${COLLECTIONS[id]}${kind}.json` : null);

export const TAGLINES = Object.freeze({
  [DEFAULT_VARIANT]: 'Two different pieces every turn',
  'double-time': 'Two actions every turn',
  turncoat: 'Attack a piece and it joins you',
  'four-in-line': 'Line up all four pieces to win',
  'over-the-edge': 'Shove pieces off the board',
  canonical: 'One action a turn, captures go back',
});

export function variantHref(id) {
  return `./watch.html?variant=${id}`;
}

/** Opens the invitation dialog with this variant chosen. */
export function inviteHref(id) {
  return `./index.html?variant=${id}#online`;
}

/** The variant a link asks for, if it is not the game everyone plays. Only such a link shows a page's `data-lab` parts. */
export function labVariant(search) {
  const id = new URLSearchParams(search).get('variant');
  return id !== DEFAULT_VARIANT && (id === 'random' || variantRules(id)) ? id : null;
}

export function openLab() {
  for (const part of document.querySelectorAll('[data-lab]')) part.hidden = false;
}
