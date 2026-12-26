// One cache is one release: every file in SHELL, exactly as deployed together. The number is
// raised by hand; the letters are a hash of those files, and test/shell.test.js says what it must be.
const CACHE = 'schness-v173-6515e3b4';
const SHELL = [
  './',
  './index.html',
  './game.html',
  './watch.html',
  './variants.html',
  './library.html',
  './puzzles.html',
  './privacy.html',
  './data/games.json',
  './data/puzzles.json',
  './data/standard-games.json',
  './data/standard-puzzles.json',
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
  './src/saved-games.js',
  './src/lobby.js',
  './src/update.js',
  './src/lobby-board.js',
  './src/lessons.js',
  './src/tutorial.js',
  './src/rules.js',
  './src/variants.js',
  './src/variant-archive.js',
  './src/variant-catalog.js',
  './src/variant-picker.js',
  './src/variant-results.js',
  './src/mix-results.js',
  './src/mix-ui.js',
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
  './src/puzzle-view.js',
  './src/puzzle-worker.js',
  './src/tournament.js',
  './vendor/p2p-core/extras/matchmaking.js',
  './vendor/p2p-core/p2p-core.js',
  './vendor/p2p-core/src/debug.js',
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
  './vendor/p2p-core/vendor/trystero/src/debug.js',
  './vendor/p2p-core/vendor/trystero/src/strategy.js',
  './vendor/p2p-core/vendor/trystero/src/utils.js',
];

// 'reload' goes past the browser's own copies, which may be up to ten minutes older than the release.
self.addEventListener('install', (event) => {
  const files = SHELL.map((path) => new Request(path, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)).then(() => self.skipWaiting()));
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
  // The page and its scripts come from the same release. A page from the network with scripts from
  // the cache is how a deploy once left returning players with an empty board.
  const name = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  const wanted = event.request.mode === 'navigate' ? `./${name}` : event.request;
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(wanted))
    .then((cached) => cached ?? fetch(event.request))
    .catch((error) => (event.request.mode === 'navigate' ? caches.match('./index.html') : Promise.reject(error))));
});
