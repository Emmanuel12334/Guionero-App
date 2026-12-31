/* Guionero · copia para abrir sin internet. ARCHIVO GENERADO: no lo cambies a mano.
 *
 * Se crea con «node scripts/crear-sw.js» a partir de scripts/sw-plantilla.js, y hay que volver a crearlo cada vez que
 * cambia un archivo de la app (las pruebas de la propuesta fallan si se olvida).
 * - Cada versión se guarda entera o no se guarda: se comprueba la huella de cada archivo, así nunca se mezclan dos.
 * - La versión nueva espera. guionero-app.js la activa al abrir Guionero o cuando se toca «Actualizar».
 */
'use strict';
const VERSION = '2026-12-31-6dd44b84';
const FILES = {
  "./guionero-account.js?v=20261230h": "fd52fae446b56e2aed249ca9246511c773205c6e2edcbec242e8b6bfbb11d691",
  "./guionero-app.js?v=20261230i": "5fd74bbaadfba7acbe24143d0b6de7366f16317a61b516f64a8434102fbc7dd3",
  "./guionero-bienvenida.css?v=20261230i": "5c48cd8ee8c7bf46240e64840a084e705dcf47fcf6e87bca18d6922a195d8dbc",
  "./guionero-bienvenida.js?v=20261230i": "c4c4f5b08becf30137e557931619c5922efc72455da81649035ba50d9b473276",
  "./guionero-brushes.js?v=20261228a": "2d9ddacf98b4f14cb39e22da4e45c039bc1d19246ff4b32650328cf3e737d346",
  "./guionero-buscar.js?v=20261230b": "0e9f5a78bda99f774b7f981f2c2e3121741ca44e606829aaa409fb34ffb7886f",
  "./guionero-comments.css?v=20261230h": "eb65e4d02248e21182352e3789a2ad93b6441fb981b546e97f5b79a02240a11b",
  "./guionero-comments.js?v=20261230h": "1866e789bb937abb04e41b3a937b04bd65288389d3eb1d40793ff68a69b8799c",
  "./guionero-config.js?v=20261220d": "31a57086aefc54ba8746e10635b9d213e9ce2a77e342455faa4e98f72dc5e905",
  "./guionero-distribucion.css?v=20261230i": "a78d85477a03a822a81a9093fbe5e44c7030b204346cf44d6ac8cddbb0585842",
  "./guionero-distribucion.js?v=20261230i": "25ea93fed61c44911faa760996deeb4739b2339b74f468a0f1945527f065d327",
  "./guionero-editor-copy.js?v=20261227a": "08bd2de5ea4996a3cf8c3bca43a4679e3d3a6007e0330899df58ff091b2a7da7",
  "./guionero-fountain.js?v=20261230a": "cb66c198c08e9711aa2ee725494b6c43a9c7cb8eef2c2b1fb82bf030a5aed71a",
  "./guionero-google-drive.js?v=20261223a": "a90d01d06bfb997c0da3818e9253d1a061195a25179bdf933a700d236c837b3c",
  "./guionero-mobile-crossplatform.css?v=20261230h": "839e1433f93dc351782daa6184a44fc16a1154ef19665e472e6564c0acb683d7",
  "./guionero-mobile-crossplatform.js?v=20261230f": "4e34f61981a02c68223867e7c460f10b2a1e7b280fff55a40d3ba479c7019fc2",
  "./guionero-ortografia.js?v=20261230h": "3f1735a2d841e14576531a9dd8ce949754bf27a26fac9e453da0ebb0e0fda7d4",
  "./guionero-paint-freeform.css?v=20261229a": "eea068107b132392637c43ee122fb55fcfb88c1f08f92ebebec996d60b5e142f",
  "./guionero-paint-freeform.js?v=20261231a": "a797e99e8bcc52e188eddcba2c05f2c106dcf3ccef919853a2d5d7df8f94dc47",
  "./guionero-panel.css?v=20261230i": "a829ff15e7f85512702182acd1b03203d7544957e4ab5b4bd7339a6cd8e988fe",
  "./guionero-panel.js?v=20261230i": "3df0115bb8a13d140332ef52b76b38465279413a3bd4ccdc80b26fdf21ade99f",
  "./guionero-print.js?v=20261230f": "55a49799383e37631e96c4d445c0368732eaea6c1bc8974c6a3a5354f772a569",
  "./guionero-production.css?v=20261220d": "195800630bd17cbf7730b2881f2b998a6a6276dd2ef39a4fd5a1b9263162548a",
  "./guionero-production.js?v=20261230b": "5e264fe647eb1848ea5effdfb6ebb271b912c7abc919b69fb48d731b529a2b93",
  "./guionero-script-page.css?v=20261226a": "2123bff0932d6f1e1e97bac016f5c6ffad293a0f0c1a2f56d4bce723de3b7fc1",
  "./guionero-script-pages.js?v=20261230f": "3fbf9b95578cb1a28e6487935196b3726b31c9201d7bf5b7d96dae6b211c6e57",
  "./guionero-script-paste.js?v=20261230a": "9a51f1006b4fa6ffc2ee885d73ff226981cd76dd0b312ddcbe5abcd6553910ee",
  "./guionero-tabs.js?v=20261229c": "b740dc8eaf6af24ab6ca5dfb0b1d8d5372dc5fe4fcb275d806d3501366e891dd",
  "./guionero-tildes.js?v=20261230h": "b4ab0eb81cc46edf4e13097793c67deacf34ce5476b4459e8140ba4b73a6b967",
  "./guionero-undo.js?v=20261231a": "d4edddace994ac63fd9293121a0d33ef65551465ae89a228266be69f090ad1fe",
  "./guionero-versiones.js?v=20261230b": "e1ed1b991a0f616f9a931acddd51e2ac67bd92d4de7c954b8b7dc5cab3fb8fa8",
  "./guionero-writing-aids.js?v=20261230g": "722aca9f537515235ab31ed49c7436cf34b9b467784ae219f0e7871d04333a48",
  "./iconos/icono-192.png": "b91323c2a908f74fa93040fb253d09216b5d657201d2eaa65afeb66fbd3642d0",
  "./index.html": "4c656fe3e9271888b1056649f91ff742f592c0e771b962e00aa33c414e98bf69",
  "./manifest.webmanifest": "8ac1a75c8b21ded836e591a0b6d5886413ee12ae1e677955d4a4dc007ba34e71",
  "./ortografia/en.bin": "9f82e7962d237fc1bca24644cb9a2862b35654500ba648a501691545f80905c4",
  "./ortografia/es.bin": "ff5d3d2598d5df904af540a60a917b0241886d0c5628b307c007aff8e7825aa8",
  "./ortografia/frecuentes.txt": "53e60d6e60b71946009fbeb3973a35f850304271ce1d84a8f6d0d4d08afd4be1",
  "./ortografia/otros.txt": "55c7bf2a0d070e18ddc935799717a56a60dfe45341a6cc31ae52d39d82d89c0d",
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
