import test from 'node:test';
import assert from 'node:assert/strict';
import { VARIANT_IDS, VARIANT_LABELS, resolveVariant, variantRules, variantSettings } from '../src/variants.js';
import { pairMoves } from '../src/history.js';

test('random variants choose complete known presets and links retain the resolved identity', () => {
  assert.equal(resolveVariant('random',()=>0),VARIANT_IDS[0]);
  for(let i=0;i<VARIANT_IDS.length;i++) assert.equal(resolveVariant('random',()=>(i+.5)/VARIANT_IDS.length),VARIANT_IDS[i]);
  for(const id of VARIANT_IDS) {
    const rules=variantRules(id); assert.ok(rules); assert.ok(VARIANT_LABELS[id]);
    assert.deepEqual(variantSettings(`?variant=${id}&seed=4294967295`),{id,seed:4294967295,rules});
  }
  assert.throws(()=>variantSettings('?variant=unsupported'));
  assert.throws(()=>variantSettings('?variant=canonical&seed=-1'));
  assert.equal(variantSettings('').id,'mix-dkcx');
});

test('replay columns respect actual movers when Black starts normal play after setup', () => {
  const entries=[{ply:1,mover:'white'},{ply:2,mover:'black'},{ply:3,mover:'black'},{ply:4,mover:'white'}];
  const rows=pairMoves(entries);
  assert.deepEqual(rows,[{number:1,white:[entries[0]],black:[entries[1],entries[2]]},{number:2,white:[entries[3]],black:[]}]);
});
