// Service worker: cacheia apenas a casca do aplicativo (HTML, CSS, JS, ícones, fontes). Dados ficam no localStorage e nunca passam pelo cache.
const VERSION = 'rg-v1.1.0';
const SHELL = ['./', './index.html', './manifest.webmanifest', './css/tokens.css', './css/app.css', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png',
  './js/boot.js', './js/main.js', './js/app.js', './js/core/money.js', './js/core/dates.js', './js/core/schema.js', './js/core/permissions.js', './js/core/store.js', './js/core/auth.js', './js/core/db.js', './js/core/cloud.js',
  './js/domain/finance.js', './js/domain/procedures.js', './js/domain/goals.js', './js/domain/courses.js', './js/domain/personal.js', './js/domain/time.js', './js/domain/metrics.js', './js/domain/healthscore.js', './js/domain/alerts.js', './js/domain/intelligence.js', './js/domain/reports.js', './js/domain/seed.js',
  './js/ui/dom.js', './js/ui/components.js', './js/ui/charts.js', './js/ui/crud.js',
  './js/views/index.js', './js/views/auth.js', './js/views/forms.js', './js/views/quick.js', './js/views/search.js', './js/views/exec.js', './js/views/business.js', './js/views/ops.js', './js/views/growth.js', './js/views/private.js', './js/views/intel.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // casca: network-first com fallback ao cache (atualizações chegam rápido; offline continua funcionando)
    e.respondWith(fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com/.test(url.host)) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); return res; }).catch(() => new Response('', { status: 204 }))));
  }
});
