const CACHE_NAME = 'geosoc-app-v1';
const APP_URLS = [
  '/',
  '/offline.html',
  '/manifest.webmanifest',
  '/icons/geosoc-192.png',
  '/icons/geosoc-512.png',
  '/about.html',
  '/academics.html',
  '/admin.html',
  '/committees.html',
  '/contact.html',
  '/elections.html',
  '/events.html',
  '/gallery.html',
  '/games.html',
  '/lecturer-dashboard.html',
  '/member-portal.html',
  '/news.html',
  '/portfolios.html',
  '/programs.html',
  '/resources.html',
  '/student-hub.html',
  '/js/academics.js',
  '/js/about.js',
  '/js/admin-academics.js',
  '/js/admin-event-registrations.js',
  '/js/admin-birthdays.js',
  '/js/admin-games.js',
  '/js/birthdays.js',
  '/js/contact.js',
  '/js/elections.js',
  '/js/event-registration.js',
  '/js/events.js',
  '/js/executives.js',
  '/js/games.js',
  '/js/gallery.js',
  '/js/home.js',
  '/js/icons.js',
  '/js/lecturer-dashboard.js',
  '/js/member-portal.js',
  '/js/news.js',
  '/js/pwa.js',
  '/js/resources.js',
  '/js/site-nav.js',
  '/js/supabase.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('geosoc-app-') && key !== CACHE_NAME)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(request).then(response => {
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const offlinePage = await caches.match('/offline.html');
        if (offlinePage) return offlinePage;
      }
      return Response.error();
    })
  );
});
