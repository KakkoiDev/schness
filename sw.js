// Bumped whenever anything in SHELL changes. The fetch handler below no longer
// depends on remembering to do it — it revalidates in the background — but a
// bump is still the only thing that refreshes every client on the same visit.
const CACHE = 'schness-v152';
const SHELL = [
  './',
  './index.html',
  './game.html',
  './watch.html',
  './variants.html',
  './library.html',
  './puzzles.html',
  './data/games.json',
  './data/puzzles.json',
  './data/double-time-games.json',
  './data/double-time-puzzles.json',
  './styles.css',
  './ui.css',
  './table.css',
  './src/rules-modal.js',
  './assets/select-chevron.svg',
  './assets/select-chevron-dark.svg',
  './vendor/basecoat/basecoat-nova.cdn.min.css',
  './manifest.webmanifest',
  './icon.svg',
  './assets/pieces/wK.svg',
  './assets/pieces/wR.svg',
  './assets/pieces/wB.svg',
  './assets/pieces/wN.svg',
  './assets/pieces/bK.svg',
  './assets/pieces/bR.svg',
  './assets/pieces/bB.svg',
  './assets/pieces/bN.svg',
  './src/main.js', './src/match.js',
  './src/lobby.js',
  './src/lobby-board.js',
  './src/tutorial.js',
  './src/rules.js',
  './src/variants.js',
  './src/variant-catalog.js',
  './src/variant-picker.js',
  './src/variant-results.js',
  './src/variants-ui.js',
  './src/notation.js',
  './src/history.js',
  './src/turn-line.js',
  './src/table-ui.js',
  './src/keyboard.js',
  './src/settings.js',
  './src/communication.js',
  './src/clock.js',
  './src/sound.js',
  './src/interaction.js',
  './src/game-message.js',
  './src/navigation.js',
  './src/theme.js',
  './src/i18n.js',
  './src/chat.js',
  './src/board-ui.js',
  './src/drag.js',
  './src/carry.js',
  './src/motion.js', './src/pace.js',
  './src/pictures.js',
  './src/matchmaking.js',
  './src/net.js',
  './src/bot.js',
  './src/exchange.js',
  './src/search.js',
  './src/board-masks.js',
  './src/qr.js',
  './src/analysis-worker.js',
  './src/analysis-ui.js',
  './src/bot-worker.js',
  './src/wasm-bot.js',
  './assets/bot.wasm',
  './src/deep-engine.js',
  './assets/deep.wasm',
  './src/watch.js',
  './src/arena.js',
  './src/watch-ui.js',
  './src/library.js',
  './src/library-ui.js',
  './src/puzzle.js',
  './src/training.js',
  './src/puzzle-settings.js',
  './src/puzzle-ui.js',
  './src/tournament.js',
  './vendor/p2p-core/extras/matchmaking.js',
  './vendor/p2p-core/p2p-core.js',
  './vendor/p2p-core/src/relays.js',
  './vendor/p2p-core/src/room.js',
  './vendor/p2p-core/src/route.js',
  './vendor/p2p-core/src/transports/memory.js',
  './vendor/p2p-core/src/transports/pair.js',
  './vendor/p2p-core/src/transports/relays.js',
  './vendor/p2p-core/src/transports/server.js',
  './vendor/p2p-core/src/transports/tabs.js',
  './vendor/p2p-core/src/util.js',
  './vendor/p2p-core/vendor/trystero/node-chunk.js',
  './vendor/p2p-core/vendor/trystero/node-crypto.js',
  './vendor/p2p-core/vendor/trystero/nostr.js',
  './vendor/p2p-core/vendor/trystero/src/crypto.js',
  './vendor/p2p-core/vendor/trystero/src/strategy.js',
  './vendor/p2p-core/vendor/trystero/src/utils.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    const fallback = url.pathname.endsWith('/game.html') ? './game.html'
      : url.pathname.endsWith('/watch.html') ? './watch.html'
        : url.pathname.endsWith('/variants.html') ? './variants.html'
        : url.pathname.endsWith('/library.html') ? './library.html'
          : url.pathname.endsWith('/puzzles.html') ? './puzzles.html' : './index.html';
    event.respondWith(fetch(event.request).catch(() => caches.match(fallback)));
    return;
  }
  event.respondWith(caches.match(event.request).then((cached) => {
    // Stale-while-revalidate. Cache-first alone meant that a deploy which did
    // not bump CACHE was invisible: sw.js was byte-identical, so no update
    // ever installed, and every returning player kept the old shell forever.
    // Now the cached copy still answers immediately — offline included — and
    // the next visit has the new one.
    const network = fetch(event.request).then((response) => {
      if (response.ok && response.type === 'basic') {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      }
      return response;
    });
    if (!cached) return network;
    event.waitUntil(network.catch(() => { /* offline: the cached copy stands */ }));
    return cached;
  }));
});

