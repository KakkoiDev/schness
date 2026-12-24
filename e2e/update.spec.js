import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { test, expect } from '@playwright/test';

/** Deploys one release over another in a browser that already has the site. */
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const file = (path) => readFile(new URL(`..${path}`, import.meta.url));
// An old build of a module home imports from: it lacks the exports the current page needs.
const OLD_MODULE = 'export const fromAnotherBuild = true;';

/** The worker up to v152: pages from the network, everything else from the cache, refreshed behind it. */
const oldWorker = async () => `const CACHE = 'schness-v152';
const SHELL = [${(await file('/sw.js')).toString().match(/const SHELL = \[([\s\S]*?)\];/)[1].replace("'./src/update.js',", '')}];
self.addEventListener('install', (event) => event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate') return event.respondWith(fetch(event.request));
  event.respondWith(caches.match(event.request).then((cached) => {
    const network = fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return response;
    });
    return cached ?? network;
  }));
});`;

async function site(release) {
  const server = createServer(async ({ url }, response) => {
    const path = new URL(url, 'http://x').pathname.replace(/\/$/, '/index.html');
    try {
      const body = await (server.release[path] ?? file(path));
      // GitHub Pages lets a browser reuse a file for ten minutes without asking.
      response.writeHead(200, { 'content-type': TYPES[extname(path)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' });
      response.end(body);
    } catch { response.writeHead(404).end(); }
  });
  server.release = release;
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  server.home = `http://localhost:${server.address().port}/`;
  return server;
}

async function installed(page, home) {
  await page.goto(home);
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./sw.js');
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) await new Promise((done) => navigator.serviceWorker.addEventListener('controllerchange', done, { once: true }));
  });
}

test('a player left with the old scripts gets a working board without doing anything', async ({ page }) => {
  const server = await site({ '/sw.js': await oldWorker(), '/src/lobby-board.js': OLD_MODULE });
  await installed(page, server.home);
  server.release = {};
  await page.goto(server.home);
  await expect(page.locator('#lobby-board .square')).toHaveCount(16, { timeout: 15_000 });
  server.close();
});

test('the next release replaces this one, and no page mixes the two', async ({ page }) => {
  const server = await site({});
  await installed(page, server.home);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const next = async (path, from, to) => (await file(path)).toString().replace(from, to);
  server.release = {
    '/sw.js': await next('/sw.js', /schness-v[\w-]+/, 'schness-next'),
    '/index.html': await next('/index.html', '<title>', '<title>Next '),
    '/src/lobby.js': await next('/src/lobby.js', './lobby-board.js', './renamed-board.js'),
    '/src/renamed-board.js': file('/src/lobby-board.js'), '/src/lobby-board.js': OLD_MODULE,
  };
  await page.goto(server.home);
  await expect(page).toHaveTitle(/^Next /, { timeout: 15_000 });
  await expect(page.locator('#lobby-board .square')).toHaveCount(16);
  expect(errors).toEqual([]);
  server.close();
});

test('a release that arrives during a match leaves the match alone', async ({ page }) => {
  const server = await site({});
  await installed(page, server.home);
  server.release = { '/sw.js': (await file('/sw.js')).toString().replace(/schness-v[\w-]+/, 'schness-next') };
  await page.goto(`${server.home}game.html?game=00000000-0000-4000-8000-000000000001&mode=bot`);
  await page.evaluate(() => { window.sameDocument = true; });
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 15_000 }).toEqual(['schness-next']);
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.sameDocument)).toBe(true);
  server.close();
});
