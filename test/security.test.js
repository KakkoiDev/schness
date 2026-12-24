import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(resolve(root, file), 'utf8');

/**
 * The XSS surface is closed by construction — peer text goes through
 * `textContent` and nothing builds markup from strings — and that is one
 * careless line from being untrue. This is the grep that keeps it true, and
 * the CSP below is what catches the line this grep does not think of.
 */
test('nothing in the app builds DOM from a string', async () => {
  const files = (await readdir(resolve(root, 'src'))).filter((file) => file.endsWith('.js'));
  for (const file of files) {
    const source = await read(`src/${file}`);
    for (const sink of ['innerHTML', 'outerHTML', 'insertAdjacentHTML', 'document.write', 'eval(', 'new Function(']) {
      assert.ok(!source.includes(sink), `src/${file} uses ${sink}`);
    }
  }
});

test('all pages carry the same Content-Security-Policy, and nothing inline but home\'s first paint', async () => {
  const policies = [];
  for (const page of ['index.html', 'game.html', 'watch.html', 'variants.html', 'library.html', 'puzzles.html']) {
    const html = await read(page);
    const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
    assert.ok(meta, `${page} ships no CSP`);
    // Home's header and board are styled in the page (scripts/write-first-paint.js), by the hash of exactly that text.
    const own = page === 'index.html' ? html.match(/<style>([^<]*)<\/style>/)[1] : null;
    const allowed = own ? ` 'sha256-${createHash('sha256').update(own).digest('base64')}'` : '';
    assert.ok(meta[1].includes(`style-src 'self'${allowed};`), `${page} does not allow exactly its own style`);
    policies.push(meta[1].replace(allowed, ''));
    // GitHub Pages cannot set headers, so the policy has to live in the document.
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>[^<]*\S[^<]*<\/script>/, `${page} has an inline script`);
    assert.doesNotMatch(html, /\son[a-z]+="/i, `${page} has an inline event handler`);
    assert.equal(html.match(/<style[\s>]/g)?.length ?? 0, own ? 1 : 0, `${page} has an inline stylesheet`);
  }
  assert.ok(policies.every((policy) => policy === policies[0]), 'the pages disagree about the policy');
  const policy = policies[0];
  // What the app needs and nothing else: modules and the worker from here, the
  // relays over wss (the list is append-only, so a scheme, not hostnames),
  // peer media as stream objects. No 'unsafe-inline' anywhere.
  assert.match(policy, /default-src 'self'/);
  assert.match(policy, /connect-src 'self' wss:/);
  assert.match(policy, /worker-src 'self'/);
  assert.match(policy, /media-src 'self' blob: mediastream:/);
  assert.match(policy, /object-src 'none'/);
  assert.doesNotMatch(policy, /unsafe-inline|unsafe-eval|\*/);
});
