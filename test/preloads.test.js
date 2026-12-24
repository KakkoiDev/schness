import test from 'node:test';
import assert from 'node:assert/strict';
import { PAGES, withPreloads } from '../scripts/write-preloads.js';

test('every page asks for all its scripts at once', async () => {
  for (const page of PAGES) {
    const { html, wanted, files } = await withPreloads(page);
    assert.ok(files.length > 5, page);
    assert.ok(html === wanted, `${page} is behind its imports: run node scripts/write-preloads.js`);
  }
});
