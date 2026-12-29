/* Guionero · una sola pestaña a la vez.
 *
 * El guion abierto se guarda en claves del navegador que comparten todas las pestañas. Con dos pestañas en guiones
 * distintos, lo escrito en una se guardaba encima del guion de la otra. Por eso solo una pestaña usa Guionero:
 * - Al abrir otra, pasa un instante por otra-pestana.html, que pide a la primera que guarde y le ceda el turno.
 * - La primera guarda, deja de escribir y se queda en otra-pestana.html con el botón «Usar Guionero aquí».
 * Se carga antes que el resto de la aplicación.
 */
(() => {
  'use strict';
  const OWNER_KEY = 'guionero_tab_owner_v1';
  const CHANNEL = 'guionero-tabs';
  const PAGE = './otra-pestana.html';
  if (window.__guioneroStorageFallback) return; // Sin almacenamiento compartido no hay nada que mezclar.
  const store = window.localStorage;
  const id = 'tab-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  const owner = () => { try { return store.getItem(OWNER_KEY); } catch (_) { return id; } };
  const claim = () => { try { store.setItem(OWNER_KEY, id); } catch (_) {} };
  const release = () => { if (owner() === id) try { store.removeItem(OWNER_KEY); } catch (_) {} };

  // En la pantalla de inicio del iPhone Guionero tiene su propio almacén y una sola ventana: si quedó un turno anotado
  // es de cuando el teléfono cerró la app, no de otra pestaña.
  if (owner() && navigator.standalone !== true) { window.stop?.(); location.replace(PAGE + '?abrir'); return; } // stop() va antes: si no, cancela el cambio de página.
  claim();
  // El navegador suelta este candado si la pestaña se cierra o falla: así la siguiente sabe que no hay a quién esperar.
  try { navigator.locks?.request('guionero-tab', () => new Promise(() => {})).catch(() => {}); } catch (_) {}

  let parked = false, handing = false, channel = null;
  // Desde aquí esta pestaña ya no puede guardar nada, ni al cerrarse.
  function park() {
    if (parked) return;
    parked = true;
    window.__guioneroTabParked = true;
    window.__guioneroSafeStorage = {
      get length() { return store.length; }, key: i => store.key(i), getItem: k => store.getItem(k),
      setItem() {}, removeItem() {}, clear() {}
    };
    location.replace(PAGE);
  }
  async function handOver() {
    if (parked || handing) return;
    if (owner() !== id) { park(); return; }
    handing = true;
    channel.postMessage({ type: 'saving' });
    try {
      const api = window.GuioneroProjectLibraryAPI;
      if (api) {
        const end = Date.now() + 5000;
        while (api.isBusy() && Date.now() < end) await new Promise(r => setTimeout(r, 60));
        if (owner() === id) await api.saveNow();
      }
    } catch (err) { console.warn('Guionero: no se pudo guardar antes de ceder la pestaña', err); }
    if (owner() === id) release();
    channel.postMessage({ type: 'released' });
    park();
  }
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = e => { if (e.data?.type === 'request') handOver(); };
  } catch (_) {}
  // Si otra pestaña tomó el turno mientras esta estaba dormida, no se guarda nada: lo de la otra es más nuevo.
  const check = () => { if (parked || handing) return; const now = owner(); if (!now) claim(); else if (now !== id) park(); };
  window.addEventListener('storage', e => { if (e.key === OWNER_KEY && e.newValue && e.newValue !== id && !handing) park(); });
  window.addEventListener('focus', check);
  window.addEventListener('pageshow', e => { if (e.persisted) check(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
  window.addEventListener('pagehide', release);
})();
