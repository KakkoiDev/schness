// `initSettings` lived here and wired up a `#settings-dialog` that no page has
// had since communication settings moved into the match rail. It was the only
// DOM this module touched, which is why the layer table calls `settings` pure.

const RULES_KEY = 'schness-rules-seen';

/** Whether the rules have already been shown before a match. */
export function rulesSeen(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(RULES_KEY) === 'true';
  } catch {
    // Treat unreadable storage as unseen; showing the rules twice beats never.
    return false;
  }
}

export function setRulesSeen(seen, storage = globalThis.localStorage) {
  try { storage?.setItem(RULES_KEY, String(seen === true)); } catch { /* Keep playing. */ }
  return seen === true;
}

/** Level N searches N actions ahead with the deep engine; "deep" goes as far as its time allows. */
export const LEVELS = 10;
export const BOT_LEVELS = Object.freeze([...Array.from({ length: LEVELS }, (_, i) => `level ${i + 1}`), 'deep']);
/** The depths of the JavaScript bot: tournaments, the lobby demo, and the fallback. */
export const AI_DEPTHS = Object.freeze({ learning: 2, steady: 3, sharp: 4 });
const DEFAULT_DIFFICULTY = 'level 3';
const DIFFICULTY_KEY = 'schness-difficulty';
const PAUSE_KEY = 'schness-bot-pause';
const CLOCK_KEY = 'schness-clock';
const SOUND_KEY = 'schness-sound';
const LESSONS_KEY = 'schness-lessons';

export const DEFAULT_SOUND = Object.freeze({
  move: false, capture: false, deploy: false, check: false, haptics: false,
});

export function difficultyDepth(difficulty) {
  return AI_DEPTHS[difficulty] ?? AI_DEPTHS.steady;
}

export function botDifficulty(storage = globalThis.localStorage) {
  const stored = read(DIFFICULTY_KEY, storage);
  return BOT_LEVELS.includes(stored) ? stored : DEFAULT_DIFFICULTY;
}

export function setBotDifficulty(difficulty, storage = globalThis.localStorage) {
  const next = BOT_LEVELS.includes(difficulty) ? difficulty : DEFAULT_DIFFICULTY;
  write(DIFFICULTY_KEY, next, storage);
  return next;
}

/** Whether a bot waits a moment before each of its actions. */
export function botPause(storage = globalThis.localStorage) {
  return read(PAUSE_KEY, storage) !== 'false';
}

export function setBotPause(on, storage = globalThis.localStorage) {
  write(PAUSE_KEY, String(on), storage);
}

export function clockMode(storage = globalThis.localStorage) {
  return read(CLOCK_KEY, storage) ?? 'untimed';
}

export function setClockMode(mode, storage = globalThis.localStorage) {
  write(CLOCK_KEY, String(mode), storage);
  return mode;
}

/** The rules exercises that were finished, by id. */
export function finishedLessons(storage = globalThis.localStorage) {
  return new Set((read(LESSONS_KEY, storage) ?? '').split(' ').filter(Boolean));
}

export function finishLesson(id, storage = globalThis.localStorage) {
  write(LESSONS_KEY, [...finishedLessons(storage).add(id)].join(' '), storage);
}

export function normalizeSound(value) {
  const settings = { ...DEFAULT_SOUND };
  for (const key of Object.keys(DEFAULT_SOUND)) settings[key] = value?.[key] === true;
  return settings;
}

export function soundSettings(storage = globalThis.localStorage) {
  const stored = read(SOUND_KEY, storage);
  if (!stored) return { ...DEFAULT_SOUND };
  try {
    return normalizeSound(JSON.parse(stored));
  } catch {
    return { ...DEFAULT_SOUND };
  }
}

export function setSoundSettings(value, storage = globalThis.localStorage) {
  const settings = normalizeSound(value);
  write(SOUND_KEY, JSON.stringify(settings), storage);
  return settings;
}

function read(key, storage) {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key, value, storage) {
  try { storage?.setItem(key, value); } catch { /* Keep playing without storage. */ }
}
