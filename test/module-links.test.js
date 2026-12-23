import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';

const SRC = new URL('../src/', import.meta.url);

/** Names a module exports, read from its text because most of src/ needs a DOM to load. */
function exportsOf(source) {
  const names = new Set();
  for (const [, name] of source.matchAll(/^export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+([\w$]+)/gm)) names.add(name);
  for (const [, list] of source.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const item of list.split(',')) if (item.trim()) names.add(item.trim().split(/\s+as\s+/).at(-1));
  }
  return names;
}

function importsOf(source) {
  return [...source.matchAll(/^(?:import|export)\s*\{([^}]*)\}\s*from\s*['"](\.[^'"]+)['"]/gm)]
    .map(([, list, from]) => ({ from, names: list.split(',').map((item) => item.trim().split(/\s+as\s+/)[0]).filter(Boolean) }));
}

// A browser refuses to link a whole module graph over one missing name, so the page is dead while
// every unit test of the other modules still passes. PR #123 shipped watch.html in that state.
test('every name imported between src modules is exported by its target', async () => {
  const missing = [];
  let checked = 0;
  for (const file of (await readdir(SRC)).filter((name) => name.endsWith('.js'))) {
    for (const { from, names } of importsOf(await readFile(new URL(file, SRC), 'utf8'))) {
      const target = new URL(from, new URL(file, SRC));
      if (!target.href.startsWith(SRC.href)) continue;
      const exported = exportsOf(await readFile(target, 'utf8'));
      for (const name of names) {
        checked += 1;
        if (!exported.has(name)) missing.push(`${file} imports ${name} from ${from}`);
      }
    }
  }
  assert.ok(checked > 100, `only ${checked} imported names were found; the import pattern has stopped matching`);
  assert.deepEqual(missing, []);
});
