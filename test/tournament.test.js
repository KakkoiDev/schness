import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TOURNAMENT_AI,
  TOURNAMENT_RULES,
  buildResearchPlan,
  playTournamentGame,
  seededRandom,
  startingKings,
  tournamentRules,
} from '../src/tournament.js';
import { bufferNeeded, resultLabel } from '../src/watch.js';

test('the tournament PRNG and transcripts are reproducible', () => {
  const one = seededRandom(42);
  const two = seededRandom(42);
  assert.deepEqual([one(), one(), one()], [two(), two(), two()]);
  const options = { index: 0, seed: 42, white: 'learning', black: 'learning', maxPlies: 8 };
  assert.deepEqual(playTournamentGame(options), playTournamentGame(options));
});

test('the sixteen opening combinations are balanced before repeating', () => {
  const combinations = new Set(Array.from({ length: 16 }, (_, index) => JSON.stringify(startingKings(index))));
  assert.equal(combinations.size, 16);
  assert.deepEqual(startingKings(16), startingKings(0));
});

test('a research set balances levels, colors, and all king placements', () => {
  const plan = buildResearchPlan(1);
  assert.equal(plan.length, 80);
  for (const matchup of ['sharp-sharp', 'sharp-steady', 'steady-sharp', 'sharp-learning', 'learning-sharp']) {
    const games = plan.filter((game) => `${game.white}-${game.black}` === matchup);
    assert.equal(games.length, 16, matchup);
    assert.deepEqual(games.map((game) => game.opening), Array.from({ length: 16 }, (_, index) => index));
  }
  assert.equal(buildResearchPlan(13).length, 1040);
});

test('the spectator maintains a bounded ten-move rolling buffer', () => {
  assert.equal(bufferNeeded(0, 0), 10);
  assert.equal(bufferNeeded(3, 10), 3);
  assert.equal(bufferNeeded(4, 14), 0);
  assert.equal(bufferNeeded(4, 20), 0);
  assert.equal(bufferNeeded(4, 5, true), 0);
});

test('a tournament transcript is self-contained and bounded', () => {
  const game = playTournamentGame({ index: 5, seed: 7, white: 'learning', black: 'steady', maxPlies: 6 });
  assert.equal(game.schema, 3);
  assert.equal(game.transcript.length, 6);
  assert.equal(game.result.reason, 'ply-limit');
  assert.deepEqual(game.startingKings, { white: 'b1', black: 'b4' });
  assert.ok(game.transcript.every((entry) => entry.action && entry.notation && entry.resultingKey));
  assert.equal(game.finalPosition.board.length, 16);
  assert.equal(game.engines.white.version, 6);
  assert.equal(game.engines.black.depth, 3);
  assert.deepEqual(game.ruleset, { allowCheckingDrops: false });
});

test('tournament games record and preserve the checking-drops variant', () => {
  const options = {
    index: 2,
    seed: 91,
    white: 'learning',
    black: 'learning',
    maxPlies: 12,
    allowCheckingDrops: true,
  };
  const game = playTournamentGame(options);
  assert.deepEqual(game, playTournamentGame(options));
  assert.deepEqual(game.ruleset, { allowCheckingDrops: true });
  assert.equal(game.finalPosition.rules.allowCheckingDrops, true);
  assert.ok(tournamentRules(game.ruleset).some((rule) => rule.includes('may give check')));
});

test('tournament metadata records the rules and Sharp v7 behavior', () => {
  assert.ok(TOURNAMENT_RULES.some((rule) => rule.includes('threefold repetition')));
  assert.deepEqual(TOURNAMENT_AI.sharp, {
    version: 7,
    depth: 4,
    behavior: 'Reversible alpha-beta/PVS with proved non-king legality, stack-reused masks, count-only mobility, linked continuations, bounded tables, aspiration windows and history ordering; deep search; among equally scored moves, prefers the resulting position seen fewer times, while retaining a draw that avoids a worse score.',
  });
});

test('every way a watched game can end has its own words', () => {
  assert.equal(resultLabel(null), '');
  assert.equal(resultLabel({ type: 'win', winner: 'white', reason: 'checkmate' }), 'White wins by checkmate');
  assert.equal(resultLabel({ type: 'win', winner: 'black', reason: 'four-in-line' }), 'Black wins by four in line');
  assert.equal(resultLabel({ type: 'draw', reason: 'threefold-repetition' }), 'Draw by threefold repetition');
  assert.equal(resultLabel({ type: 'draw', reason: 'stalemate' }), 'Draw by stalemate');
  assert.equal(resultLabel({ type: 'draw', reason: 'other' }), 'Draw');
});
