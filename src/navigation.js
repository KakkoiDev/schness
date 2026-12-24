import { variantRules } from './variants.js';

const GAME_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createGameId(crypto = globalThis.crypto) {
  if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function gameRoute(search) {
  const params = new URLSearchParams(search);
  const gameId = params.get('game');
  const mode = params.get('mode');
  if (!GAME_ID.test(gameId ?? '') || !['bot', 'online'].includes(mode)) return null;
  const variant = params.get('variant') ?? 'canonical';
  if (!variantRules(variant)) return null;
  return { gameId, mode, variant };
}

export function gameUrl(base, mode, gameId = createGameId(), variant = 'canonical') {
  const url = new URL('game.html', base);
  url.search = '';
  url.hash = '';
  url.searchParams.set('game', gameId);
  url.searchParams.set('mode', mode);
  if (variant !== 'canonical') url.searchParams.set('variant', variant);
  return url.href;
}

/** Both players hold the match id, so both deal the same hidden armies from it. */
export function matchSeed(gameId) {
  return Number.parseInt(gameId.slice(0, 8), 16);
}

/**
 * A manifest shortcut cannot mint a match id, and game.html refuses a route
 * without one, so the shortcuts land on the lobby and say what to open.
 */
export function launchIntent(search) {
  const play = new URLSearchParams(search).get('play');
  return ['bot', 'online'].includes(play) ? play : null;
}
