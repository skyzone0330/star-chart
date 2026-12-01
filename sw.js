// 서비스 워커: 앱 파일을 폰에 저장해 두고 인터넷 없이도 열리게 함
// ⚠️ 앱 파일을 바꿔서 올릴 때마다 VERSION 숫자를 꼭 올린다.
//    (버전 단위로 한꺼번에 받아서, 옛 파일과 새 파일이 섞이지 않게 함)
const VERSION = 'star-chart-v11';
const FILES = [
  './', './index.html', './style.css', './manifest.webmanifest',
  './js/app.js', './js/state.js', './js/board.js', './js/timer.js', './js/alarms.js', './js/voices.js',
  './js/media-db.js', './js/backup.js', './js/sound.js', './js/dom.js', './js/celebrate.js', './js/star-svg.js',
  './js/ui-kid.js', './js/ui-timer.js', './js/ui-parent.js',
  './sounds/success-1.mp3', './sounds/success-2.mp3', './sounds/success-3.mp3',
  './sounds/reward-1.mp3', './sounds/reward-2.mp3', './sounds/reward-3.mp3', './sounds/reward-4.mp3', './sounds/reward-5.mp3',
  './sounds/bell-funny.mp3', './sounds/bell-funk.mp3',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
];

// 새 버전의 파일을 모두 새로 받아(브라우저 캐시 무시) 새 저장소에 넣음. 하나라도 실패하면 설치 안 함.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION)
    .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// 현재 버전 저장소에서만 꺼내 줌 → 한 번에 한 버전만 쓰임
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = req.mode === 'navigate' ? './index.html' : req;
    const cached = await cache.match(key, { ignoreSearch: true });
    if (cached) return cached;
    try {
      return await fetch(req);
    } catch {
      return new Response('오프라인이에요', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
