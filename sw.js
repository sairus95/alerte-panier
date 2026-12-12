/* LotCheck — service worker.
   - garde l'application disponible hors ligne ;
   - vérifie les nouveaux rappels en arrière-plan (Periodic Background Sync, Android) ;
   - ouvre la bonne fiche quand on touche une notification. */
importScripts('core.js');

const VERSION = 'lotcheck-v1.13.0';
const SHELL = [
  './', 'index.html', 'styles.css', 'version.js', 'core.js', 'approche.js', 'app.js', 'manifest.webmanifest',
  'lib/html5-qrcode.min.js', 'lib/jsbarcode.min.js', 'lib/qrcode.js', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'
];
// Ressources externes gardées en cache après le premier usage : police, moteur de lecture des tickets.
const RUNTIME = /^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net\/npm\/(tesseract\.js|tesseract\.js-core|@tesseract\.js-data))/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Données RappelConso, OpenStreetMap, Open Food Facts : toujours en direct (l'app gère le hors ligne).
  if (url.origin === self.location.origin) {
    if (/\/eu\//.test(url.pathname)) return; // données partagées : déjà enregistrées par l'application
    if (req.mode === 'navigate') {
      e.respondWith(fetch(req).then((r) => { const copy = r.clone(); caches.open(VERSION).then((c) => c.put('index.html', copy)); return r; })
        .catch(() => caches.match('index.html')));
      return;
    }
    // Fichiers de l'app : réseau d'abord pour recevoir les mises à jour, cache si hors ligne.
    e.respondWith(fetch(req).then((r) => {
      if (r.ok) { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return r;
    }).catch(() => caches.match(req)));
    return;
  }
  if (RUNTIME.test(req.url)) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => {
      if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return r;
    })));
  }
});

function whyText(w) {
  return w.indexOf('europe') >= 0 ? 'Un de vos produits est signalé dangereux en Europe'
    : w.indexOf('lot') >= 0 ? 'Fiche mise à jour : votre lot est concerné'
    : w.indexOf('produit') >= 0 ? 'Un de vos produits est rappelé'
    : w.indexOf('ticket') >= 0 ? 'Un rappel pourrait concerner un de vos achats'
    : w.indexOf('enseigne') >= 0 ? 'Nouveau rappel dans votre enseigne' : 'Nouveau rappel dans une catégorie suivie';
}

async function backgroundCheck() {
  const r = await AP.checkNew();
  if (!r.hits.length) return;
  const prefs = r.prefs || {};
  if (prefs.notif) {
    await Promise.all(r.hits.slice(0, 3).map((h) => self.registration.showNotification(whyText(h.why), {
      body: h.title + (h.lot ? ' · lot ' + h.lot : ''), tag: 'rappel-' + h.id, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { id: h.id }
    })));
  }
  const clients = await self.clients.matchAll({ type: 'window' });
  clients.forEach((c) => c.postMessage({ type: 'alerts' }));
}

self.addEventListener('periodicsync', (e) => {
  if (e.tag === 'rappels') e.waitUntil(backgroundCheck().catch(() => {}));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const id = e.notification.data && e.notification.data.id;
  const target = new URL(id ? './#rappel-' + encodeURIComponent(id) : './#rappels', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) {
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) { c.navigate(target).catch(() => {}); return c.focus(); }
    }
    return self.clients.openWindow(target);
  }));
});
