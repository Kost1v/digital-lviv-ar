/* Офлайн-кеш для «Цифровий Львів · AR».
   Важкі ресурси (3D-модель, зображення, бібліотеки) – спочатку з кешу, код – спочатку з мережі. */
const VERSION = 'digital-lviv-ar-v1';
const HEAVY = [
  'assets/models/ratusha_lviv_opt.glb',
  'assets/markers/poster_ar_marker_v2.jpg',
  'assets/markers/poster_ar_marker_opt.webp',
  'assets/markers/marker-thumb.webp',
  'assets/ui/ar_scan_badge_opt.webp',
  'assets/ui/ui_info_card_opt.webp',
  'assets/branding/logo_digital_lviv.svg',
  'assets/audio/audio_ratusha_chime.wav',
  'assets/shadow.png',
  'assets/hero.webp',
  'vendor/three/three.module.min.js',
  'vendor/three/loaders/GLTFLoader.js',
  'vendor/three/utils/BufferGeometryUtils.js',
  'vendor/mindar/mindar-image.prod.js',
  'vendor/mindar/controller-mGt1s8dJ.js',
  'vendor/mindar/ui-fBadYuor.js',
];
const CODE = [
  './', 'index.html', 'marker.html', 'compile.html',
  'css/app.css', 'assets/data/route.json',
  'js/main.js', 'js/camera.js', 'js/util.js', 'js/stage.js', 'js/experience.js',
  'js/tracker.js', 'js/ui.js', 'js/fx.js', 'js/audio.js', 'js/introVideo.js',
  'js/gestures.js', 'js/snapshot.js', 'js/config.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll([...HEAVY, ...CODE])).then(() => self.skipWaiting()));
});

self.add_event = null;
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('digital-lviv-ar-') && k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  const save = res => {
    if (res.ok) { const copy = res.clone(); e.waitUntil(caches.open(VERSION).then(c => c.put(req, copy))); }
    return res;
  };
  if (/\/(assets|vendor)\/(?!data\/)/.test(url.pathname)) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(save)));
  } else {
    e.respondWith(fetch(req.url, { cache: 'no-cache' }).then(save).catch(() => caches.match(req, { ignoreSearch: true })));
  }
});
