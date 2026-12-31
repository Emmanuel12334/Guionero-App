/* Guionero · app instalable, sin internet y con actualizaciones.
 *
 * - Pantalla de carga: index.html la pinta desde el primer instante y aquí se quita cuando todo está en su sitio.
 * - sw.js guarda la app en el dispositivo para que abra sin internet.
 * - Actualizaciones: al abrir se usa siempre la última que ya se descargó. Si llega una con Guionero abierto, se avisa
 *   con «Actualizar»; nunca se recarga sola mientras alguien escribe, y antes de recargar se guarda.
 * - Al recargar con F5 o Ctrl+R también se guarda antes. Con el botón del navegador no se puede esperar, pero el texto ya está a salvo.
 * - Configuración → App: instalar, versión y buscar actualización.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = () => window.GuioneroProjectLibraryAPI || null;
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const en = () => document.documentElement.lang === 'en';
  const installed = () => navigator.standalone === true || !!window.matchMedia?.('(display-mode: standalone)').matches;
  const ios = window.__guioneroIOSDevice === true;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const canWork = 'serviceWorker' in navigator && window.isSecureContext && (!local || window.GUIONERO_CONFIG?.offlineOnLocalhost === true) && !window.__guioneroStorageFallback;

  /* ---------- Color de la barra del teléfono ---------- */
  const themeMeta = document.querySelector('meta[name="theme-color"]');
  const paintBar = () => { if (themeMeta && !$('guioneroSplash')) themeMeta.content = getComputedStyle(document.body).getPropertyValue('--panel').trim() || '#ffffff'; };
  new MutationObserver(paintBar).observe(document.body, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Pantalla de carga ---------- */
  function layoutKey() {
    const parts = ['mainTitle', 'paneScript', 'script', 'tabScript', 'exportBtn', 'paper'].map(id => { const r = $(id)?.getBoundingClientRect(); return r ? [r.x, r.y, r.width].map(Math.round).join() : ''; });
    const line = document.querySelector('#script .script-line')?.getBoundingClientRect();
    return parts.join('|') + '|' + (line ? Math.round(line.y) + ',' + Math.round(line.width) : '') + '|' + document.body.className;
  }
  async function settled() {
    const end = Date.now() + 5000;
    let last = '', calm = Date.now();
    while (Date.now() < end) {
      const key = layoutKey(), now = Date.now();
      if (key !== last || window.GuioneroStudioBooting || window.__guioneroStudioHydrating || api()?.isBusy?.()) { last = key; calm = now; }
      else if (now - calm >= 180) return;
      await sleep(30);
    }
  }
  let hidden = false;
  function hideSplash() {
    if (hidden) return;
    hidden = true;
    const splash = $('guioneroSplash');
    if (!splash) return;
    splash.classList.add('gsp-out');
    const done = () => { splash.remove(); paintBar(); window.dispatchEvent(new CustomEvent('guionero-listo')); };
    setTimeout(done, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 240);
  }

  /* ---------- Actualizaciones ---------- */
  const RELOAD_KEY = 'guionero_app_reload_v1';
  let registration = null, applying = false, later = false, lastCheck = 0;
  const waiting = () => registration?.waiting || null;
  function recentReload() { try { return Date.now() - Number(sessionStorage.getItem(RELOAD_KEY) || 0) < 60000; } catch (_) { return true; } }
  function reload() { try { sessionStorage.setItem(RELOAD_KEY, String(Date.now())); } catch (_) {} location.reload(); }
  // Guarda lo escrito, activa la versión nueva y vuelve a abrir en el mismo guion.
  async function applyUpdate({ save = true } = {}) {
    if (applying) return;
    applying = true;
    try {
      if (save) {
        const end = Date.now() + 8000;
        while (api()?.isBusy?.() && Date.now() < end) await sleep(80);
        await api()?.saveNow?.();
        if (window.GuioneroAccount?.enabled && navigator.onLine) await Promise.race([Promise.resolve(window.GuioneroAccount.flush?.()).catch(() => {}), sleep(3000)]);
      }
      const worker = waiting();
      if (worker) {
        const changed = new Promise(r => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
        worker.postMessage({ type: 'guionero-activar' });
        await Promise.race([changed, sleep(6000)]);
      }
      if (save && api()?.isDirty?.()) await api().saveNow(); // Lo que se escribió mientras se preparaba.
      reload();
    } catch (err) {
      applying = false;
      console.warn('Guionero: no se pudo actualizar', err);
      const button = $('guioneroUpdateNow'), text = $('guioneroUpdateText');
      if (button) button.disabled = false;
      if (text) text.textContent = en() ? 'Your changes could not be saved, so Guionero was not updated. Try again.' : 'No se pudo guardar lo que escribiste, así que no se actualizó. Inténtalo otra vez.';
    }
  }
  function offerUpdate() {
    if (applying || later || $('guioneroUpdate')) return;
    const bar = document.createElement('section');
    bar.id = 'guioneroUpdate'; bar.className = 'guionero-update'; bar.setAttribute('role', 'status'); bar.dataset.translationProtect = 'true';
    const text = document.createElement('p'); text.id = 'guioneroUpdateText';
    text.textContent = en() ? 'There is a new version of Guionero.' : 'Hay una versión nueva de Guionero.';
    const now = document.createElement('button'); now.type = 'button'; now.id = 'guioneroUpdateNow'; now.className = 'primary'; now.textContent = en() ? 'Update' : 'Actualizar';
    const wait = document.createElement('button'); wait.type = 'button'; wait.id = 'guioneroUpdateLater'; wait.textContent = en() ? 'Later' : 'Luego';
    now.addEventListener('click', () => { now.disabled = true; text.textContent = en() ? 'Saving and updating…' : 'Guardando y actualizando…'; applyUpdate(); });
    wait.addEventListener('click', () => { later = true; bar.remove(); }); // Entra sola la próxima vez que se abra.
    bar.append(text, now, wait);
    document.body.appendChild(bar);
  }
  async function check() {
    if (!registration || !navigator.onLine) return;
    lastCheck = Date.now();
    try { await registration.update(); } catch (_) {}
  }
  function watch(worker) {
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate();
      renderSettings();
    });
  }
  // Al abrir: si ya hay una versión nueva descargada, se pone antes de quitar la pantalla de carga.
  async function startUpdates() {
    if (!canWork) return;
    registration = await navigator.serviceWorker.getRegistration('./') || null;
    if (waiting() && navigator.serviceWorker.controller && !recentReload()) { applyUpdate({ save: false }); await sleep(9000); }
  }
  async function keepUpdated() {
    if (!canWork) return;
    try { registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }); }
    catch (err) { console.warn('Guionero: no se pudo preparar para abrir sin internet', err); return; }
    lastCheck = Date.now();
    registration.addEventListener('updatefound', () => watch(registration.installing));
    watch(registration.installing);
    if (waiting() && navigator.serviceWorker.controller) offerUpdate();
    // Otra pestaña puso la versión nueva: esta sigue con la anterior hasta que se actualice.
    let had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !applying) offerUpdate(); had = true; renderSettings(); });
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - lastCheck > 5 * 60 * 1000) check(); };
    document.addEventListener('visibilitychange', again);
    window.addEventListener('online', () => check());
    setInterval(again, 10 * 60 * 1000);
    renderSettings();
  }

  /* ---------- Recargar con el teclado: primero se guarda ---------- */
  let reloading = false;
  document.addEventListener('keydown', async e => {
    const key = e.key.toLowerCase();
    if (e.shiftKey || e.altKey || !(key === 'f5' && !e.ctrlKey && !e.metaKey || key === 'r' && (e.ctrlKey || e.metaKey)) || !api() || reloading || $('guioneroSplash')) return;
    e.preventDefault();
    reloading = true;
    const note = $('toast');
    if (note) { note.textContent = en() ? 'Saving and refreshing…' : 'Guardando y actualizando…'; note.classList.add('show'); }
    try {
      await Promise.race([api().saveNow(), sleep(8000).then(() => { throw new Error('tardó demasiado'); })]);
      if (window.GuioneroAccount?.enabled && navigator.onLine) await Promise.race([Promise.resolve(window.GuioneroAccount.flush?.()).catch(() => {}), sleep(2500)]);
      location.reload();
    } catch (err) {
      reloading = false;
      console.warn('Guionero: no se pudo guardar antes de recargar', err);
      if (note) { note.textContent = en() ? 'Your changes could not be saved, so the page was not refreshed. Try again.' : 'No se pudo guardar lo que escribiste, así que no se actualizó. Inténtalo otra vez.'; setTimeout(() => note.classList.remove('show'), 5000); }
    }
  }, true);

  /* ---------- Configuración → App ---------- */
  let installPrompt = null, checkNote = '';
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; renderSettings(); });
  window.addEventListener('appinstalled', () => { installPrompt = null; renderSettings(); });
  async function version() {
    try {
      const key = (await caches.keys()).find(k => k.startsWith('guionero-app|' + new URL('./', location.href).href + '|'));
      const m = key?.split('|').pop().match(/^(\d{4})-(\d{2})-(\d{2})-(\w+)$/);
      return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString(en() ? 'en' : 'es', { day: 'numeric', month: 'short', year: 'numeric' }) + ' (' + m[4].slice(0, 4) + ')' : '';
    } catch (_) { return ''; }
  }
  async function renderSettings() {
    const box = $('guioneroSettingsApp');
    if (!box) return;
    const e = en(), ready = canWork && !!registration?.active, v = ready ? await version() : '';
    const el = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
    const title = el('h3', 'App');
    const row = el('div', '', 'gacc-settings-row'), info = el('div', '', 'gacc-settings-info');
    info.append(el('strong', installed() ? (e ? 'Installed on this device' : 'Instalada en este dispositivo') : (e ? 'Install Guionero as an app' : 'Instala Guionero como app')),
      el('span', ready ? (e ? 'Opens without internet. ' : 'Abre sin internet. ') + (v ? (e ? 'Version ' : 'Versión ') + v : '') : canWork ? (e ? 'Getting ready to open without internet…' : 'Preparándose para abrir sin internet…') : (e ? 'This browser can’t open it without internet.' : 'Este navegador no puede abrirla sin internet.')));
    row.append(info);
    if (!installed() && installPrompt) {
      const b = el('button', e ? 'Install' : 'Instalar', 'outline-button'); b.type = 'button'; b.id = 'guioneroInstallBtn';
      b.addEventListener('click', async () => { const p = installPrompt; installPrompt = null; try { await p.prompt(); } catch (_) {} renderSettings(); });
      row.append(b);
    } else if (ready) {
      const b = el('button', waiting() ? (e ? 'Update' : 'Actualizar') : (e ? 'Check for updates' : 'Buscar actualización'), 'outline-button'); b.type = 'button'; b.id = 'guioneroCheckUpdateBtn';
      b.addEventListener('click', async () => {
        if (waiting()) { b.disabled = true; applyUpdate(); return; }
        if (!navigator.onLine) { checkNote = en() ? 'You are offline.' : 'No hay internet ahora mismo.'; renderSettings(); return; }
        b.disabled = true; b.textContent = en() ? 'Checking…' : 'Buscando…';
        await check();
        const coming = registration.installing;
        if (coming) await new Promise(r => { const f = () => { if (coming.state !== 'installing') r(); }; coming.addEventListener('statechange', f); f(); setTimeout(r, 30000); });
        checkNote = waiting() ? '' : (en() ? 'You have the latest version.' : 'Ya tienes la última versión.');
        renderSettings();
      });
      row.append(b);
    }
    const parts = [title, row];
    if (!installed() && !installPrompt) parts.push(el('div', ios
      ? (e ? 'In Safari, tap Share and then “Add to Home Screen”. The first time you open it, sign in with your account.' : 'En Safari, toca Compartir y luego «Añadir a pantalla de inicio». La primera vez que la abras, entra con tu cuenta.')
      : (e ? 'In your browser menu, choose “Install app” or “Add to Home screen”.' : 'En el menú del navegador, elige «Instalar app» o «Añadir a pantalla de inicio».'), 'setting-hint'));
    if (checkNote) parts.push(Object.assign(el('div', checkNote, 'setting-hint'), { id: 'guioneroUpdateNote' }));
    box.replaceChildren(...parts);
    box.hidden = false;
  }
  window.addEventListener('guionero-settings-rendered', () => { checkNote = ''; renderSettings(); });

  window.GuioneroApp = Object.freeze({ check, version, installed, waiting: () => !!waiting(), ready: () => !!registration?.active });

  (async () => {
    try { await Promise.race([startUpdates(), sleep(9000)]); } catch (_) {}
    if (applying) return;
    try { await Promise.race([Promise.resolve(api()?.ready?.()).then(settled), sleep(7000)]); } catch (_) {}
    hideSplash();
    keepUpdated();
  })();
})();
