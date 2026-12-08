/* 하루담 서비스 워커 — 앱 화면 파일만 저장합니다. 로그인 정보·기록·구글 데이터는 절대 저장하지 않습니다. */
const CACHE = 'harudam-shell-1.6.0';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css?v=1.6.0',
  ...['countdown-core','countdown-ui','life-core','life-ui','media','hub-core','hub-ui','core','sync','store','cloud','gcal-core','gcal','drag','pwa','card-parser','card-ui','app','backnav'].map(n => `js/${n}.js?v=1.6.0`),
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-512-maskable.png', 'icons/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('harudam-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return; // 서버·구글 요청은 건드리지 않음
  if (url.pathname.endsWith('/cloud-config.json') || url.searchParams.has('code')) return; // 설정·로그인 복귀는 항상 네트워크
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put('index.html', copy)); return r; }).catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })));
});
