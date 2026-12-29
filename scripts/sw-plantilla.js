/* Guionero · copia para abrir sin internet. ARCHIVO GENERADO: no lo cambies a mano.
 *
 * Se crea con «node scripts/crear-sw.js» a partir de scripts/sw-plantilla.js, y hay que volver a crearlo cada vez que
 * cambia un archivo de la app (las pruebas de la propuesta fallan si se olvida).
 * - Cada versión se guarda entera o no se guarda: se comprueba la huella de cada archivo, así nunca se mezclan dos.
 * - La versión nueva espera. guionero-app.js la activa al abrir Guionero o cuando se toca «Actualizar».
 */
'use strict';
const VERSION = '__VERSION__';
const FILES = __FILES__;
const PREFIX = 'guionero-app|' + self.registration.scope + '|';
const CACHE = PREFIX + VERSION;
// El inicio de sesión de Google (Firebase) también hace falta para abrir la cuenta sin internet. Su dirección lleva la versión.
const FIREBASE = __FIREBASE__;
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
