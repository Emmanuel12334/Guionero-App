/* Guionero · copia para abrir sin internet. ARCHIVO GENERADO: no lo cambies a mano.
 *
 * Se crea con «node scripts/crear-sw.js» a partir de scripts/sw-plantilla.js, y hay que volver a crearlo cada vez que
 * cambia un archivo de la app (las pruebas de la propuesta fallan si se olvida).
 * - Cada versión se guarda entera o no se guarda: se comprueba la huella de cada archivo, así nunca se mezclan dos.
 * - La versión nueva espera. guionero-app.js la activa al abrir Guionero o cuando se toca «Actualizar».
 */
'use strict';
const VERSION = '2026-12-29-ed9a7cbf';
const FILES = {
  "./guionero-account.js?v=20261229c": "7a6bc039fe05c5e4fd99f6e9df6b8578edd342c451702671c388dd1bf0b9e53f",
  "./guionero-app.js?v=20261229c": "da6da8e2e957146863573035ad92110809dfb19a1296f790172f3d839ff06f9e",
  "./guionero-brushes.js?v=20261228a": "2d9ddacf98b4f14cb39e22da4e45c039bc1d19246ff4b32650328cf3e737d346",
  "./guionero-comments.css?v=20261227a": "05d985f5b4d2a3403bd5bb6ad0d32c4a052fb85ea9f59f3954357bf1c1ec9c1e",
  "./guionero-comments.js?v=20261227a": "f895d6b11bda3f06b9c12f804a5f59b0fa8853ca0a7faaeae784fecc643b66b6",
  "./guionero-config.js?v=20261220d": "31a57086aefc54ba8746e10635b9d213e9ce2a77e342455faa4e98f72dc5e905",
  "./guionero-editor-copy.js?v=20261227a": "08bd2de5ea4996a3cf8c3bca43a4679e3d3a6007e0330899df58ff091b2a7da7",
  "./guionero-google-drive.js?v=20261223a": "a90d01d06bfb997c0da3818e9253d1a061195a25179bdf933a700d236c837b3c",
  "./guionero-mobile-crossplatform.css?v=20261227a": "1aef1018214e0d2ed89bf0653a368249a9754024ccc592cf4e64de14ddbe1383",
  "./guionero-mobile-crossplatform.js?v=20261227a": "c940c12ee34e7b21a3fc2837f2c6be8be191b241bf3b2fb42ef9e0e8700f98ba",
  "./guionero-paint-freeform.css?v=20261229a": "eea068107b132392637c43ee122fb55fcfb88c1f08f92ebebec996d60b5e142f",
  "./guionero-paint-freeform.js?v=20261227b": "4a0234869b4318f9d5c17b57cec5f45684e17437388187646dcd905ef37fe4f3",
  "./guionero-panel.css?v=20261229c": "7180ff67a6f590cf944005972093ca2bc0644a1a3e7ab9fee00b53683fcad0f9",
  "./guionero-panel.js?v=20261227a": "331ee9cc440cc0e3ce188cbe5174dca9de6421fb1a220288974132db092964f0",
  "./guionero-print.js?v=20261229a": "4e700c4993b3e7ea379dfa950ede56685bf99fd160c1bcee0c61bc90269f5a8e",
  "./guionero-production.css?v=20261220d": "195800630bd17cbf7730b2881f2b998a6a6276dd2ef39a4fd5a1b9263162548a",
  "./guionero-production.js?v=20261229a": "b494d1f6a044b20d20900ee1d1c16432f94184a4d7c9ab78b43fa9464f5466d4",
  "./guionero-script-page.css?v=20261226a": "2123bff0932d6f1e1e97bac016f5c6ffad293a0f0c1a2f56d4bce723de3b7fc1",
  "./guionero-script-pages.js?v=20261226a": "aa3de52ce8462cb9442e33c85ce806d46b71da03fb38199343d328d0704df63e",
  "./guionero-script-paste.js?v=20261229a": "757ae25a2ebfb14743d167060c819073d7d438be8a09cb59d666d38da723718a",
  "./guionero-tabs.js?v=20261229c": "b740dc8eaf6af24ab6ca5dfb0b1d8d5372dc5fe4fcb275d806d3501366e891dd",
  "./guionero-undo.js?v=20261223c": "d371df0e40eaa87a56b627529bdd5549bbe2b1f9b12006d691dc56f4a980da4c",
  "./guionero-writing-aids.js?v=20261229a": "b0681225c517d056a70eb6eacb87f2115576d7db8c22acba1a173552e4d6f678",
  "./guionero-youtube.css?v=20261229a": "fb029020f489894e233d86e5c80826170b3f023301ae1c22849b5372f69105fe",
  "./guionero-youtube.js?v=20261229c": "e88624947adc8d31bf027771e1504d4bedcfb10a33d0ece3d0d174930c09302a",
  "./iconos/icono-192.png": "b91323c2a908f74fa93040fb253d09216b5d657201d2eaa65afeb66fbd3642d0",
  "./index.html": "3578b382d0ee53874d95085d2191e44f53a4f6029d8a34cc5581d43d9284f451",
  "./manifest.webmanifest": "8ac1a75c8b21ded836e591a0b6d5886413ee12ae1e677955d4a4dc007ba34e71",
  "./otra-pestana.html": "e361286e92f9eba59da1070df776d668eb3a9979a2cfdfe8286d0768cd0266ed"
};
const PREFIX = 'guionero-app|' + self.registration.scope + '|';
const CACHE = PREFIX + VERSION;
// El inicio de sesión de Google (Firebase) también hace falta para abrir la cuenta sin internet. Su dirección lleva la versión.
const FIREBASE = [
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js",
  "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js"
];
const FIREBASE_CACHE = 'guionero-firebase';
const full = url => new URL(url, self.registration.scope).href;
const HOME = full('./index.html'), OTHER_TAB = full('./otra-pestana.html');

async function sameHash(res, hash) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await res.arrayBuffer()));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('') === hash;
}
async function save(cache, url, hash) {
  const href = full(url), old = await caches.match(href);
  if (old && await sameHash(old.clone(), hash)) { await cache.put(href, old); return; }
  const res = await fetch(href, { cache: 'no-cache', credentials: 'same-origin' });
  if (!res.ok || !(await sameHash(res.clone(), hash))) throw new Error('Guionero: ' + url + ' todavía no es el de esta versión');
  await cache.put(href, res);
}
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try { await Promise.all(Object.entries(FILES).map(([url, hash]) => save(cache, url, hash))); }
  catch (err) { await caches.delete(CACHE); throw err; }
  const fb = await caches.open(FIREBASE_CACHE);
  await Promise.all(FIREBASE.map(async url => { try { if (!(await fb.match(url))) await fb.add(url); } catch (_) {} }));
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
  const fb = await caches.open(FIREBASE_CACHE);
  for (const req of await fb.keys()) if (!FIREBASE.includes(req.url)) await fb.delete(req);
})()));
self.addEventListener('message', event => { if (event.data?.type === 'guionero-activar') self.skipWaiting(); });

async function fromApp(url, req) {
  const cache = await caches.open(CACHE);
  return (await cache.match(url)) || fetch(req);
}
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (FIREBASE.includes(req.url)) { event.respondWith(caches.open(FIREBASE_CACHE).then(async c => (await c.match(req.url)) || fetch(req))); return; }
  const url = new URL(req.url), scope = new URL(self.registration.scope);
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const page = url.origin + url.pathname;
  if (req.mode === 'navigate') {
    if (page === scope.href || page === HOME) event.respondWith(fromApp(HOME, req));
    else if (page === OTHER_TAB) event.respondWith(fromApp(OTHER_TAB, req));
    return;
  }
  const known = Object.keys(FILES).find(f => full(f) === req.url);
  if (known) { event.respondWith(fromApp(full(known), req)); return; }
  // Una página de otra versión pide sus propios archivos: internet primero y, si no hay, el que se tenga.
  if (Object.keys(FILES).some(f => new URL(full(f)).pathname === url.pathname)) event.respondWith(fetch(req).catch(async () => (await (await caches.open(CACHE)).match(req, { ignoreSearch: true })) || Response.error()));
});
