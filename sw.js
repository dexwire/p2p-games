// Network first, so a new version shows up on the next load. src/update.js sees to it that reopening the game loads it. The cache is only for playing offline.
// Bump the number when FILES changes. The prefix keeps this apart from other sites on the same origin.
const PREFIX = 'adventure-valley-';
const CACHE = `${PREFIX}100`;
const FILES = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './src/main.js', './src/splash.js', './src/update.js', './src/sim.js', './src/input.js', './src/touch.js', './src/post.js', './src/scene.js', './src/surface.js', './src/chase.js', './src/layout.js',
  './src/kit.js', './src/heroes.js', './src/sculpt.js', './src/bodies.js', './src/bodies.bin', './src/rig.js', './src/poses.js', './src/gear.js', './src/rockmonster.js', './src/rockbody.js', './src/environment.js', './src/effects.js',
  './src/noise.js', './src/atlas.js', './src/land.js', './src/town.js', './src/masonry.js', './src/wilds.js', './src/mire.js', './src/goldmine.js', './src/caves.js', './src/underground.js', './src/dwellings.js', './src/island.js', './src/owlery.js', './src/skyride.js', './src/rides.js', './src/props.js', './src/villagers.js', './src/minimap.js', './src/shots.js', './src/bosses.js', './src/omens.js',
  './src/quests.js', './src/campaign.js', './src/scenes.js', './src/theater.js', './src/zones.js', './src/veil.js', './src/trail.js', './src/menu.js', './src/buttons.js', './src/pickups.js', './src/guide.js', './src/cosmetics.js', './src/wallet.js', './src/shop.js', './src/unlocks.js', './src/trophies.js', './src/trophyhall.js', './src/builds.js', './src/builder.js', './src/own.js', './src/sounds.js', './src/signs.js', './src/signs.woff2', './src/audio.js',
  './vendor/three.module.js', './vendor/three.core.js', './vendor/twemoji.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png',
  ...['walk', 'jump', 'attack', 'special', 'storm', 'nova', 'blaze', 'swap', 'menu', 'hat', 'kobold', 'owl', 'goblin', 'gnome', 'rock'].map((name) => `./pictures/${name}.webp`),
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(request.url, { cache: 'no-cache' });
      if (response.ok) event.waitUntil(cache.put(request, response.clone()));
      return response;
    } catch (error) {
      const saved = await cache.match(request, { ignoreSearch: true });
      if (saved) return saved;
      throw error;
    }
  })());
});
