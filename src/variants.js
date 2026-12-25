// The rulesets, for research, the Bot Arena and online matches.
export const VARIANTS = Object.freeze({
  'permanent-loss-quiet': {allowCheckingDrops:false,experiment:'permanent-loss'},
  'permanent-loss-checking': {allowCheckingDrops:true,experiment:'permanent-loss'},
  ...Object.fromEntries([3,4,5,6].flatMap(bankCapacity => [false, true].map(allowCheckingDrops => [`capture-bank-${bankCapacity}-${allowCheckingDrops ? 'checking' : 'quiet'}`, { allowCheckingDrops, experiment: 'capture-bank', bankCapacity }]))),
  ...Object.fromEntries(['home-half-check', 'distant-check', 'supported-check', 'countercheck-only', 'knight-check', 'bishop-check', 'rook-check'].map(experiment => [experiment, { allowCheckingDrops: true, experiment }])),
  'first-turn-quiet': { allowCheckingDrops: true, experiment: 'first-turn-quiet' },
  'protected-first-turn': { allowCheckingDrops: true, experiment: 'protected-first-turn' },
  'mutual-one': { allowCheckingDrops: true, experiment: 'mutual-one' },
  'mutual-two': { allowCheckingDrops: true, experiment: 'mutual-two' },
  'limited-check': { allowCheckingDrops: true, experiment: 'limited-check' },
  cooldown: { allowCheckingDrops: true, experiment: 'cooldown' },
  'no-drop-mate': { allowCheckingDrops: true, experiment: 'no-drop-mate' },
  ...Object.fromEntries([false, true].map(allowCheckingDrops => [
    `hidden-${allowCheckingDrops ? 'checking' : 'quiet'}`,
    { allowCheckingDrops, experiment: 'setup', setup: true, firstPlayer: 'white', hiddenSetup: true },
  ])),
  canonical: { allowCheckingDrops: false },
  unrestricted: { allowCheckingDrops: true },
  'protected-recurring': { allowCheckingDrops: true, experiment: 'protected-recurring' },
  'protected-opening': { allowCheckingDrops: true, experiment: 'protected-opening' },
  grace: { allowCheckingDrops: true, experiment: 'grace' },
  'quiet-return': { allowCheckingDrops: true, experiment: 'quiet-return' },
  ...Object.fromEntries(['white', 'black'].flatMap(firstPlayer => [false, true].map(allowCheckingDrops => [
    `setup-${firstPlayer}-${allowCheckingDrops ? 'checking' : 'quiet'}`,
    { allowCheckingDrops, experiment: 'setup', setup: true, firstPlayer },
  ]))),
});

/**
 * Games to play rather than drop rules to measure. Kept out of `VARIANTS`,
 * which is also the list the native Rust engine and its contract must cover.
 */
export const HOUSE_VARIANTS = Object.freeze({
  'double-time': { allowCheckingDrops: false, experiment: 'double-time', bankCapacity: 6 },
  turncoat: { allowCheckingDrops: false, experiment: 'turncoat' },
  'four-in-line': { allowCheckingDrops: false, experiment: 'four-in-line' },
  'over-the-edge': { allowCheckingDrops: false, experiment: 'shove' },
});

const CHECKING_DOUBLE = { allowCheckingDrops: true, experiment: 'double-time', bankCapacity: 6 };
/** Double time with one or two switches changed: the hunt for a faster game that is still fair. */
export const DOUBLE_VARIANTS = Object.freeze({
  'double-fair': { ...CHECKING_DOUBLE, dropLimit: 'no-drop-mate', kings: 'one-for-both' },
  'double-no-mate': { ...CHECKING_DOUBLE, dropLimit: 'no-drop-mate' },
  'double-checks': CHECKING_DOUBLE,
  'double-checks-pick': { ...CHECKING_DOUBLE, kings: 'one-for-both' },
  'double-checks-black-first': { ...CHECKING_DOUBLE, kings: 'black-first' },
  'double-checks-one-each': { ...CHECKING_DOUBLE, opening: 'both-one' },
  'double-checks-two-each': { ...CHECKING_DOUBLE, opening: 'both-two' },
  'double-checks-quiet-start': { ...CHECKING_DOUBLE, dropLimit: 'first-turn-quiet' },
  'double-checks-after-drop': { ...CHECKING_DOUBLE, dropLimit: 'protected-opening' },
  'double-checks-after-two': { ...CHECKING_DOUBLE, dropLimit: 'mutual-two' },
  'double-checks-once': { ...CHECKING_DOUBLE, dropLimit: 'limited-check' },
  'double-pick': { ...CHECKING_DOUBLE, allowCheckingDrops: false, kings: 'one-for-both' },
});

/**
 * A game put together from switches. Its id is `mix-` and one letter for each switch that is on, in this order,
 * so the same rules always have the same id: `mix-2kcx` is two actions, keep captures, drops may check, crossing.
 */
export const MIX_SWITCHES = Object.freeze({
  turn: { 2: { turn: 'two' }, d: { turn: 'two-different' } },
  capture: { k: { capture: 'keep' }, g: { capture: 'gone' }, t: { capture: 'turn' }, s: { capture: 'shove' } },
  drops: { c: { allowCheckingDrops: true, dropLimit: 'no-drop-mate' }, m: { allowCheckingDrops: true } },
  crossing: { x: { crossing: true } },
  line: { l: { line: true } },
  army: { a: { setup: true, firstPlayer: 'white' } },
  balance: { b: { kings: 'black-first' }, w: { draws: 'black' } },
});
/** Mixes that already had a name keep it, and the results and saved games that go with it. */
const NAMED_MIXES = Object.freeze({
  '': 'canonical', k: 'capture-bank-6-quiet', km: 'capture-bank-6-checking', g: 'permanent-loss-quiet', gm: 'permanent-loss-checking',
  t: 'turncoat', s: 'over-the-edge', l: 'four-in-line', c: 'no-drop-mate', m: 'unrestricted',
  a: 'setup-white-quiet', ma: 'setup-white-checking',
  '2k': 'double-time', '2kc': 'double-no-mate', '2km': 'double-checks', '2kmb': 'double-checks-black-first',
});

const MIX_NAMES = Object.freeze({
  turn: { 2: 'Two actions', d: 'Two different pieces' },
  capture: { k: 'Keep captures', g: 'Captures leave', t: 'Turncoat', s: 'Shove' },
  drops: { c: 'Drops may check', m: 'Drops may mate' },
  crossing: { x: 'King crossing' }, line: { l: 'Four in line' }, army: { a: 'Armies first' },
  balance: { b: 'Black’s king first', w: 'Draws to Black' },
});

/** Why these switches cannot go together, or null. */
export function mixClash({ turn, line, army, balance }) {
  if (army && line) return 'A placed army is already four in a line.';
  if (turn && balance === 'w') return 'Two actions a turn hardly ever end in a draw.';
  return null;
}

/** `chosen` holds a letter or nothing for each of `MIX_SWITCHES`. */
export function mixId(chosen) {
  const code = Object.keys(MIX_SWITCHES).map((name) => chosen[name] ?? '').join('');
  return NAMED_MIXES[code] ?? `mix-${code}`;
}

/** The switches behind an id, or null for a game they cannot make. */
export function mixChoices(id) {
  let rest = Object.keys(NAMED_MIXES).find((code) => NAMED_MIXES[code] === id) ?? /^mix-(\w+)$/.exec(id ?? '')?.[1];
  if (rest === undefined) return null;
  const chosen = {};
  for (const [name, letters] of Object.entries(MIX_SWITCHES)) {
    if (!rest || !Object.hasOwn(letters, rest[0])) continue;
    chosen[name] = rest[0];
    rest = rest.slice(1);
  }
  return rest || mixClash(chosen) || mixId(chosen) !== id ? null : chosen;
}

const mixes = new Map();
function mixRules(id) {
  if (!mixes.has(id)) {
    const chosen = mixChoices(id);
    if (!chosen) return undefined;
    mixes.set(id, Object.freeze(Object.assign({ allowCheckingDrops: false, experiment: 'mix' },
      chosen.capture === 'k' ? { bankCapacity: 6 } : {}, ...Object.entries(chosen).map(([name, letter]) => MIX_SWITCHES[name][letter]))));
  }
  return mixes.get(id);
}

export function variantRules(id) {
  return HOUSE_VARIANTS[id] ?? DOUBLE_VARIANTS[id] ?? VARIANTS[id] ?? mixRules(id);
}

export function variantName(id) {
  if (VARIANT_LABELS[id] || !mixRules(id)) return VARIANT_LABELS[id];
  const chosen = mixChoices(id);
  return Object.keys(chosen).map((name) => MIX_NAMES[name][chosen[name]]).join(' · ');
}

const DROP_LIMITS = {
  'no-drop-mate': 'Drops may give check, but not checkmate.',
  'first-turn-quiet': 'Drops may give check and checkmate, except in a player’s first action.',
  'protected-opening': 'Drops may give check and checkmate once the opponent has dropped a piece.',
  'mutual-two': 'Drops may give check and checkmate once both players have dropped two different pieces.',
  'limited-check': 'Drops may give check and checkmate, but only once per player.',
};
const KING_ORDERS = {
  'black-first': ' Black places a king first, then White.',
  'one-for-both': ' White places both kings, then Black picks a side. White’s side starts; if Black takes it, the kings trade files and Black starts.',
};
const OPENINGS = {
  'both-one': ' Each player’s first turn has one action.',
  'both-two': ' White’s first turn has two actions too.',
};

/** Only what differs from Double time. */
function doubleDescription({ allowCheckingDrops, dropLimit, kings, opening }) {
  const drops = !allowCheckingDrops ? 'Drops may not give check.' : DROP_LIMITS[dropLimit] ?? 'Drops may give check and checkmate.';
  return `Double time, with a change. ${drops}${KING_ORDERS[kings] ?? ''}${OPENINGS[opening] ?? ''}`;
}

function mixDescription(rules) {
  const captures = {
    keep: 'You keep what you capture.', gone: 'Captured pieces leave the game for good.',
    turn: 'Nobody captures. After you move a piece, every enemy piece it attacks joins your side, except the king.',
    shove: 'Captures shove the taken piece one step further. Off the board it is gone for good; onto another piece it goes back to its owner. A knight always shoves a piece off the board.',
  };
  return [
    rules.kings && 'Black places a king first, then White.',
    rules.setup && 'Every piece is placed, without giving check, before anything moves.',
    rules.turn ? 'Two actions every turn, but White’s very first turn has only one.' : 'One action every turn.',
    rules.turn === 'two-different' && 'The two actions must use different pieces.',
    rules.turn && 'Giving check ends your turn at once.',
    captures[rules.capture] ?? 'Captured pieces go back to their owner.',
    !rules.allowCheckingDrops ? 'Drops may not give check.' : DROP_LIMITS[rules.dropLimit] ?? 'Drops may give check and checkmate.',
    'Checkmate wins.',
    rules.crossing && 'So does a king that reaches the far row.',
    rules.line && 'So do all four of your pieces in one row, column or long diagonal.',
    rules.turn && 'Repeating a position a third time loses.',
    rules.draws && 'Every draw is a win for Black.',
  ].filter(Boolean).join(' ');
}

export function description(rules) {
  switch (rules.experiment) {
    case 'mix': return mixDescription(rules);
    case 'double-time': if (rules.allowCheckingDrops || rules.kings || rules.opening) return doubleDescription(rules);
      return 'Two actions every turn: move, drop, or both. White’s very first turn has only one. Giving check ends your turn at once. You keep what you capture: it joins your reserve and does not go back to its owner. Drops may not give check. Win by checkmate; repeating a position a third time loses.';
    case 'turncoat': return 'Nobody captures. After you move a piece, every enemy piece it attacks joins your side, except the king. Drops turn nothing and may not give check. Win by checkmate.';
    case 'four-in-line': return 'Get all four of your pieces, king included, into one row, column or long diagonal to win. Checkmate wins too. Captures return to their owner, and drops may not give check.';
    case 'shove': return 'Captures shove. The taken piece is pushed one step further the same way. Off the board it is gone for good; onto another piece it returns to its owner’s reserve. A knight always shoves a piece off the board. Drops may not give check.';
    case 'permanent-loss': return `Captured pieces leave the game permanently; unused reserves can still deploy. Checking drops ${rules.allowCheckingDrops ? 'allowed' : 'forbidden'}.`;
    case 'capture-bank': return `Captured pieces join your bank up to ${rules.bankCapacity} held pieces; overflow returns to the captured side. Checking drops ${rules.allowCheckingDrops ? 'allowed' : 'forbidden'}.`;
    case 'home-half-check': return 'Checking drops allowed only onto your own half of the board.';
    case 'distant-check': return 'Checking drops must land at least two king-steps from the opposing king.';
    case 'supported-check': return 'Checking drops must be supported by another friendly piece, including the king; pinned supporters count.';
    case 'countercheck-only': return 'Checking drops allowed only when your king is already in check; the drop must also resolve that check.';
    case 'knight-check': return 'Only knights may give check on a drop; other pieces must drop quietly.';
    case 'bishop-check': return 'Only bishops may give check on a drop; other pieces must drop quietly.';
    case 'rook-check': return 'Only rooks may give check on a drop; other pieces must drop quietly.';
    case 'first-turn-quiet': return 'Each player’s first post-king turn forbids checking drops; later checking drops allowed.';
    case 'protected-first-turn': return 'Recurring lone-king protection plus a quiet first post-king turn for both players.';
    case 'mutual-one': return 'Checking drops unlock permanently for both players once each has deployed one piece besides the king.';
    case 'mutual-two': return 'Checking drops unlock permanently once each player has deployed two different pieces besides the king.';
    case 'limited-check': return 'Each player may make at most one checking drop per game.';
    case 'cooldown': return 'A checking drop must be followed on that player’s next turn by a move or quiet drop.';
    case 'no-drop-mate': return 'Checking drops allowed unless the drop immediately checkmates.';
    case 'protected-recurring': return 'Checking drops forbidden whenever the opponent has only a king deployed; protection returns after captures.';
    case 'protected-opening': return 'Checking drops forbidden until the opponent deploys a first piece besides the king; protection never returns.';
    case 'grace': return 'Checking drops permitted only after both players have completed three turns following king placement.';
    case 'quiet-return': return 'Same three-turn grace period; a piece that has previously been deployed can never check on a later drop.';
    case 'setup': {
      const drops = `After that, drops ${rules.allowCheckingDrops ? 'may' : 'may not'} give check.`;
      if (rules.hiddenSetup) return `Both armies are placed at random on their home rows and revealed together. Nobody starts in check, and White plays first. ${drops}`;
      return `Take turns placing every piece, without giving check, before anything moves. ${rules.firstPlayer === 'white' ? 'White' : 'Black'} then plays first. ${drops} If a piece has nowhere to go during setup, the game is a draw.`;
    }
    default: return `Captured pieces return to their owner. Drops ${rules.allowCheckingDrops ? 'may' : 'may not'} give check. Win by checkmate.`;
  }
}

export const VARIANT_LABELS = Object.freeze({
  'mix-dkcx': 'Standard',
  canonical: 'Classic',
  'double-time': 'Double time', turncoat: 'Turncoat', 'four-in-line': 'Four in line', 'over-the-edge': 'Over the edge',
  'double-fair': 'Double time · no drop mate, pick a side', 'double-no-mate': 'Double time · no drop mate',
  'double-checks': 'Double time · checking drops', 'double-checks-pick': 'Double time · checking drops, pick a side',
  'double-checks-black-first': 'Double time · checking drops, Black’s king first',
  'double-checks-one-each': 'Double time · checking drops, one action each to start',
  'double-checks-two-each': 'Double time · checking drops, two actions each to start',
  'double-checks-quiet-start': 'Double time · checking drops after your first action',
  'double-checks-after-drop': 'Double time · checking drops after theirs',
  'double-checks-after-two': 'Double time · checking drops after two each',
  'double-checks-once': 'Double time · one checking drop each', 'double-pick': 'Double time · pick a side',
  'permanent-loss-quiet': 'Permanent captures · quiet drops', 'permanent-loss-checking': 'Permanent captures · checking drops',
  ...Object.fromEntries([3,4,5,6].flatMap(n => [false,true].map(check => [`capture-bank-${n}-${check ? 'checking' : 'quiet'}`, `Capture bank ${n} · ${check ? 'checking' : 'quiet'} drops`]))),
  'home-half-check': 'Checking drops from home half', 'distant-check': 'Distant checking drops',
  'supported-check': 'Supported checking drops', 'countercheck-only': 'Counterchecking drops only',
  'knight-check': 'Knight checking drops only', 'bishop-check': 'Bishop checking drops only', 'rook-check': 'Rook checking drops only',
  unrestricted: 'Checking drops',
  'protected-recurring': 'Lone-king protection', 'protected-opening': 'Opening king protection',
  'first-turn-quiet': 'Quiet first turn', 'protected-first-turn': 'Quiet first turn + king protection',
  'mutual-one': 'Both deploy one', 'mutual-two': 'Both deploy two',
  'limited-check': 'One checking drop', cooldown: 'Checking-drop cooldown', 'no-drop-mate': 'No drop mate',
  grace: 'Three-turn grace', 'quiet-return': 'Quiet return drops',
  'setup-white-quiet': 'Full setup · quiet drops · White first',
  'setup-white-checking': 'Full setup · checking drops · White first',
  'setup-black-quiet': 'Full setup · quiet drops · Black first',
  'setup-black-checking': 'Full setup · checking drops · Black first',
  'hidden-quiet': 'Random hidden armies · quiet drops', 'hidden-checking': 'Random hidden armies · checking drops',
});
export const VARIANT_IDS = Object.freeze(Object.keys(VARIANT_LABELS));
export function resolveVariant(choice, random = Math.random) {
  if (choice === 'random') return VARIANT_IDS[Math.min(VARIANT_IDS.length - 1, Math.max(0, Math.floor(random() * VARIANT_IDS.length)))];
  if (!variantRules(choice)) throw new Error('Unknown game variant');
  return choice;
}
/** What a player gets without choosing. A match link with no variant is still Classic; see `gameRoute`. */
export const DEFAULT_VARIANT = 'mix-dkcx';

export function variantSettings(search) {
  const params = new URLSearchParams(search);
  const id = resolveVariant(params.get('variant') ?? DEFAULT_VARIANT);
  const seed = Number(params.get('seed') ?? 0);
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new Error('Invalid variant seed');
  return { id, seed, rules: variantRules(id) };
}
