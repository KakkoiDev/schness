import { analyzeAction } from './bot.js';
import { loadWasmBot } from './wasm-bot.js';

// Same moves either way. Until it loads, or if it never does, JavaScript answers.
let wasmBot = null;
loadWasmBot().then((bot) => { wasmBot = bot; }, () => {});
/** Exactly the options live play sends; anything else is research. */
const PLAY_FIELDS = new Set(['position', 'depth', 'repetitionAversion', 'request']);

self.addEventListener('message', ({ data }) => {
  const { position, rootTiePriority, kingEscapeGeometry, rootPrincipalVariation, forkThreatEvasions, reserveThreatEvaluation, reducePrincipalVariation, protectHistoryMoves, exchangeOrdering, stagedMoveSelection, cacheEvaluation, cacheQuiescence, reduceQuietDrops, profile, depth, strength, maxNodes, maxMillis, repetitionAversion, analyze = false, multiPv, quiescenceDepth, quiescenceEvasionDepth, quiescenceChecks, lateMoveReduction, request } = data;
  try {
    let quick = null;
    if (wasmBot && Object.keys(data).every((field) => PLAY_FIELDS.has(field))) {
      // A trapped module may hold a broken state, so it is not asked again.
      try { quick = wasmBot.choose(position, { depth, repetitionAversion }); } catch { wasmBot = null; }
    }
    if (quick) return self.postMessage({ action: quick.action, request });
    const analysis = analyzeAction(position, { ...(rootTiePriority===undefined?{}:{rootTiePriority}), ...(kingEscapeGeometry===undefined?{}:{kingEscapeGeometry}), ...(rootPrincipalVariation===undefined?{}:{rootPrincipalVariation}), ...(forkThreatEvasions===undefined?{}:{forkThreatEvasions}), ...(reserveThreatEvaluation===undefined?{}:{reserveThreatEvaluation}), ...(reducePrincipalVariation===undefined?{}:{reducePrincipalVariation}), ...(protectHistoryMoves===undefined?{}:{protectHistoryMoves}), ...(exchangeOrdering===undefined?{}:{exchangeOrdering}), ...(stagedMoveSelection===undefined?{}:{stagedMoveSelection}), ...(cacheEvaluation===undefined?{}:{cacheEvaluation}), ...(cacheQuiescence===undefined?{}:{cacheQuiescence}), ...(reduceQuietDrops===undefined?{}:{reduceQuietDrops}), ...(profile===undefined?{}:{profile}), ...(depth===undefined?{}:{depth}), ...(strength===undefined?{}:{strength}), ...(maxNodes===undefined?{}:{maxNodes}), ...(maxMillis===undefined?{}:{maxMillis}), ...(repetitionAversion===undefined?{}:{repetitionAversion}), ...(multiPv===undefined?{}:{multiPv}), ...(quiescenceDepth===undefined?{}:{quiescenceDepth}), ...(quiescenceEvasionDepth===undefined?{}:{quiescenceEvasionDepth}), ...(quiescenceChecks===undefined?{}:{quiescenceChecks}), ...(lateMoveReduction===undefined?{}:{lateMoveReduction}) });
    self.postMessage({ action: analysis.action, ...(analyze ? {analysis} : {}), request });
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error), request });
  }
});
