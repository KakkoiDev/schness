/** Every ruleset the app plays as the codes `lab` takes: id, capture, flags, tempo:limits:capacity. */
import { VARIANT_IDS, variantRules } from '../src/variants.js';
import { engineRules } from '../src/deep-engine.js';

for (const id of VARIANT_IDS) {
  const { capture, flags, tempo, limits, capacity } = engineRules(variantRules(id));
  console.log(id, capture, flags, `${tempo}:${limits}:${capacity}`);
}
