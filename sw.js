/* Guionero · copia para abrir sin internet. ARCHIVO GENERADO: no lo cambies a mano.
 *
 * Se crea con «node scripts/crear-sw.js» a partir de scripts/sw-plantilla.js, y hay que volver a crearlo cada vez que
 * cambia un archivo de la app (las pruebas de la propuesta fallan si se olvida).
 * - Cada versión se guarda entera o no se guarda: se comprueba la huella de cada archivo, así nunca se mezclan dos.
 * - La versión nueva espera. guionero-app.js la activa al abrir Guionero o cuando se toca «Actualizar».
 */
'use strict';
const VERSION = '2026-12-29-54e9e058';
const FILES = {
  "./guionero-account.js?v=20261229e": "781cecf6fdbdcb726022588bc1b7d1247af222ecf7ccd50682ab8c64fbd223c0",
  "./guionero-app.js?v=20261229c": "da6da8e2e957146863573035ad92110809dfb19a1296f790172f3d839ff06f9e",
  "./guionero-brushes.js?v=20261228a": "2d9ddacf98b4f14cb39e22da4e45c039bc1d19246ff4b32650328cf3e737d346",
  "./guionero-comments.css?v=20261227a": "05d985f5b4d2a3403bd5bb6ad0d32c4a052fb85ea9f59f3954357bf1c1ec9c1e",
  "./guionero-comments.js?v=20261227a": "f895d6b11bda3f06b9c12f804a5f59b0fa8853ca0a7faaeae784fecc643b66b6",
  "./guionero-config.js?v=20261220d": "31a57086aefc54ba8746e10635b9d213e9ce2a77e342455faa4e98f72dc5e905",
  "./guionero-editor-copy.js?v=20261227a": "08bd2de5ea4996a3cf8c3bca43a4679e3d3a6007e0330899df58ff091b2a7da7",
  "./guionero-google-drive.js?v=20261223a": "a90d01d06bfb997c0da3818e9253d1a061195a25179bdf933a700d236c837b3c",
  "./guionero-mobile-crossplatform.css?v=20261227a": "1aef1018214e0d2ed89bf0653a368249a9754024ccc592cf4e64de14ddbe1383",
  "./guionero-mobile-crossplatform.js?v=20261227a": "c940c12ee34e7b21a3fc2837f2c6be8be191b241bf3b2fb42ef9e0e8700f98ba",
  "./guionero-ortografia.js?v=20261229e": "20a697cd63a29154a2473ce24f58b6d3f05ee1957c810c84d26c402e30b60d98",
  "./guionero-paint-freeform.css?v=20261229a": "eea068107b132392637c43ee122fb55fcfb88c1f08f92ebebec996d60b5e142f",
  "./guionero-paint-freeform.js?v=20261227b": "4a0234869b4318f9d5c17b57cec5f45684e17437388187646dcd905ef37fe4f3",
  "./guionero-panel.css?v=20261229e": "1d9468d0cf1a16d3c4f0441298550ccf0144a5d50c0abfb33333ef6fabcaf8fc",
  "./guionero-panel.js?v=20261229d": "e6533f19732a7dde8800d64733ee2227d117393ec7e69ca345e9a6628e7ad930",
  "./guionero-print.js?v=20261229d": "e53dfdc37a7408a47c218fb5dc5863be25a97e6d76ee4c25ff5a18c562b6a7da",
  "./guionero-production.css?v=20261220d": "195800630bd17cbf7730b2881f2b998a6a6276dd2ef39a4fd5a1b9263162548a",
  "./guionero-production.js?v=20261229d": "6b5593b92f5109ede6e2edadfd463902ac79d321939c6160fb746d360d03d0c7",
  "./guionero-script-page.css?v=20261226a": "2123bff0932d6f1e1e97bac016f5c6ffad293a0f0c1a2f56d4bce723de3b7fc1",
  "./guionero-script-pages.js?v=20261226a": "aa3de52ce8462cb9442e33c85ce806d46b71da03fb38199343d328d0704df63e",
  "./guionero-script-paste.js?v=20261229d": "ca2cafeac9d118cf17468a2a1b62f20364b82532b2efd2fde4c1610a160c6fd6",
  "./guionero-tabs.js?v=20261229c": "b740dc8eaf6af24ab6ca5dfb0b1d8d5372dc5fe4fcb275d806d3501366e891dd",
  "./guionero-undo.js?v=20261229e": "66b80c6429d13429dce90d1b22f180ca12fe01ed4761b08fea39a2e08197ab12",
  "./guionero-writing-aids.js?v=20261229d": "e27844287a31f4ba749e53feb64457ddd15472193f4e6ed81fab07842fbcde28",
  "./iconos/icono-192.png": "b91323c2a908f74fa93040fb253d09216b5d657201d2eaa65afeb66fbd3642d0",
  "./index.html": "be31bc414cf4dcd0acc989202b1db4bc87ad81b8d54b8079a429e24344326ddc",
  "./manifest.webmanifest": "8ac1a75c8b21ded836e591a0b6d5886413ee12ae1e677955d4a4dc007ba34e71",
  "./ortografia/en.bin": "9f82e7962d237fc1bca24644cb9a2862b35654500ba648a501691545f80905c4",
  "./ortografia/es.bin": "ff5d3d2598d5df904af540a60a917b0241886d0c5628b307c007aff8e7825aa8",
  "./ortografia/frecuentes.txt": "53e60d6e60b71946009fbeb3973a35f850304271ce1d84a8f6d0d4d08afd4be1",
  "./ortografia/vos.bin": "f8726b3d7eeadbc5932641bc5c066097a8bdc1ce0bf6b2f79725a52503e8c8fc",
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
