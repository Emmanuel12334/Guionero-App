/* Guionero · cuenta de Google y guiones sincronizados en vivo.
 *
 * - Para usar Guionero en la web publicada hay que entrar con una cuenta de Google (Firebase Authentication).
 * - Cada guion se guarda en la cuenta, en Firebase Realtime Database:
 *     users/{uid}/index/{proyecto}       título, hash, fecha y dispositivo del último cambio (pequeño)
 *                                        (de un guion borrado queda solo una marca: deleted y la fecha)
 *     users/{uid}/docs/{proyecto}        el proyecto completo como texto JSON (sin imágenes)
 *     users/{uid}/media/{proyecto}/{h}   cada imagen o capa de Paint, una sola vez por contenido
 *     users/{uid}/mediaIndex/{proyecto}/{h}  qué imágenes hay y cuándo se subieron
 * - El navegador sigue guardando todo como antes (biblioteca local). La nube se actualiza menos de
 *   un segundo después de dejar de escribir, y el otro dispositivo recibe el cambio al momento.
 * - Cada cuenta tiene sus propios guiones también en el dispositivo: al entrar con otra, los de la anterior se
 *   guardan aparte y vuelven al entrar de nuevo con ella. Cambiar de cuenta nunca borra ni mezcla guiones.
 * - Si dos dispositivos escriben en el mismo guion a la vez, se queda el último cambio.
 * - Sin configuración de Firebase, o en una dirección que no está en signInHosts, no hace nada.
 */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const config = () => window.GUIONERO_CONFIG || {};
  const storage = () => window.__guioneroSafeStorage || window.localStorage;
  const SDK_VERSION = String(config().firebaseSdkVersion || '13.5.1');
  const OWNER_KEY = 'guionero_account_owner_v1';
  const LINKS_KEY = 'guionero_account_links_v1';
  const DEVICE_KEY = 'guionero_account_device_v1';
  const MEDIA_MIN_LENGTH = 1024;
  const PUSH_IDLE_MS = Number(config().accountPushIdleMs) > 0 ? Number(config().accountPushIdleMs) : 700;
  const PUSH_MAX_WAIT_MS = 2500;
  const APPLY_QUIET_MS = 1500;
  const MEDIA_GC_AGE_MS = 10 * 60 * 1000;
  const DEFAULT_TITLES = new Set(['Mi guion', 'Mi guion para YouTube']); // El segundo, hasta el 2026-12-30.

  function firebaseSettings() {
    const fb = config().firebase;
    if (!fb || typeof fb !== 'object') return null;
    if (!fb.apiKey || !fb.authDomain || !fb.databaseURL || !fb.projectId) return null;
    return fb;
  }
  function hostRequiresSignIn() {
    const hosts = Array.isArray(config().signInHosts) ? config().signInHosts : [];
    return hosts.map(h => String(h).toLowerCase()).includes(String(location.hostname).toLowerCase());
  }
  const testBackend = window.GuioneroAccountTestBackend || null;
  if (!hostRequiresSignIn() || (!firebaseSettings() && !testBackend)) {
    window.GuioneroAccount = Object.freeze({ enabled: false, state: () => 'off' });
    return;
  }

  /* ---------- Datos de este navegador ---------- */
  function readJson(key, fallback) {
    try { const v = JSON.parse(storage().getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch (_) { return fallback; }
  }
  function writeJson(key, value) { try { storage().setItem(key, JSON.stringify(value)); } catch (_) {} }
  function deviceId() {
    let id = '';
    try { id = storage().getItem(DEVICE_KEY) || ''; } catch (_) {}
    if (!id) { id = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); try { storage().setItem(DEVICE_KEY, id); } catch (_) {} }
    return id;
  }
  const DEVICE = deviceId();
  const owner = () => readJson(OWNER_KEY, null);
  // Al cerrar sesión se recuerda de quién son los guiones de este dispositivo, pero hay que volver a entrar para verlos.
  const hasSession = () => { const o = owner(); return !!o?.uid && !o.signedOut; };
  function linksFor(uid) { const all = readJson(LINKS_KEY, {}); return all[uid] && typeof all[uid] === 'object' ? all[uid] : {}; }
  function setLink(uid, pid, link) { const all = readJson(LINKS_KEY, {}); all[uid] = { ...(all[uid] || {}), [pid]: { ...link, at: Date.now() } }; writeJson(LINKS_KEY, all); }
  // Guiones borrados aquí que aún no se han borrado de la cuenta (por ejemplo, sin conexión).
  const DELETED_KEY = 'guionero_account_deleted_v1';
  function pendingDeletes(uid) { const all = readJson(DELETED_KEY, {}); return all[uid] && typeof all[uid] === 'object' ? all[uid] : {}; }
  function setPendingDeletes(uid, map) { const all = readJson(DELETED_KEY, {}); if (Object.keys(map).length) all[uid] = map; else delete all[uid]; writeJson(DELETED_KEY, all); }
  function dropLinks(uid, pids) { const all = readJson(LINKS_KEY, {}); if (!all[uid]) return; for (const pid of pids) delete all[uid][pid]; writeJson(LINKS_KEY, all); }
  const libraryApi = () => window.GuioneroProjectLibraryAPI || null;

  /* ---------- Huellas ---------- */
  async function sha256(text) {
    if (window.crypto?.subtle) {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
    }
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const ch = text.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'f' + text.length.toString(16) + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }
  const mediaCache = new Map(); // hash -> data URL
  // Evita volver a calcular la huella de imágenes de varios MB en cada cambio: se compara el texto exacto.
  const hashMemo = new Map();
  function memoKey(v) { let k = v.length + ':'; for (let i = 0; i < 48; i++) k += v.charCodeAt(Math.floor((v.length - 1) * i / 47)); return k; }
  async function mediaHash(v) {
    const key = memoKey(v), hit = hashMemo.get(key);
    if (hit && hit.value === v) return hit.hash;
    const hash = await sha256(v);
    hashMemo.set(key, { value: v, hash });
    if (hashMemo.size > 400) hashMemo.delete(hashMemo.keys().next().value);
    return hash;
  }

  // Separa las imágenes (data URLs largas) del proyecto y quita el historial de deshacer de Paint.
  async function packProject(record) {
    const media = new Map();
    const strings = [];
    const body = { title: record.title || '', theme: record.theme || 'light', localState: record.localState || {}, studio: record.studio || null };
    const clone = (window.GuioneroRapido?.copiar || (x => JSON.parse(JSON.stringify(x))))(body); // Las imágenes se comparten: no cambian.
    for (const b of clone.studio?.boards || []) for (const l of b.layers || []) { l.undo = []; l.redo = []; }
    (function walk(node) {
      if (!node || typeof node !== 'object') return;
      for (const key of Object.keys(node)) {
        const v = node[key];
        if (typeof v === 'string' && v.length >= MEDIA_MIN_LENGTH && v.startsWith('data:')) strings.push([node, key, v]);
        else if (v && typeof v === 'object') walk(v);
      }
    })(clone);
    for (const [node, key, value] of strings) {
      const h = await mediaHash(value);
      media.set(h, value); mediaCache.set(h, value);
      node[key] = { __gacc_media: h };
    }
    const json = JSON.stringify(clone);
    return { json, hash: await sha256(json), media, title: body.title };
  }
  function unpackRefs(obj) {
    const refs = new Set();
    (function walk(node) {
      if (!node || typeof node !== 'object') return;
      for (const key of Object.keys(node)) {
        const v = node[key];
        if (v && typeof v === 'object' && typeof v.__gacc_media === 'string' && Object.keys(v).length === 1) refs.add(v.__gacc_media);
        else if (v && typeof v === 'object') walk(v);
      }
    })(obj);
    return refs;
  }
  function restoreRefs(obj) {
    (function walk(node) {
      if (!node || typeof node !== 'object') return;
      for (const key of Object.keys(node)) {
        const v = node[key];
        if (v && typeof v === 'object' && typeof v.__gacc_media === 'string' && Object.keys(v).length === 1) node[key] = mediaCache.get(v.__gacc_media) || null;
        else if (v && typeof v === 'object') walk(v);
      }
    })(obj);
    return obj;
  }
  function isEmptyDefault(record) {
    const blocks = record?.localState?.blocks || [];
    const title = String(record?.title || '').trim();
    const studio = record?.studio || {};
    const hasMedia = (studio.images || []).length > 0 || (studio.boards || []).some(b => b.data || (b.objects || []).length || (b.layers || []).some(l => l.data));
    const hasNodes = (studio.utilityNodes || []).length > 0 || (studio.backgrounds || []).length > 0 || (studio.pages || []).some(p => (p?.blocks || []).some(b => String(b?.text || '').trim()));
    return (!title || DEFAULT_TITLES.has(title)) && !blocks.some(b => String(b?.text || '').trim()) && !hasMedia && !hasNodes && !(record?.localState?.comments?.threads || []).length;
  }

  /* ---------- Conexión con Firebase ---------- */
  let backendPromise = null;
  function loadBackend() {
    if (backendPromise) return backendPromise;
    if (testBackend) { backendPromise = Promise.resolve(testBackend.create()); return backendPromise; }
    backendPromise = (async () => {
      const base = 'https://www.gstatic.com/firebasejs/' + SDK_VERSION + '/';
      const [appM, authM, dbM] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-auth.js'), import(base + 'firebase-database.js')]);
      const app = appM.initializeApp(firebaseSettings(), 'guionero');
      const auth = authM.getAuth(app);
      try { auth.languageCode = 'es'; } catch (_) {}
      const db = dbM.getDatabase(app);
      const provider = new authM.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const userOf = u => u ? { uid: u.uid, email: u.email || '', name: u.displayName || '', photo: u.photoURL || '' } : null;
      authM.getRedirectResult(auth).catch(err => showGateError(err));
      return {
        onAuth: cb => authM.onAuthStateChanged(auth, u => cb(userOf(u))),
        signIn: async () => {
          try { await authM.signInWithPopup(auth, provider); }
          catch (err) {
            const code = String(err?.code || '');
            if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') { await authM.signInWithRedirect(auth, provider); return; }
            throw err;
          }
        },
        signOut: () => authM.signOut(auth),
        get: async path => (await dbM.get(dbM.ref(db, path))).val(),
        update: (path, patch) => dbM.update(dbM.ref(db, path), patch),
        onValue: (path, cb, onError) => dbM.onValue(dbM.ref(db, path), snap => cb(snap.val()), onError),
        onConnected: cb => dbM.onValue(dbM.ref(db, '.info/connected'), snap => cb(snap.val() === true))
      };
    })();
    backendPromise.catch(() => { backendPromise = null; });
    return backendPromise;
  }

  /* ---------- Estilos ---------- */
  (function injectStyles() {
    const style = document.createElement('style');
    style.id = 'guioneroAccountStyles';
    style.textContent = `
.gacc-gate{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:max(18px,env(safe-area-inset-top)) 18px max(18px,env(safe-area-inset-bottom));background:var(--app,#f4f5f8);color:var(--ink,#202124);overflow:auto;box-sizing:border-box}
.gacc-gate[hidden]{display:none}
.gacc-card{width:min(100%,420px);background:var(--panel,#fff);border:1px solid var(--line,#d8dce4);border-radius:20px;padding:30px 26px;box-shadow:0 24px 80px rgba(0,0,0,.12);text-align:center;box-sizing:border-box}
.gacc-kicker{font-size:11px;font-weight:850;letter-spacing:.16em;color:var(--accent,#315efb)}
.gacc-card h1{font-size:24px;line-height:1.2;margin:10px 0 10px}
.gacc-card p{font-size:14px;line-height:1.55;color:var(--muted,#5f6368);margin:0 0 22px}
.gacc-google{display:inline-flex;align-items:center;justify-content:center;gap:12px;width:100%;min-height:48px;border-radius:12px;border:1px solid #c6cad2;background:#fff;color:#1f1f1f;font:inherit;font-size:15px;font-weight:700;cursor:pointer;padding:10px 16px}
.gacc-google:disabled{opacity:.6;cursor:default}
.gacc-google svg{width:20px;height:20px;flex:0 0 20px}
.gacc-error{min-height:20px;margin-top:14px;font-size:13px;line-height:1.45;color:#c34d55}
.gacc-note{margin-top:16px;font-size:12px;line-height:1.5;color:var(--muted,#5f6368)}
.gacc-btn .gacc-dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#8c929d;margin-right:6px;vertical-align:middle}
.gacc-btn[data-state="synced"] .gacc-dot{background:#25a36a}
.gacc-btn[data-state="saving"] .gacc-dot{background:#e5a50a}
.gacc-btn[data-state="offline"] .gacc-dot,.gacc-btn[data-state="error"] .gacc-dot{background:#c34d55}
.gacc-overlay{position:fixed;inset:0;z-index:2147483200;background:rgba(8,10,15,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.gacc-dialog{width:min(100%,420px);max-height:calc(100dvh - 32px);overflow:auto;background:var(--panel,#fff);color:var(--ink,#202124);border:1px solid var(--line,#d8dce4);border-radius:16px;padding:22px;box-sizing:border-box;box-shadow:0 24px 70px rgba(0,0,0,.3)}
.gacc-dialog h2{font-size:18px;margin:0 0 8px}
.gacc-dialog p{font-size:14px;line-height:1.5;margin:0 0 14px;color:var(--muted,#5f6368)}
.gacc-dialog .gacc-who{font-weight:800;color:var(--ink,#202124);word-break:break-all}
.gacc-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:6px}
.gacc-actions button{font:inherit;font-size:14px;min-height:44px;cursor:pointer;border:1px solid var(--line,#d8dce4);border-radius:10px;padding:10px 14px;background:var(--panel,#fff);color:inherit}
.gacc-actions button.primary{background:var(--accent,#315efb);color:#fff;border-color:transparent}
.gacc-actions button.danger{color:#c34d55}
#guioneroSettingsAccount{grid-column:1/-1}
.gacc-settings-row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
.gacc-settings-info{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 180px;font-size:12px;color:var(--muted,#5f6368)}
.gacc-settings-info strong{color:var(--ink,#202124);font-size:14px;overflow-wrap:anywhere}
#guioneroSettingsSignOutBtn{min-height:44px;color:#c34d55}
#guioneroSettingsAccount .setting-hint{margin-top:8px;font-size:11px;line-height:1.4;color:var(--muted,#5f6368)}
@media (max-width:520px){.gacc-card{padding:26px 18px}.gacc-card h1{font-size:22px}.gacc-actions button{flex:1 1 100%}}
`;
    document.head.appendChild(style);
  })();

  /* ---------- Pantalla de entrada ---------- */
  const GOOGLE_SVG = '<svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
  const gate = document.createElement('div');
  gate.className = 'gacc-gate';
  gate.id = 'guioneroAccountGate';
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-labelledby', 'gaccGateTitle');
  gate.innerHTML = '<div class="gacc-card"><div class="gacc-kicker">GUIONERO</div><h1 id="gaccGateTitle">Entra con tu cuenta de Google</h1>' +
    '<p>Tus guiones se guardan en tu cuenta y aparecen en tu teléfono, tablet o computadora. Si abres el mismo guion en dos dispositivos, los cambios se ven en los dos.</p>' +
    '<button type="button" class="gacc-google" id="gaccSignInBtn">' + GOOGLE_SVG + '<span>Continuar con Google</span></button>' +
    '<div class="gacc-error" id="gaccGateError" role="alert"></div>' +
    '<div class="gacc-note" id="gaccGateNote"></div></div>';
  gate.hidden = true;
  let locked = false;
  function lockApp(on) {
    locked = on;
    gate.hidden = !on;
    for (const el of document.body.children) {
      if (el === gate || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') continue;
      if (on) { if (!el.hasAttribute('inert')) { el.setAttribute('inert', ''); el.dataset.gaccInert = '1'; } }
      else if (el.dataset.gaccInert === '1') { el.removeAttribute('inert'); delete el.dataset.gaccInert; }
    }
    if (on) { try { document.activeElement?.blur?.(); } catch (_) {} setTimeout(() => $('gaccSignInBtn')?.focus?.({ preventScroll: true }), 50); }
  }
  function attachGate() { if (!gate.isConnected) document.body.appendChild(gate); }
  function friendlyError(err) {
    const code = String(err?.code || '');
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Se cerró la ventana de Google antes de terminar. Vuelve a intentarlo.';
    if (code === 'auth/unauthorized-domain') return 'Esta dirección no está autorizada en Firebase. Añádela en Authentication → Configuración → Dominios autorizados.';
    if (code === 'auth/network-request-failed') return 'No hay conexión a Internet. Conéctate para entrar la primera vez.';
    if (code === 'auth/operation-not-allowed') return 'El inicio con Google no está activado en Firebase (Authentication → Método de acceso).';
    if (code === 'auth/user-disabled') return 'Esta cuenta está desactivada.';
    return 'No se pudo entrar con Google' + (err?.message ? ': ' + err.message : '.');
  }
  function showGateError(err) { const box = $('gaccGateError'); if (box) box.textContent = err ? friendlyError(err) : ''; }
  function setGateNote(text) { const n = $('gaccGateNote'); if (n) n.textContent = text || ''; }

  /* ---------- Botón de cuenta ---------- */
  const STATE_TEXT = { checking: 'Cuenta', synced: 'Guardado en tu cuenta', saving: 'Guardando en tu cuenta…', offline: 'Sin conexión: se guarda aquí y se sube al volver', error: 'No se pudo guardar en tu cuenta' };
  let syncState = 'checking', lastError = '';
  /* Lo que se muestra va más tranquilo que lo que pasa: cada toque o letra sube algo un instante, y enseñarlo
     hacía parpadear el aviso. «Guardando…» solo sale si de verdad tarda, y entonces no se quita de golpe.
     Sin conexión y los errores se muestran enseguida. */
  const SAVING_SHOW_MS = 5000, SAVING_HOLD_MS = 1200;
  let shownState = 'checking', waitingState = '', showTimer = null;
  const accountBtn = document.createElement('button');
  accountBtn.type = 'button';
  accountBtn.id = 'guioneroAccountBtn';
  accountBtn.className = 'outline-button cloud-button gacc-btn';
  accountBtn.setAttribute('aria-haspopup', 'dialog');
  accountBtn.innerHTML = '<span class="gacc-dot" aria-hidden="true"></span><span class="long-label">Cuenta</span>';
  function placeButton() {
    const actions = document.querySelector('.top-actions');
    if (!actions || accountBtn.isConnected) return;
    const before = $('exportMenuHost');
    if (before && before.parentNode === actions) actions.insertBefore(accountBtn, before); else actions.appendChild(accountBtn);
  }
  function setSyncState(next, detail) {
    syncState = next;
    if (detail !== undefined) lastError = detail || '';
    const wait = next === shownState ? 0 : next === 'saving' ? SAVING_SHOW_MS : next === 'synced' && shownState === 'saving' ? SAVING_HOLD_MS : 0;
    if (wait && showTimer && waitingState === next) return; // Ya está contando: no se empieza de nuevo.
    clearTimeout(showTimer); showTimer = null;
    if (!wait) { showState(next); return; }
    waitingState = next;
    showTimer = setTimeout(() => { showTimer = null; showState(next); }, wait);
  }
  function showState(next = shownState) {
    shownState = next;
    if (accountBtn.dataset.state !== next) accountBtn.dataset.state = next;
    const label = (STATE_TEXT[next] || 'Cuenta') + (currentUser?.email ? ' · ' + currentUser.email : '');
    if (accountBtn.title !== label) { accountBtn.title = label; accountBtn.setAttribute('aria-label', label); }
    const status = $('gaccPanelStatus'); if (status) status.textContent = STATE_TEXT[next] + (next === 'error' && lastError ? ' (' + lastError + ')' : '');
  }

  /* ---------- Diálogos ---------- */
  function ask({ title, message, buttons, cancelValue = 'cancel' }) {
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'gacc-overlay';
      const box = document.createElement('section');
      box.className = 'gacc-dialog';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'gaccDialogTitle');
      const h = document.createElement('h2'); h.id = 'gaccDialogTitle'; h.textContent = title;
      box.appendChild(h);
      for (const part of [].concat(message)) { const p = document.createElement('p'); if (part instanceof Node) p.appendChild(part); else p.textContent = part; box.appendChild(p); }
      const actions = document.createElement('div'); actions.className = 'gacc-actions';
      let settled = false;
      const done = value => { if (settled) return; settled = true; document.removeEventListener('keydown', onKey, true); overlay.remove(); resolve(value); };
      function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); done(cancelValue); } }
      for (const b of buttons) {
        const btn = document.createElement('button'); btn.type = 'button'; btn.textContent = b.label; if (b.id) btn.id = b.id;
        if (b.primary) btn.classList.add('primary'); if (b.danger) btn.classList.add('danger');
        btn.addEventListener('click', () => done(b.value)); actions.appendChild(btn);
      }
      box.appendChild(actions); overlay.appendChild(box);
      overlay.addEventListener('click', e => { if (e.target === overlay) done(cancelValue); });
      document.addEventListener('keydown', onKey, true);
      document.body.appendChild(overlay);
      setTimeout(() => actions.querySelector('.primary, button')?.focus?.({ preventScroll: true }), 30);
    });
  }
  const toast = msg => { const el = $('toast'); if (el) { el.textContent = msg; el.classList.add('show'); clearTimeout(el._gaccTimer); el._gaccTimer = setTimeout(() => el.classList.remove('show'), 3800); } };

  async function openPanel() {
    if (!currentUser) return;
    const who = document.createElement('span'); who.className = 'gacc-who'; who.textContent = currentUser.email || currentUser.name || 'Tu cuenta de Google';
    const status = document.createElement('span'); status.id = 'gaccPanelStatus';
    const choice = await ask({
      title: 'Tu cuenta de Guionero',
      message: [who, status, 'Tus guiones se guardan en esta cuenta y se abren en cualquier teléfono, tablet o computadora donde entres con ella. Este dispositivo también guarda una copia.'],
      buttons: [{ label: 'Cerrar sesión', value: 'signout', danger: true, id: 'gaccSignOutBtn' }, { label: 'Listo', value: 'close', primary: true }],
      cancelValue: 'close'
    });
    if (choice === 'signout') await signOutFlow();
  }

  /* ---------- Configuración → Cuenta ---------- */
  // index.html deja el hueco (#guioneroSettingsAccount) y avisa al abrir la ventana o cambiar el idioma.
  const SETTINGS_TEXT = {
    es: { title: 'Cuenta', signedAs: 'Entraste con', hint: 'La sesión queda abierta en este dispositivo hasta que la cierres aquí.', signOut: 'Cerrar sesión', waiting: 'Sin conexión: podrás cerrar la sesión cuando vuelva Internet.' },
    en: { title: 'Account', signedAs: 'Signed in as', hint: 'You stay signed in on this device until you sign out here.', signOut: 'Sign out', waiting: 'Offline: you can sign out when the connection is back.' }
  };
  let settingsLanguage = 'es';
  function renderSettingsAccount() {
    const box = $('guioneroSettingsAccount');
    if (!box) return;
    const email = currentUser?.email || currentUser?.name || owner()?.email || '';
    if (locked || (!currentUser && !email)) { box.hidden = true; return; }
    const t = SETTINGS_TEXT[settingsLanguage] || SETTINGS_TEXT.es;
    const h = document.createElement('h3'); h.textContent = t.title;
    const row = document.createElement('div'); row.className = 'gacc-settings-row';
    const info = document.createElement('div'); info.className = 'gacc-settings-info';
    const label = document.createElement('span'); label.textContent = t.signedAs;
    const who = document.createElement('strong'); who.textContent = email;
    info.append(label, who);
    const btn = document.createElement('button'); btn.type = 'button'; btn.id = 'guioneroSettingsSignOutBtn'; btn.className = 'outline-button'; btn.textContent = t.signOut;
    btn.disabled = !currentUser;
    btn.addEventListener('click', confirmSignOut);
    row.append(info, btn);
    const hint = document.createElement('div'); hint.className = 'setting-hint'; hint.textContent = currentUser ? t.hint : t.waiting;
    box.replaceChildren(h, row, hint);
    box.hidden = false;
  }
  async function confirmSignOut() {
    const choice = await ask({
      title: '¿Cerrar sesión?',
      message: 'Para volver a usar Guionero en este dispositivo tendrás que entrar otra vez con Google. Tus guiones se quedan en tu cuenta.',
      buttons: [{ label: 'Cancelar', value: 'cancel', id: 'gaccSignOutCancelBtn' }, { label: 'Cerrar sesión', value: 'signout', danger: true, id: 'gaccSignOutConfirmBtn' }]
    });
    if (choice !== 'signout') return;
    await signOutFlow();
    if (locked) { const modal = $('guioneroSettingsModal'); if (modal) modal.hidden = true; }
  }
  window.addEventListener('guionero-settings-rendered', e => { settingsLanguage = e?.detail?.language === 'en' ? 'en' : 'es'; renderSettingsAccount(); });

  // Pide al navegador que no borre los datos de Guionero (sesión y guiones) cuando le falte espacio.
  // Solo en navegadores Chromium, donde se concede sin mostrar ninguna pregunta.
  function keepStorage() {
    if (!navigator.userAgentData || !navigator.storage?.persist) return;
    navigator.storage.persisted().then(on => on || navigator.storage.persist()).catch(() => {});
  }
  accountBtn.addEventListener('click', () => { openPanel(); setTimeout(showState, 0); });

  async function signOutFlow() {
    try { await flushActive(); } catch (_) {}
    const pending = await unsyncedCount().catch(() => 0);
    if (pending > 0) {
      const sure = await ask({
        title: 'Hay cambios sin subir',
        message: pending === 1 ? 'Un guion tiene cambios que todavía no llegaron a tu cuenta, porque no hay conexión. Se quedan guardados en este dispositivo y se suben cuando vuelvas a entrar.' : pending + ' guiones tienen cambios que todavía no llegaron a tu cuenta, porque no hay conexión. Se quedan guardados en este dispositivo y se suben cuando vuelvas a entrar.',
        buttons: [{ label: 'Cancelar', value: 'cancel' }, { label: 'Cerrar sesión igualmente', value: 'go', primary: true }]
      });
      if (sure !== 'go') return;
    }
    const backend = await loadBackend();
    stopSync();
    try { await backend.signOut(); } catch (err) { toast('No se pudo cerrar la sesión: ' + (err?.message || err)); }
  }

  /* ---------- Sincronización ---------- */
  let currentUser = null, backend = null, unsubIndex = null, unsubConnected = null, connected = true;
  let indexMap = {}, mergeDone = false, chain = Promise.resolve();
  let dirty = false, quietUntil = 0, pushIdleTimer = null, pushMaxTimer = null, appliedBaseline = null;
  const mediaKnown = new Map(); // pid -> Map(hash -> at)
  const lastGc = new Map();
  const base = () => 'users/' + currentUser.uid;
  const links = () => linksFor(currentUser.uid);

  function exclusive(fn) {
    const run = chain.then(() => (currentUser && backend && !window.__guioneroTabParked ? fn() : null)); // guionero-tabs.js
    chain = run.catch(err => { reportError(err); });
    return run;
  }
  function reportError(err) {
    console.warn('Guionero cuenta:', err);
    const msg = String(err?.code || '') === 'PERMISSION_DENIED' || /permission/i.test(String(err?.message || '')) ? 'Firebase rechazó el acceso; revisa las reglas de Realtime Database' : (err?.message || String(err));
    setSyncState(connected ? 'error' : 'offline', msg);
  }

  async function mediaSet(pid) {
    if (mediaKnown.has(pid)) return mediaKnown.get(pid);
    const val = await backend.get(base() + '/mediaIndex/' + pid) || {};
    const map = new Map(Object.entries(val).map(([h, v]) => [h, Number(v?.at) || 0]));
    mediaKnown.set(pid, map);
    return map;
  }

  const isPendingDelete = pid => !!pendingDeletes(currentUser.uid)[pid];

  async function pushRecord(pid, record, { force = false, skipHash = null } = {}) {
    if (isPendingDelete(pid)) return false;
    if (indexMap[pid]?.deleted) mediaKnown.delete(pid); // Sus imágenes también se borraron de la cuenta.
    const packed = await packProject(record);
    if (skipHash && packed.hash === skipHash) return false;
    const link = links()[pid];
    if (!force && link?.hash === packed.hash && indexMap[pid]?.hash === packed.hash) return false;
    setSyncState('saving');
    const known = await mediaSet(pid);
    for (const [h, data] of packed.media) {
      if (known.has(h)) continue;
      const at = Date.now();
      await backend.update(base(), { ['media/' + pid + '/' + h]: data, ['mediaIndex/' + pid + '/' + h]: { at, size: data.length } });
      known.set(h, at);
    }
    const now = Date.now();
    const meta = { title: String(packed.title || '').slice(0, 200), hash: packed.hash, updatedAt: now, writer: DEVICE, size: packed.json.length };
    await backend.update(base(), { ['docs/' + pid]: { json: packed.json, hash: packed.hash, updatedAt: now, writer: DEVICE }, ['index/' + pid]: meta });
    indexMap[pid] = meta;
    setLink(currentUser.uid, pid, { hash: packed.hash });
    collectMedia(pid, packed.media).catch(() => {});
    return true;
  }

  // Borra imágenes que ya no usa la última versión del guion y que se subieron hace más de 10 minutos.
  async function collectMedia(pid, current) {
    if (Date.now() - (lastGc.get(pid) || 0) < 5 * 60 * 1000) return;
    lastGc.set(pid, Date.now());
    const known = await mediaSet(pid), patch = {};
    for (const [h, at] of known) if (!current.has(h) && Date.now() - at > MEDIA_GC_AGE_MS) { patch['media/' + pid + '/' + h] = null; patch['mediaIndex/' + pid + '/' + h] = null; known.delete(h); }
    if (Object.keys(patch).length) await backend.update(base(), patch);
  }

  /* Borrar guiones. En la cuenta se borra todo lo del guion y en su índice queda una marca con la fecha:
     sin ella, otro dispositivo que aún tenga su copia la volvería a subir. */
  async function flushDeletes() {
    const uid = currentUser.uid, pids = Object.keys(pendingDeletes(uid));
    if (!pids.length) return;
    const patch = {}, api = libraryApi();
    for (const pid of pids) {
      if (!indexMap[pid] || indexMap[pid].deleted) continue; // Nunca se subió, o ya se borró.
      const mark = { deleted: true, updatedAt: Number(pendingDeletes(uid)[pid]) || Date.now(), writer: DEVICE };
      patch['docs/' + pid] = patch['media/' + pid] = patch['mediaIndex/' + pid] = null;
      patch['index/' + pid] = mark;
    }
    if (Object.keys(patch).length) { setSyncState('saving'); await backend.update(base(), patch); }
    for (const pid of pids) {
      if (patch['index/' + pid]) indexMap[pid] = patch['index/' + pid];
      mediaKnown.delete(pid); lastGc.delete(pid);
      if (api.projectIds().includes(pid)) await api.removeProject(pid); // Por si llegó una copia mientras se borraba.
    }
    dropLinks(uid, pids);
    const left = pendingDeletes(uid); for (const pid of pids) delete left[pid];
    setPendingDeletes(uid, left);
  }
  // Quita de este dispositivo los guiones que se borraron en otro. Si aquí se siguió escribiendo después
  // de borrarlo, gana lo último, como en todo lo demás: el guion se queda y vuelve a la cuenta.
  async function applyRemoteDeletes() {
    const api = libraryApi(), activeId = api.activeId(), known = links(), gone = [];
    for (const pid of api.projectIds()) {
      const entry = indexMap[pid];
      if (!entry?.deleted || isPendingDelete(pid)) continue;
      const record = api.storedProject(pid);
      let keep = Number(record?.updatedAt) > Number(entry.updatedAt), current = record;
      if (pid === activeId && dirty) {
        current = api.snapshot();
        const hash = (await packProject(current)).hash;
        if (hash !== known[pid]?.hash && !(appliedBaseline?.pid === pid && appliedBaseline.hash === hash)) keep = true;
      }
      if (keep) await pushRecord(pid, pid === activeId ? api.snapshot() : current, { force: true });
      else gone.push(pid);
    }
    if (!gone.length) return;
    const title = gone.includes(activeId) ? (api.snapshot().title || 'Guion') : '';
    if (title) { dirty = false; quietUntil = Date.now() + APPLY_QUIET_MS + 2000; }
    await api.deleteProjects(gone, { remote: true });
    for (const pid of gone) { mediaKnown.delete(pid); lastGc.delete(pid); }
    dropLinks(currentUser.uid, gone);
    if (title) toast('«' + title + '» se eliminó desde otro dispositivo.');
  }

  async function pullRecord(pid) {
    const doc = await backend.get(base() + '/docs/' + pid);
    if (!doc || typeof doc.json !== 'string') return null;
    const obj = JSON.parse(doc.json);
    for (const h of unpackRefs(obj)) {
      if (mediaCache.has(h)) continue;
      const data = await backend.get(base() + '/media/' + pid + '/' + h);
      if (typeof data === 'string') mediaCache.set(h, data);
    }
    restoreRefs(obj);
    return { record: { format: 'guionero-project', schemaVersion: 1, id: pid, title: obj.title, theme: obj.theme, localState: obj.localState || {}, studio: obj.studio || null, updatedAt: Number(doc.updatedAt) || Date.now() }, hash: doc.hash };
  }

  function captureCaret() {
    const script = $('script'), sel = window.getSelection?.();
    // Primera línea a la vista y su altura en la pantalla: si el cambio fue más arriba, lo que se está leyendo no se mueve.
    const box = $('workspace'), top = box?.getBoundingClientRect().top || 0;
    const seen = script && box?.getClientRects().length ? [...script.children].find(el => el.getBoundingClientRect().bottom > top + 1) : null;
    const state = { scrollTop: box?.scrollTop || 0, pageY: window.scrollY, seen, seenTop: seen?.getBoundingClientRect().top || 0 };
    if (!script || !sel || !sel.rangeCount || !script.contains(sel.anchorNode)) return state;
    const lines = [...script.querySelectorAll('.script-line')];
    const line = lines.find(l => l.contains(sel.anchorNode));
    if (!line) return state;
    const r = document.createRange(); r.selectNodeContents(line); r.setEnd(sel.anchorNode, sel.anchorOffset);
    return { ...state, index: lines.indexOf(line), offset: r.toString().length };
  }
  function restoreCaret(state) {
    const box = $('workspace');
    if (box) {
      const move = state.seen?.isConnected ? state.seen.getBoundingClientRect().top - state.seenTop : state.scrollTop - box.scrollTop;
      if (Math.abs(move) > 1) box.scrollBy({ top: move, behavior: 'instant' });
    }
    if (state.index == null) return;
    const lines = [...($('script')?.querySelectorAll('.script-line') || [])];
    const line = lines[Math.min(state.index, lines.length - 1)];
    if (!line) return;
    // El cursor sigue donde estaba: no se toca, para no cerrar el teclado ni mover la pantalla.
    const sel = window.getSelection?.(), here = sel?.rangeCount && line.contains(sel.anchorNode) ? document.createRange() : null;
    if (here) { here.selectNodeContents(line); here.setEnd(sel.anchorNode, sel.anchorOffset); if (here.toString().length === state.offset) return; }
    try {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let left = state.offset, node = walker.nextNode(), target = null, at = 0;
      while (node) { if (left <= node.length) { target = node; at = left; break; } left -= node.length; node = walker.nextNode(); }
      const range = document.createRange();
      if (target) range.setStart(target, at); else { range.selectNodeContents(line); range.collapse(false); }
      range.collapse(true);
      line.focus({ preventScroll: true });
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    } catch (_) {}
  }

  async function applyRemoteToActive(pid) {
    const api = libraryApi();
    const pulled = await pullRecord(pid);
    if (!pulled || api.activeId() !== pid) return;
    if (dirty) { schedulePush(150); return; } // Lo de este dispositivo es más nuevo: se sube y gana.
    const caret = captureCaret();
    quietUntil = Date.now() + APPLY_QUIET_MS + 2000;
    try { await api.applyLive(pulled.record); }
    catch (err) { if (err?.busy) { setTimeout(() => exclusive(() => handleIndex()), 1500); return; } throw err; }
    finally { quietUntil = Date.now() + APPLY_QUIET_MS; }
    restoreCaret(caret);
    dirty = false;
    setLink(currentUser.uid, pid, { hash: pulled.hash });
    // Al aplicar, la app puede reescribir detalles (fechas, HTML). Se toma esa versión como punto de partida
    // para no devolver a la nube el mismo contenido y que los dispositivos no se reboten cambios.
    appliedBaseline = { pid, hash: null };
    setTimeout(() => exclusive(async () => {
      if (appliedBaseline?.pid !== pid || dirty || api.activeId() !== pid || api.isBusy()) return;
      appliedBaseline = { pid, hash: (await packProject(api.snapshot())).hash };
    }), APPLY_QUIET_MS + 100);
    setSyncState(restState());
  }

  async function handleIndex() {
    const api = libraryApi();
    if (!api || !mergeDone) return;
    if (api.isBusy()) { setTimeout(() => exclusive(() => handleIndex()), 1200); return; }
    await flushDeletes();
    await applyRemoteDeletes();
    const activeId = api.activeId(), known = links();
    for (const [pid, entry] of Object.entries(indexMap)) {
      if (!entry || !entry.hash || isPendingDelete(pid)) continue;
      // Haberlo sincronizado antes no basta: si la copia ya no está en este dispositivo, se baja otra vez.
      const here = pid === activeId || !!api.storedProject(pid) || !!(await api.findProject(pid).catch(() => null));
      if (here && (known[pid]?.hash === entry.hash || (entry.writer === DEVICE && known[pid]))) continue;
      if (pid === activeId) { await applyRemoteToActive(pid); continue; }
      const local = api.storedProject(pid);
      const pulled = await pullRecord(pid);
      if (!pulled || isPendingDelete(pid)) continue;
      if (local && known[pid]) {
        const localHash = (await packProject(local)).hash;
        if (localHash !== known[pid].hash && localHash !== pulled.hash) {
          // Cambió aquí y en otro dispositivo: se conservan las dos versiones.
          const copy = { ...local, id: 'project-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), title: (local.title || 'Guion') + ' (versión de este dispositivo)' };
          await api.saveCloudRecord(copy);
          await pushRecord(copy.id, copy);
        }
      }
      await api.saveCloudRecord(pulled.record);
      setLink(currentUser.uid, pid, { hash: pulled.hash });
    }
    setSyncState(restState());
  }

  async function initialMerge() {
    const api = libraryApi();
    if (!api) return;
    await api.ready();
    indexMap = (await backend.get(base() + '/index')) || {};
    await flushDeletes();
    const known = links(), activeId = api.activeId();
    for (const pid of api.projectIds()) {
      const record = pid === activeId ? api.snapshot() : api.storedProject(pid);
      if (!record || isEmptyDefault(record)) continue;
      const entry = indexMap[pid];
      if (!entry) { await pushRecord(pid, record); continue; }
      if (entry.deleted) continue; // Borrado en otro dispositivo: lo resuelve handleIndex.
      const packed = await packProject(record);
      if (packed.hash === entry.hash) { setLink(currentUser.uid, pid, { hash: packed.hash }); continue; }
      if (known[pid]?.hash === entry.hash) { await pushRecord(pid, record); continue; } // solo cambió aquí
      if (pid === activeId && packed.hash !== known[pid]?.hash) {
        // Cambió aquí (por ejemplo, sin conexión) y también en otro dispositivo: esta versión se guarda aparte.
        const copy = { ...record, id: 'project-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8), title: (record.title || 'Guion') + ' (versión de este dispositivo)', createdAt: Date.now(), updatedAt: Date.now() };
        await api.saveCloudRecord(copy);
        await pushRecord(copy.id, copy);
        toast('«' + (record.title || 'Este guion') + '» cambió aquí y en otro dispositivo. Tu versión de aquí se guardó aparte, como «' + copy.title + '».');
      }
      // Lo que cambió en la nube lo trae handleIndex.
    }
    mergeDone = true;
    await handleIndex();
    // Si este dispositivo solo tenía un guion vacío, se abre el más reciente de la cuenta.
    const active = api.snapshot();
    const entries = Object.entries(indexMap).filter(([pid, entry]) => pid !== activeId && entry?.hash).sort((a, b) => (Number(b[1]?.updatedAt) || 0) - (Number(a[1]?.updatedAt) || 0));
    if (isEmptyDefault(active) && !indexMap[activeId] && entries.length && api.projectIds().includes(entries[0][0])) {
      await api.openProject(entries[0][0]);
      if (api.activeId() === entries[0][0]) await api.removeProject(activeId);
    }
  }

  async function pushActive() {
    const api = libraryApi();
    if (!api || !mergeDone) return;
    if (api.isBusy()) { schedulePush(1200); return; }
    const snap = api.snapshot();
    const pid = snap.id;
    if (isEmptyDefault(snap) && !indexMap[pid]) { dirty = false; setSyncState(restState()); return; }
    const known = links()[pid], entry = indexMap[pid];
    if (entry?.deleted) { await handleIndex(); return; }
    if (entry && known && entry.hash !== known.hash && entry.writer !== DEVICE && !dirty) { await applyRemoteToActive(pid); return; }
    dirty = false;
    await pushRecord(pid, snap, { skipHash: appliedBaseline?.pid === pid ? appliedBaseline.hash : null });
    setSyncState(restState());
  }
  let flushQueued = null;
  function flushActive() {
    clearTimeout(pushIdleTimer); clearTimeout(pushMaxTimer); pushIdleTimer = pushMaxTimer = null;
    if (flushQueued) return flushQueued; // Sin conexión, las subidas esperan: no se apilan.
    flushQueued = exclusive(async () => { flushQueued = null; await pushActive(); });
    return flushQueued;
  }
  function schedulePush(delay = PUSH_IDLE_MS) {
    if (!currentUser) return;
    clearTimeout(pushIdleTimer);
    pushIdleTimer = setTimeout(flushActive, delay);
    if (!pushMaxTimer) pushMaxTimer = setTimeout(flushActive, Math.max(delay, PUSH_MAX_WAIT_MS));
    if (syncState !== 'offline') setSyncState('saving');
  }
  function noteChange(event) {
    if (!currentUser || !mergeDone || locked) return;
    const trusted = event && event.isTrusted && !(event instanceof CustomEvent);
    if (!trusted && Date.now() < quietUntil) return;
    if (trusted && event.target?.closest?.('.gacc-overlay, .gacc-gate, .gdrive-overlay')) return;
    dirty = true;
    schedulePush();
  }
  async function unsyncedCount() {
    const api = libraryApi(); if (!api || !currentUser) return 0;
    const known = links(); let n = 0;
    for (const pid of api.projectIds()) {
      const rec = pid === api.activeId() ? api.snapshot() : api.storedProject(pid);
      if (!rec || isEmptyDefault(rec)) continue;
      if ((await packProject(rec)).hash !== known[pid]?.hash) n++;
    }
    return n;
  }

  // Al abrir, Firebase dice «sin conexión» un instante mientras conecta: solo se muestra si de verdad tarda.
  let offlineTimer = null, graceUntil = 0;
  const restState = () => connected ? 'synced' : Date.now() < graceUntil ? 'checking' : 'offline';
  function startSync() {
    stopSync();
    setSyncState('checking');
    graceUntil = navigator.onLine === false ? 0 : Date.now() + 5000;
    const merge = () => exclusive(async () => {
      if (mergeDone) return;
      await initialMerge();
      setSyncState(restState());
    });
    unsubConnected = backend.onConnected(on => {
      connected = on;
      clearTimeout(offlineTimer);
      if (!on) { setSyncState(restState()); offlineTimer = setTimeout(() => { if (!connected) setSyncState('offline'); }, Math.max(0, graceUntil - Date.now())); return; }
      graceUntil = 0; // Ya conectó una vez: si se vuelve a caer, se dice enseguida.
      if (!mergeDone) { if (syncState !== 'checking') setSyncState('saving'); merge(); } // Se abrió sin internet: ahora se une con la cuenta.
      else if (syncState === 'offline' || syncState === 'checking') { setSyncState('saving'); exclusive(pushActive); }
    });
    merge();
    unsubWords = backend.onValue(base() + '/words', val => { cloudWords = val || {}; pushWords(); }, () => {});
    unsubIndex = backend.onValue(base() + '/index', val => {
      indexMap = val || {};
      exclusive(() => handleIndex());
    }, err => reportError(err));
  }
  /* Palabras omitidas del corrector (guionero-ortografia.js): users/{uid}/words/{palabra} = fecha, negativa si se volvió a marcar. */
  let unsubWords = null, cloudWords = {};
  function pushWords() {
    const missing = window.GuioneroOrtografia?.mergeWords?.(cloudWords) || {}, patch = {};
    for (const [w, at] of Object.entries(missing)) if (!/[.#$/[\]]/.test(w)) patch['words/' + w] = at;
    if (!Object.keys(patch).length || !currentUser || !backend) return;
    cloudWords = { ...cloudWords, ...missing };
    Promise.resolve(backend.update(base(), patch)).catch(() => {}); // Siguen guardadas aquí: se reintenta al volver a entrar.
  }
  window.addEventListener('guionero-words-changed', () => { if (currentUser) pushWords(); });
  function stopSync() {
    try { unsubWords?.(); } catch (_) {}
    unsubWords = null; cloudWords = {};
    try { unsubIndex?.(); } catch (_) {}
    try { unsubConnected?.(); } catch (_) {}
    unsubIndex = unsubConnected = null;
    mergeDone = false; indexMap = {}; dirty = false; appliedBaseline = null; mediaKnown.clear();
    clearTimeout(pushIdleTimer); clearTimeout(pushMaxTimer); clearTimeout(offlineTimer); pushIdleTimer = pushMaxTimer = null;
  }

  /* Google Drive y las palabras omitidas son de cada cuenta: al cambiar, lo de una no pasa a la otra. */
  const DRIVE_KEYS = ['guionero_gdrive_settings_v1', 'guionero_gdrive_links_v1', 'guionero_palabras_omitidas_v1'], DRIVE_TOKEN_KEY = 'guionero_gdrive_token_v1';
  const DRIVE_SHELF_KEY = 'guionero_account_drive_v1';
  function parkDrive(uid) {
    const kept = {};
    for (const key of DRIVE_KEYS) { const value = storage().getItem(key); if (value != null) kept[key] = value; }
    writeJson(DRIVE_SHELF_KEY, { ...readJson(DRIVE_SHELF_KEY, {}), [uid]: kept });
    for (const key of [...DRIVE_KEYS, DRIVE_TOKEN_KEY]) storage().removeItem(key);
  }
  function unparkDrive(uid) {
    const all = readJson(DRIVE_SHELF_KEY, {});
    if (!all[uid]) return;
    for (const [key, value] of Object.entries(all[uid])) if (storage().getItem(key) == null) storage().setItem(key, value);
    delete all[uid]; writeJson(DRIVE_SHELF_KEY, all);
  }

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SWITCHED_KEY = 'guionero_account_switched_v1';
  async function adoptAccount(user) {
    const api = libraryApi(), saved = owner();
    // Lo anotado junto a los guiones manda: dice de quién son aunque se cerrara Guionero a mitad del cambio.
    let from = null;
    try { from = await api.libraryAccount(); } catch (_) {}
    from = from || saved?.uid || null;
    const email = saved?.uid === from ? saved?.email || '' : '';
    const switched = !!from && from !== user.uid;
    if (switched) {
      setGateNote('Abriendo los guiones de ' + (user.email || 'tu cuenta') + '…');
      await Promise.race([chain, wait(8000)]); // Que termine lo que estuviera a medias con la cuenta anterior.
      try {
        parkDrive(from);
        for (let tries = 0; ; tries++) {
          try { await api.switchAccount(from, user.uid, isEmptyDefault); break; }
          catch (err) { if (!err?.busy || tries >= 40) throw err; await wait(250); }
        }
      } catch (err) {
        console.warn('Guionero cuenta: no se cambió de cuenta', err);
        unparkDrive(from);
        setGateNote('');
        await ask({
          title: 'No se cambió de cuenta',
          message: ['Este navegador no pudo guardar aparte los guiones de ' + (email || 'la otra cuenta') + ', y Guionero no los borra. Siguen aquí, sin cambios.', 'Libera espacio en el dispositivo e inténtalo otra vez, o entra con la otra cuenta en una ventana privada.'],
          buttons: [{ label: 'Entendido', value: 'ok', primary: true }]
        });
        await backend.signOut();
        return false;
      }
    }
    unparkDrive(user.uid);
    writeJson(OWNER_KEY, { uid: user.uid, email: user.email || '' });
    if (!switched) { try { await api.setLibraryAccount(user.uid); } catch (_) {} return true; }
    if (owner()?.uid !== user.uid) return true;
    // Se empieza de cero con la cuenta nueva: nada de la anterior queda en memoria (deshacer, Drive, comentarios).
    try { sessionStorage.setItem(SWITCHED_KEY, email || 'la otra cuenta'); } catch (_) {}
    location.reload();
    return false;
  }
  function tellSwitched() {
    let other = '';
    try { other = sessionStorage.getItem(SWITCHED_KEY) || ''; sessionStorage.removeItem(SWITCHED_KEY); } catch (_) {}
    if (other) toast('Los guiones de ' + other + ' siguen guardados. Vuelven cuando entres con esa cuenta.');
  }

  // Los avisos de Google se atienden de uno en uno: un cambio de cuenta no se cruza con otro.
  let authChain = Promise.resolve();
  const onAuthChange = user => (authChain = authChain.catch(() => {}).then(() => handleAuthChange(user)));
  async function handleAuthChange(user) {
    if (user && currentUser?.uid === user.uid) return;
    if (user && currentUser) { stopSync(); currentUser = null; lockApp(true); }
    if (!user) {
      stopSync();
      currentUser = null;
      if (hasSession()) writeJson(OWNER_KEY, { ...owner(), signedOut: true });
      setGateNote('');
      { const box = $('guioneroSettingsAccount'); if (box) box.hidden = true; }
      $('gaccSignInBtn').disabled = false;
      lockApp(true);
      const footer = $('sidebarSaveFooter'); if (footer) footer.textContent = 'Se guarda automáticamente en este navegador.';
      return;
    }
    if (!(await adoptAccount(user))) return;
    currentUser = user;
    showGateError(null);
    lockApp(false);
    placeButton();
    const footer = $('sidebarSaveFooter'); if (footer) footer.textContent = 'Se guarda en tu cuenta de Google y en este navegador.';
    renderSettingsAccount();
    keepStorage();
    tellSwitched();
    startSync();
  }

  async function signIn() {
    const btn = $('gaccSignInBtn');
    showGateError(null);
    if (!backend) { setGateNote('Conectando con Google…'); return; }
    btn.disabled = true;
    try { await backend.signIn(); }
    catch (err) { showGateError(err); }
    finally { btn.disabled = false; }
  }

  // Vuelve internet y Google no se había podido cargar: se intenta otra vez sin recargar; si no se puede, se guarda y se recarga.
  async function reconnect() {
    try { backend = await loadBackend(); listen(); }
    catch (_) { try { await libraryApi()?.saveNow?.(); location.reload(); } catch (_) { window.addEventListener('online', reconnect, { once: true }); } }
  }
  const listen = () => backend.onAuth(user => { onAuthChange(user).catch(err => { showGateError(err); lockApp(true); }); });
  async function boot() {
    attachGate();
    placeButton();
    setSyncState('checking');
    $('gaccSignInBtn').addEventListener('click', signIn);
    // Quien ya entró en este dispositivo puede escribir mientras se confirma la sesión (también sin Internet).
    const known = hasSession();
    if (!known) { lockApp(true); setGateNote('Conectando con Google…'); $('gaccSignInBtn').disabled = true; }
    try {
      backend = await loadBackend();
    } catch (err) {
      console.warn('Guionero cuenta: no se pudo cargar Firebase', err);
      if (known) { setSyncState('offline', 'sin conexión'); window.addEventListener('online', reconnect, { once: true }); return; }
      $('gaccSignInBtn').disabled = false;
      setGateNote('');
      showGateError({ code: 'auth/network-request-failed' });
      window.addEventListener('online', () => location.reload(), { once: true });
      return;
    }
    setGateNote('');
    $('gaccSignInBtn').disabled = false;
    listen();
  }

  for (const id of ['script', 'mainTitle', 'sidebarTitle']) $(id)?.addEventListener('input', noteChange);
  for (const name of ['guionero-script-dirty', 'guionero-studio-change', 'guionero-studio-mutated']) window.addEventListener(name, noteChange);
  // Agregar, resolver, quitar o responder un comentario siempre es algo que hizo la persona: se sube aunque
  // acabe de llegar un cambio de otro dispositivo (guionero-comments.js no lo envía al aplicar cambios remotos).
  window.addEventListener('guionero-comments-changed', () => { if (!currentUser || !mergeDone || locked) return; dirty = true; schedulePush(); });
  for (const name of ['pointerup', 'keyup', 'paste', 'drop', 'change']) document.addEventListener(name, e => { if (e.isTrusted && !e.target?.closest?.('.gacc-gate, .gacc-overlay')) { if (name === 'keyup' && !/^(Backspace|Delete|Enter|Tab)$/.test(e.key) && e.key.length > 1) return; noteChange(e); } }, true);
  window.addEventListener('guionero-project-activated', e => {
    if (e?.detail?.live || !currentUser || !mergeDone) return;
    dirty = false;
    exclusive(async () => { await handleIndex(); const api = libraryApi(); const snap = api.snapshot(); if (!isEmptyDefault(snap) && links()[snap.id]?.hash !== (await packProject(snap)).hash && !(indexMap[snap.id] && indexMap[snap.id].hash !== links()[snap.id]?.hash)) await pushRecord(snap.id, snap); });
  });
  // Borrados en la lista de proyectos: se anota aquí antes de nada, para que valga también sin conexión.
  window.addEventListener('guionero-projects-deleted', e => {
    const uid = currentUser?.uid || (hasSession() && owner()?.uid), ids = e?.detail?.ids || [];
    if (!uid || !ids.length) return;
    const map = pendingDeletes(uid); for (const pid of ids) map[pid] = Date.now();
    setPendingDeletes(uid, map);
    if (!currentUser || !mergeDone) return; // Al terminar de entrar se borran de la cuenta.
    exclusive(async () => { await flushDeletes(); setSyncState(restState()); });
  });
  // «Descartar cambios» al cambiar de guion: lo descartado ya se había subido, así que se sube la versión guardada.
  window.addEventListener('guionero-project-discarded', e => {
    const pid = e?.detail?.id;
    if (!pid || !currentUser || !mergeDone) return;
    exclusive(async () => { const api = libraryApi(); if (api.activeId() === pid) return; const rec = api.storedProject(pid); if (rec && indexMap[pid]) await pushRecord(pid, rec); });
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && currentUser && (dirty || pushIdleTimer)) flushActive(); });
  window.addEventListener('pagehide', () => { if (currentUser && (dirty || pushIdleTimer)) flushActive(); });

  window.GuioneroAccount = Object.freeze({
    enabled: true,
    state: () => syncState,
    user: () => currentUser ? { ...currentUser } : null,
    lastError: () => lastError,
    flush: () => flushActive(),
    isLocked: () => locked
  });

  const start = () => (libraryApi()?.ready?.() || Promise.resolve()).then(boot, boot);
  const early = () => { attachGate(); if (!hasSession()) lockApp(true); start(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', early, { once: true });
  else early();
})();
