/* Guionero · guardado automático opcional en Google Drive.
 *
 * Funciona solo en el navegador, sin servidor propio:
 * - Google Identity Services (GIS) entrega un permiso temporal (1 hora) con el alcance drive.file,
 *   que solo deja ver y cambiar los archivos que crea Guionero.
 * - Cada proyecto se guarda como un archivo .guionero dentro de una carpeta de Drive (por defecto «Guionero»).
 *   Se suben todos los guiones de la biblioteca, no solo el que está abierto.
 * - Cuando el permiso caduca, el siguiente toque en la página lo renueva solo (la ventana de Google se abre y se cierra).
 *   Con la cuenta de Guionero (guionero-account.js) no se abre ninguna ventana: los guiones ya están en la cuenta y
 *   Drive espera a que se toque su botón.
 * - El almacenamiento local del navegador sigue siendo el guardado principal; Drive es una copia que se
 *   actualiza sola unos segundos después de cada cambio.
 * - Antes de subir, se compara la versión de Drive con la última que subió este navegador. Si otro
 *   dispositivo cambió el archivo, no se sobrescribe nada sin preguntar.
 */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const storage = () => window.__guioneroSafeStorage || window.localStorage;
  const SETTINGS_KEY = 'guionero_gdrive_settings_v1';
  const TOKEN_KEY = 'guionero_gdrive_token_v1';
  const LINKS_KEY = 'guionero_gdrive_links_v1';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const API = 'https://www.googleapis.com/drive/v3';
  const UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
  const GIS_SRC = 'https://accounts.google.com/gsi/client';
  const HELP_URL = 'https://github.com/Emmanuel12334/Guionero-App/blob/main/docs/GOOGLE_DRIVE.md';
  const FILE_FIELDS = 'id,name,version,modifiedTime,trashed,appProperties';
  const config = () => window.GUIONERO_CONFIG || {};
  const numberSetting = (name, fallback) => Number(config()[name]) > 0 ? Number(config()[name]) : fallback;
  const IDLE_MS = numberSetting('googleDriveIdleMs', 6000);
  const MAX_WAIT_MS = numberSetting('googleDriveMaxWaitMs', 45000);
  const CHECK_EVERY_MS = numberSetting('googleDriveCheckMs', 120000);
  const OTHERS_EVERY_MS = numberSetting('googleDriveOthersMs', 10 * 60 * 1000);
  const RENEW_PAUSE_MS = numberSetting('googleDriveRenewPauseMs', 15 * 60 * 1000);
  const CLIENT_ID_PATTERN = /^[\w.-]+\.apps\.googleusercontent\.com$/i;

  const button = $('googleDriveBtn');
  const label = $('googleDriveStatus');
  if (!button || !label) return;

  /* ---------- Datos guardados en este navegador ---------- */
  function readJson(key, fallback) {
    try { const value = JSON.parse(storage().getItem(key) || 'null'); return value && typeof value === 'object' ? value : fallback; }
    catch (_) { return fallback; }
  }
  function writeJson(key, value) {
    try { storage().setItem(key, JSON.stringify(value)); } catch (err) { console.warn('Guionero Drive: no se pudo guardar ' + key, err); }
  }
  const settings = () => readJson(SETTINGS_KEY, {});
  const saveSettings = patch => writeJson(SETTINGS_KEY, { ...settings(), ...patch });
  const readLinks = () => readJson(LINKS_KEY, {});
  function setLink(projectId, link) { const links = readLinks(); links[projectId] = { ...link, syncedAt: Date.now() }; writeJson(LINKS_KEY, links); }
  function removeLink(projectId) { const links = readLinks(); delete links[projectId]; writeJson(LINKS_KEY, links); }

  const clientId = () => String(config().googleClientId || settings().clientId || '').trim();
  const clientIdFromFile = () => !!String(config().googleClientId || '').trim();
  const folderName = () => String(settings().folderName || config().googleDriveFolderName || 'Guionero').trim().slice(0, 100) || 'Guionero';
  const isEnabled = () => settings().enabled === true && !!clientId();

  function validToken() {
    const token = readJson(TOKEN_KEY, null);
    if (!token?.access_token || !(Number(token.expires_at) > Date.now() + 60000)) return null;
    return token;
  }
  function clearToken() { try { storage().removeItem(TOKEN_KEY); } catch (_) {} }

  /* ---------- Indicador ---------- */
  const STATE_TEXT = {
    off: 'Google Drive',
    connecting: 'Conectando…',
    checking: 'Revisando Drive…',
    pending: 'Drive: pendiente',
    saving: 'Guardando en Drive…',
    saved: 'En Drive ✓',
    reconnect: 'Reconectar Drive',
    conflict: 'Revisar Drive',
    offline: 'Drive: sin conexión',
    error: 'Drive: error'
  };
  let state = 'off', lastSavedAt = 0, lastError = '';
  function setState(next, detail = '') {
    state = next;
    button.dataset.driveState = next;
    label.textContent = STATE_TEXT[next] || STATE_TEXT.off;
    let title = 'Guardar automáticamente en Google Drive';
    if (next === 'saved' && lastSavedAt) title = 'Guardado en Google Drive a las ' + new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    else if (next === 'pending') title = 'Hay cambios que se subirán a Google Drive en unos segundos';
    else if (next === 'reconnect') title = accountSyncActive() ? 'La copia en Drive está en pausa. Toca aquí para actualizarla. Tus guiones siguen guardándose en tu cuenta.' : 'Google pide renovar el permiso. Toca la página o este botón. Tus cambios siguen guardados en este navegador.';
    else if (next === 'conflict') title = 'Google Drive tiene una versión distinta de este guion. Toca para decidir qué hacer.';
    else if (next === 'offline') title = 'Sin conexión. Se subirá a Drive cuando vuelva Internet.';
    if (detail) title += '. ' + detail;
    button.title = title;
  }
  const toast = message => {
    const el = $('toast');
    if (!el) { console.log(message); return; }
    el.textContent = message; el.classList.add('show');
    clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 4200);
  };
  const formatDate = value => { const d = new Date(value); return isNaN(d) ? 'hace poco' : d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

  /* ---------- Estilos ---------- */
  (function injectStyles() {
    if ($('guioneroDriveStyles')) return;
    const style = document.createElement('style');
    style.id = 'guioneroDriveStyles';
    style.textContent = `
#googleDriveBtn{display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
#googleDriveBtn .drive-dot{width:8px;height:8px;border-radius:50%;background:var(--muted,#8a8f98);flex:0 0 8px}
#googleDriveBtn[data-drive-state="saved"] .drive-dot{background:#1e9e5a}
#googleDriveBtn[data-drive-state="pending"] .drive-dot,#googleDriveBtn[data-drive-state="saving"] .drive-dot,#googleDriveBtn[data-drive-state="checking"] .drive-dot,#googleDriveBtn[data-drive-state="connecting"] .drive-dot{background:#3b82f6}
#googleDriveBtn[data-drive-state="reconnect"] .drive-dot,#googleDriveBtn[data-drive-state="conflict"] .drive-dot,#googleDriveBtn[data-drive-state="offline"] .drive-dot{background:#e0a100}
#googleDriveBtn[data-drive-state="error"] .drive-dot{background:#d93025}
.project-management-dock #googleDriveBtn{width:100%;min-width:0;max-width:100%;justify-content:flex-start;box-sizing:border-box}
body.guionero-mobile-device #googleDriveBtn{min-height:44px}
.gdrive-overlay{position:fixed;inset:0;z-index:1000001;background:rgba(4,8,18,.58);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.gdrive-dialog{width:min(460px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:var(--panel,#fff);color:var(--ink,#202124);border:1px solid var(--line,#d8dce4);border-radius:16px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,.3);box-sizing:border-box;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.gdrive-dialog h2{font-size:18px;margin:0 0 10px}
.gdrive-dialog p{margin:0 0 12px;white-space:pre-wrap}
.gdrive-dialog .gdrive-note{font-size:12px;color:var(--muted,#5f6368)}
.gdrive-dialog .gdrive-error{color:#d93025}
.gdrive-dialog label{display:block;font-size:12px;font-weight:700;margin:4px 0}
.gdrive-dialog input{width:100%;box-sizing:border-box;padding:10px;border:1px solid var(--line,#d8dce4);border-radius:8px;background:var(--app,#fff);color:inherit;font:inherit;margin-bottom:12px}
.gdrive-dialog a{color:var(--accent,#315efb)}
.gdrive-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-top:8px}
.gdrive-dialog button{font:inherit;cursor:pointer;border:1px solid var(--line,#d8dce4);border-radius:9px;padding:10px 13px;min-height:44px;background:var(--panel,#fff);color:inherit}
.gdrive-dialog button.primary{background:var(--accent,#315efb);color:#fff;border-color:transparent}
.gdrive-dialog button:disabled{opacity:.6;cursor:default}
.gdrive-dialog button:focus-visible{outline:3px solid var(--accent,#315efb);outline-offset:2px}
.gdrive-file-list{display:flex;flex-direction:column;gap:6px;margin:6px 0 10px}
.gdrive-file-list button{text-align:left;display:flex;flex-direction:column;align-items:flex-start;gap:2px}
.gdrive-file-list small{color:var(--muted,#5f6368)}
@media(max-width:520px){.gdrive-actions{flex-direction:column-reverse}.gdrive-actions button{width:100%}}`;
    document.head.appendChild(style);
  })();

  /* ---------- Ventanas ---------- */
  let openOverlay = null;
  function closeDialog() { if (openOverlay) { openOverlay.remove(); openOverlay = null; } }
  // Shows a dialog. build(box, close) fills it. Resolves with the value given to close().
  function showDialog(build, { labelledBy = 'gdriveDialogTitle', cancelValue = 'cancel' } = {}) {
    closeDialog();
    return new Promise(resolve => {
      const overlay = document.createElement('div');
      overlay.className = 'gdrive-overlay';
      const box = document.createElement('section');
      box.className = 'gdrive-dialog';
      box.setAttribute('role', 'dialog');
      box.setAttribute('aria-modal', 'true');
      box.setAttribute('aria-labelledby', labelledBy);
      let settled = false;
      const close = value => {
        if (settled) return;
        settled = true;
        document.removeEventListener('keydown', onKey, true);
        if (openOverlay === overlay) openOverlay = null;
        overlay.remove();
        resolve(value);
      };
      function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); close(cancelValue); } }
      document.addEventListener('keydown', onKey, true);
      overlay.addEventListener('click', e => { if (e.target === overlay) close(cancelValue); });
      build(box, close);
      overlay.appendChild(box);
      document.body.appendChild(overlay);
      openOverlay = overlay;
      (box.querySelector('button.primary') || box.querySelector('input') || box.querySelector('button'))?.focus();
    });
  }
  const el = (tag, props = {}, text) => { const node = document.createElement(tag); Object.assign(node, props); if (text != null) node.textContent = text; return node; };
  function actions(close, buttons) {
    const row = el('div', { className: 'gdrive-actions' });
    for (const item of buttons) {
      const b = el('button', { type: 'button', className: item.primary ? 'primary' : '' }, item.label);
      if (item.id) b.id = item.id;
      b.dataset.driveChoice = item.value;
      b.addEventListener('click', () => item.onClick ? item.onClick(b) : close(item.value));
      row.appendChild(b);
    }
    return row;
  }
  function ask({ title, message, note, buttons, cancelValue = 'cancel' }) {
    return showDialog((box, close) => {
      box.append(el('h2', { id: 'gdriveDialogTitle' }, title), el('p', {}, message));
      if (note) box.appendChild(el('p', { className: 'gdrive-note' }, note));
      box.appendChild(actions(close, buttons));
    }, { cancelValue });
  }

  /* ---------- Google Identity Services ---------- */
  let gisPromise = null;
  function loadGis() {
    if (window.google?.accounts?.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SRC; script.async = true; script.defer = true;
      const timer = setTimeout(() => fail(new Error('Google tardó demasiado en responder.')), 20000);
      function fail(err) { clearTimeout(timer); gisPromise = null; script.remove(); reject(err); }
      script.onload = () => { clearTimeout(timer); window.google?.accounts?.oauth2 ? resolve() : fail(new Error('No se pudo cargar el inicio de sesión de Google.')); };
      script.onerror = () => fail(new Error('No se pudo cargar el inicio de sesión de Google. Revisa tu conexión.'));
      document.head.appendChild(script);
    });
    return gisPromise;
  }
  // prompt '' = no vuelve a mostrar la pantalla de permisos si ya se concedió; 'consent' = la muestra siempre.
  function requestToken(prompt) {
    return new Promise((resolve, reject) => {
      const oauth = window.google?.accounts?.oauth2;
      if (!oauth) { reject(new Error('El inicio de sesión de Google no está cargado.')); return; }
      const hint = settings().email || undefined;
      let client;
      try {
        client = oauth.initTokenClient({
          client_id: clientId(),
          scope: SCOPE,
          include_granted_scopes: true,
          hint,
          callback: response => {
            if (!response || response.error) {
              reject(new Error(response?.error === 'access_denied' ? 'No diste permiso a Guionero para usar Google Drive.' : (response?.error_description || response?.error || 'Google no entregó el permiso.')));
              return;
            }
            const granted = String(response.scope || '').split(/\s+/);
            if (!granted.includes(SCOPE)) {
              reject(new Error('Para guardar en Drive, marca la casilla de acceso a Google Drive cuando Google lo pida.'));
              return;
            }
            const token = { access_token: response.access_token, expires_at: Date.now() + (Number(response.expires_in) || 3600) * 1000 };
            writeJson(TOKEN_KEY, token);
            resolve(token);
          },
          error_callback: err => {
            const type = err?.type || '';
            if (type === 'popup_closed') reject(new Error('Se cerró la ventana de Google antes de terminar.'));
            else if (type === 'popup_failed_to_open') reject(new Error('El navegador bloqueó la ventana de Google. Permite ventanas emergentes para esta página e inténtalo otra vez.'));
            else reject(new Error(err?.message || 'No se pudo conectar con Google.'));
          }
        });
        client.requestAccessToken({ prompt });
      } catch (err) { reject(err); }
    });
  }

  /* ---------- Google Drive API ---------- */
  const quote = value => "'" + String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
  function authError() { const err = new Error('Hace falta volver a conectar con Google.'); err.auth = true; return err; }
  async function drive(path, { method = 'GET', query = {}, body, headers = {}, upload = false, text = false } = {}) {
    const token = validToken();
    if (!token) throw authError();
    const url = new URL((upload ? UPLOAD_API : API) + path);
    for (const [key, value] of Object.entries(query)) if (value != null) url.searchParams.set(key, value);
    let response;
    try { response = await fetch(url.toString(), { method, headers: { Authorization: 'Bearer ' + token.access_token, ...headers }, body }); }
    catch (_) { const err = new Error('No hay conexión con Google Drive.'); err.offline = true; throw err; }
    if (response.status === 401) { clearToken(); throw authError(); }
    if (response.status === 404) { const err = new Error('El archivo ya no está en Google Drive.'); err.notFound = true; throw err; }
    if (!response.ok) {
      let message = '';
      try { message = (await response.json())?.error?.message || ''; } catch (_) {}
      const err = new Error('Google Drive respondió con el error ' + response.status + (message ? ': ' + message : '.'));
      err.status = response.status;
      if (response.status === 403 && /insufficient|scope|permission/i.test(message)) err.auth = true;
      throw err;
    }
    if (text) return response.text();
    if (response.status === 204) return null;
    return response.json();
  }
  function multipartBody(metadata, content) {
    const boundary = 'guionero-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
    const body = '--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(metadata) +
      '\r\n--' + boundary + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + content + '\r\n--' + boundary + '--';
    return { body, headers: { 'Content-Type': 'multipart/related; boundary=' + boundary } };
  }
  const fileName = snap => (String(snap?.title || 'Guion').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'Guion') + '.guionero';
  const appProperties = projectId => ({ guioneroApp: '1', guioneroProjectId: String(projectId) });

  async function ensureFolder() {
    const name = folderName(), saved = settings();
    if (saved.folderId && saved.folderIdName === name) {
      try { const folder = await drive('/files/' + encodeURIComponent(saved.folderId), { query: { fields: 'id,trashed' } }); if (folder && !folder.trashed) return saved.folderId; }
      catch (err) { if (!err.notFound) throw err; }
    }
    const q = "mimeType='application/vnd.google-apps.folder' and name=" + quote(name) + " and trashed=false and appProperties has { key='guioneroFolder' and value='1' }";
    const found = await drive('/files', { query: { q, fields: 'files(id,name)', pageSize: '10', spaces: 'drive' } });
    let id = found?.files?.[0]?.id;
    if (!id) {
      const created = await drive('/files', { method: 'POST', query: { fields: 'id' }, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', appProperties: { guioneroFolder: '1' } }) });
      id = created.id;
    }
    saveSettings({ folderId: id, folderIdName: name });
    return id;
  }
  const getFile = fileId => drive('/files/' + encodeURIComponent(fileId), { query: { fields: FILE_FIELDS } });
  async function downloadProject(fileId) {
    const text = await drive('/files/' + encodeURIComponent(fileId), { query: { alt: 'media' }, text: true });
    try { const raw = JSON.parse(text); if (raw && typeof raw === 'object') return raw; } catch (_) {}
    throw new Error('El archivo de Drive no es un proyecto de Guionero válido.');
  }
  async function findProjectFile(projectId) {
    const q = "trashed=false and appProperties has { key='guioneroProjectId' and value=" + quote(projectId) + " }";
    const found = await drive('/files', { query: { q, fields: 'files(' + FILE_FIELDS + ')', orderBy: 'modifiedTime desc', pageSize: '5', spaces: 'drive' } });
    return found?.files?.[0] || null;
  }
  async function listProjectFiles() {
    const folderId = await ensureFolder();
    const q = quote(folderId) + " in parents and trashed=false and appProperties has { key='guioneroApp' and value='1' }";
    const found = await drive('/files', { query: { q, fields: 'files(' + FILE_FIELDS + ')', orderBy: 'modifiedTime desc', pageSize: '50', spaces: 'drive' } });
    return found?.files || [];
  }
  function createFile(snap, content, folderId) {
    const { body, headers } = multipartBody({ name: fileName(snap), parents: [folderId], mimeType: 'application/json', appProperties: appProperties(snap.id) }, content);
    return drive('/files', { method: 'POST', upload: true, query: { uploadType: 'multipart', fields: FILE_FIELDS }, headers, body });
  }
  function updateFile(fileId, snap, content) {
    const { body, headers } = multipartBody({ name: fileName(snap), mimeType: 'application/json', appProperties: appProperties(snap.id) }, content);
    return drive('/files/' + encodeURIComponent(fileId), { method: 'PATCH', upload: true, query: { uploadType: 'multipart', fields: FILE_FIELDS }, headers, body });
  }
  function relinkFile(fileId, projectId) {
    return drive('/files/' + encodeURIComponent(fileId), { method: 'PATCH', query: { fields: FILE_FIELDS }, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ appProperties: appProperties(projectId) }) });
  }

  /* ---------- Huella del contenido ---------- */
  async function digest(text) {
    try {
      if (window.crypto?.subtle && window.isSecureContext) {
        const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return 'sha256:' + Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) { const ch = text.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return 'h:' + text.length + ':' + (h2 >>> 0).toString(16) + (h1 >>> 0).toString(16);
  }
  const libraryApi = () => window.GuioneroProjectLibraryAPI || null;
  // Con la cuenta de Google de Guionero activa, los guiones ya se sincronizan entre dispositivos por ahí.
  // Drive pasa a ser solo una copia: siempre guarda la versión de este navegador y no pregunta nada.
  // La versión anterior de Drive queda en su historial de versiones.
  // En la web publicada la cuenta es obligatoria, así que basta con que esté activada (aunque la sesión aún se esté abriendo).
  const accountSyncActive = () => window.GuioneroAccount?.enabled === true;
  async function activeFingerprint(api) {
    const snap = api.snapshot();
    return { snap, content: JSON.stringify(snap), hash: await digest(api.contentKey(snap)) };
  }

  /* ---------- Sincronización ---------- */
  let busy = false, rerun = null, idleTimer = null, maxTimer = null, lastCheckAt = 0, reconnectToastShown = false, lastOthersAt = 0;
  const postponed = new Set(); // projectId:version de Drive que el usuario decidió revisar después

  function clearTimers() { clearTimeout(idleTimer); clearTimeout(maxTimer); idleTimer = maxTimer = null; }
  function scheduleSync(delay = IDLE_MS, reason = 'change') {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => syncNow(reason), delay);
    if (!maxTimer) maxTimer = setTimeout(() => syncNow(reason), Math.max(delay, MAX_WAIT_MS));
  }
  function noteLocalChange() {
    if (!isEnabled()) return;
    const api = libraryApi();
    if (api?.isBusy?.()) return;
    if (!validToken()) { setState('reconnect'); return; }
    if (state !== 'conflict') setState('pending');
    scheduleSync();
  }
  function done() { lastSavedAt = Date.now(); lastError = ''; setState('saved'); }

  // Runs fn while no other Drive operation runs. Returns false if it had to wait.
  async function exclusive(fn) {
    if (busy) return false;
    busy = true;
    try { await fn(); } finally {
      busy = false;
      if (rerun) { const reason = rerun; rerun = null; scheduleSync(800, reason); }
    }
    return true;
  }

  async function syncNow(reason = 'change') {
    if (!isEnabled()) return;
    const api = libraryApi();
    if (!api) return;
    if (busy) { rerun = rerun === 'user' ? rerun : reason; return; }
    if (!validToken()) { setState('reconnect'); return; }
    if (api.isBusy() || (openOverlay && reason !== 'user')) { scheduleSync(2500, reason); return; }
    clearTimers();
    await exclusive(async () => {
      try {
        lastCheckAt = Date.now();
        await api.ready();
        await syncActiveProject(api, reason);
        await syncOtherProjects(api, reason);
      } catch (err) { handleError(err); }
    });
  }

  async function syncActiveProject(api, reason) {
    let { snap, content, hash } = await activeFingerprint(api);
    const projectId = snap.id;
    let link = readLinks()[projectId] || null;
    let remote = null;
    if (link?.fileId) {
      try { remote = await getFile(link.fileId); if (remote?.trashed) remote = null; }
      catch (err) { if (!err.notFound) throw err; remote = null; }
      if (!remote) { removeLink(projectId); link = null; }
    }
    if (!link) {
      if (state !== 'saving') setState('checking');
      const folderId = await ensureFolder();
      const existing = await findProjectFile(projectId);
      if (!existing) {
        setState('saving');
        const created = await createFile(snap, content, folderId);
        setLink(projectId, { fileId: created.id, version: String(created.version), hash });
        done();
        return;
      }
      const remoteProject = await downloadProject(existing.id);
      if (await digest(api.contentKey(remoteProject)) === hash) {
        setLink(projectId, { fileId: existing.id, version: String(existing.version), hash });
        done();
        return;
      }
      if (accountSyncActive()) {
        setState('saving');
        const updated = await updateFile(existing.id, snap, content);
        setLink(projectId, { fileId: existing.id, version: String(updated.version), hash });
        done();
        return;
      }
      // Hay una copia en Drive de este mismo proyecto que este navegador no conocía y no coincide.
      link = { fileId: existing.id, version: null, hash: null };
      remote = existing;
    }
    const remoteChanged = String(remote.version) !== String(link.version);
    const localChanged = hash !== link.hash;
    if (!remoteChanged && !localChanged) { done(); return; }
    if (!remoteChanged || accountSyncActive()) {
      setState('saving');
      const updated = await updateFile(link.fileId, snap, content);
      setLink(projectId, { fileId: link.fileId, version: String(updated.version), hash });
      done();
      return;
    }
    // Drive cambió desde la última vez que este navegador lo vio.
    const key = projectId + ':' + remote.version;
    const quiet = reason === 'change' || reason === 'check' || reason === 'hidden' || reason === 'online' || reason === 'renew';
    if (quiet || (postponed.has(key) && reason !== 'user')) {
      setState('conflict');
      if (!postponed.has(key)) { postponed.add(key); toast('Google Drive tiene otra versión de «' + (snap.title || 'este guion') + '». Toca «Revisar Drive» para elegir. No se ha sobrescrito nada.'); }
      return;
    }
    await resolveRemoteChange(api, { projectId, snap, content, hash, link, remote, localChanged, key });
  }

  // Sube a Drive los guiones de la biblioteca que no están abiertos.
  // Nunca pregunta nada: si uno cambió en otro dispositivo, se decide cuando se abra ese guion.
  async function syncOtherProjects(api, reason) {
    if (typeof api.storedProject !== 'function') return;
    if (reason === 'change' || reason === 'hidden') return;
    if (reason === 'check' && Date.now() - lastOthersAt < OTHERS_EVERY_MS) return;
    lastOthersAt = Date.now();
    const activeId = api.activeId();
    let folderId = null, uploaded = 0;
    for (const projectId of api.projectIds()) {
      if (projectId === activeId) continue;
      if (!validToken() || api.isBusy() || !isEnabled()) return;
      const record = api.storedProject(projectId);
      if (!record) continue;
      const content = JSON.stringify(record);
      const hash = await digest(api.contentKey(record));
      let link = readLinks()[projectId] || null;
      if (link?.fileId && link.hash === hash) continue;
      try {
        if (link?.fileId) {
          let remote = null;
          try { remote = await getFile(link.fileId); if (remote?.trashed) remote = null; }
          catch (err) { if (!err.notFound) throw err; }
          if (!remote) { removeLink(projectId); link = null; }
          else if (String(remote.version) !== String(link.version) && !accountSyncActive()) continue;
          else {
            const updated = await updateFile(link.fileId, record, content);
            setLink(projectId, { fileId: link.fileId, version: String(updated.version), hash });
            uploaded++;
            continue;
          }
        }
        folderId = folderId || await ensureFolder();
        const existing = await findProjectFile(projectId);
        if (!existing) {
          const created = await createFile(record, content, folderId);
          setLink(projectId, { fileId: created.id, version: String(created.version), hash });
          uploaded++;
          continue;
        }
        const remoteProject = await downloadProject(existing.id);
        if (await digest(api.contentKey(remoteProject)) === hash) setLink(projectId, { fileId: existing.id, version: String(existing.version), hash });
        else if (accountSyncActive()) { const updated = await updateFile(existing.id, record, content); setLink(projectId, { fileId: existing.id, version: String(updated.version), hash }); uploaded++; }
      } catch (err) {
        if (err?.auth || err?.offline) throw err;
        console.warn('Guionero Drive: no se pudo subir otro guion', projectId, err);
      }
    }
    if (uploaded && reason === 'connect') toast(uploaded === 1 ? 'También se guardó en Drive otro guion de tu biblioteca.' : 'También se guardaron en Drive otros ' + uploaded + ' guiones de tu biblioteca.');
  }

  async function resolveRemoteChange(api, { projectId, snap, content, hash, link, remote, localChanged, key }) {
    const when = formatDate(remote.modifiedTime);
    const name = snap.title || 'este guion';
    if (!localChanged) {
      const choice = await ask({
        title: 'Hay una versión más nueva en Google Drive',
        message: '«' + name + '» se guardó en Google Drive el ' + when + ', probablemente desde otro dispositivo. Este navegador no tiene cambios sin subir.',
        note: 'Si la abres, la versión de este navegador queda en el historial de versiones de Google Drive.',
        buttons: [{ label: 'Ahora no', value: 'later' }, { label: 'Abrir la versión de Drive', value: 'drive', primary: true }],
        cancelValue: 'later'
      });
      if (choice === 'drive') {
        setState('checking');
        const remoteProject = await downloadProject(remote.id);
        await api.replaceActiveProject(remoteProject);
        const after = await activeFingerprint(api);
        setLink(projectId, { fileId: remote.id, version: String(remote.version), hash: after.hash });
        done();
        toast('Abriste la versión más nueva de Google Drive.');
        return;
      }
      postponed.add(key); setState('conflict');
      return;
    }
    const choice = await ask({
      title: 'Este guion cambió en dos lugares',
      message: '«' + name + '» cambió en Google Drive (' + when + ') y también en este navegador. Elige qué hacer; no se borra nada sin que lo elijas.',
      note: 'Si guardas la de este navegador, la de Drive queda en el historial de versiones de Google Drive durante unos 30 días.',
      buttons: [
        { label: 'Decidir después', value: 'later' },
        { label: 'Abrir la de Drive como guion aparte', value: 'copy' },
        { label: 'Guardar la de este navegador en Drive', value: 'local', primary: true }
      ],
      cancelValue: 'later'
    });
    if (choice === 'local') {
      setState('saving');
      const updated = await updateFile(link.fileId, snap, content);
      setLink(projectId, { fileId: link.fileId, version: String(updated.version), hash });
      done();
      toast('Se guardó en Drive la versión de este navegador.');
      return;
    }
    if (choice === 'copy') {
      setState('checking');
      const remoteProject = await downloadProject(remote.id);
      const newId = await api.importProject(remoteProject, {
        title: 'Abrir la versión de Google Drive',
        message: 'Se abrirá la versión de Drive de «' + (remoteProject.title || name) + '» como un guion aparte. La versión de este navegador se queda en tu biblioteca y se guardará en Drive como otro archivo. ¿Continuar?'
      });
      if (!newId) { postponed.add(key); setState('conflict'); return; }
      await adoptImportedProject(api, newId, remote.id);
      // El proyecto anterior ya no apunta a ese archivo; tendrá su propio archivo la próxima vez que se guarde.
      removeLink(projectId);
      toast('Abriste la versión de Drive como un guion aparte.');
      return;
    }
    postponed.add(key); setState('conflict');
  }

  // Links a project that was just imported from Drive to the file it came from.
  async function adoptImportedProject(api, newId, fileId) {
    const relinked = await relinkFile(fileId, newId);
    const after = await activeFingerprint(api);
    setLink(newId, { fileId, version: String(relinked.version), hash: after.snap.id === newId ? after.hash : null });
    done();
  }

  function handleError(err) {
    console.warn('Guionero Drive:', err);
    if (err?.auth) {
      clearToken(); setState('reconnect');
      if (!reconnectToastShown && !accountSyncActive()) { reconnectToastShown = true; toast('Google pide renovar el permiso de Drive. Toca la página y se renovará solo; tus cambios siguen guardados en este navegador.'); }
      return;
    }
    if (err?.offline) { setState('offline'); return; }
    lastError = err?.message || String(err);
    setState('error', lastError);
    scheduleSync(60000, 'check');
  }

  /* ---------- Conectar y desconectar ---------- */
  async function connect(prompt) {
    setState('connecting');
    try {
      await loadGis();
      await requestToken(prompt);
      saveSettings({ enabled: true });
      reconnectToastShown = false;
      fetchAccountEmail();
      await syncNow('connect');
      return true;
    } catch (err) {
      lastError = err?.message || String(err);
      setState(isEnabled() ? 'reconnect' : 'off');
      toast(lastError);
      return false;
    }
  }
  async function fetchAccountEmail() {
    try { const about = await drive('/about', { query: { fields: 'user(emailAddress,displayName)' } }); if (about?.user?.emailAddress) saveSettings({ email: about.user.emailAddress }); }
    catch (_) {}
  }
  function disconnect() {
    const token = validToken();
    clearToken(); clearTimers();
    saveSettings({ enabled: false });
    try { if (token && window.google?.accounts?.oauth2?.revoke) window.google.accounts.oauth2.revoke(token.access_token, () => {}); } catch (_) {}
    setState('off');
    toast('Google Drive desconectado. Guionero sigue guardando en este navegador.');
  }

  async function openFromDrive() {
    const api = libraryApi();
    if (!api) return;
    let files = [];
    const previous = state;
    try { setState('checking'); files = await listProjectFiles(); setState(previous); }
    catch (err) { handleError(err); toast(err?.message || 'No se pudo leer Google Drive.'); return; }
    const chosen = await showDialog((box, close) => {
      box.appendChild(el('h2', { id: 'gdriveDialogTitle' }, 'Abrir un guion de Google Drive'));
      if (!files.length) box.appendChild(el('p', {}, 'Todavía no hay guiones de Guionero en la carpeta «' + folderName() + '» de tu Drive.'));
      else {
        box.appendChild(el('p', { className: 'gdrive-note' }, 'Se abrirá como un guion de tu biblioteca. Lo que ya tienes en este navegador no se borra.'));
        const list = el('div', { className: 'gdrive-file-list' });
        for (const file of files) {
          const b = el('button', { type: 'button' });
          b.dataset.driveFileId = file.id;
          b.append(el('span', {}, file.name.replace(/\.guionero$/i, '')), el('small', {}, 'Guardado el ' + formatDate(file.modifiedTime)));
          b.addEventListener('click', () => close(file));
          list.appendChild(b);
        }
        box.appendChild(list);
      }
      box.appendChild(actions(close, [{ label: 'Cerrar', value: 'cancel' }]));
    });
    if (!chosen || typeof chosen !== 'object') { syncNow('check'); return; }
    const ran = await exclusive(async () => {
      try {
        await api.ready();
        const links = readLinks();
        const localId = Object.keys(links).find(id => links[id]?.fileId === chosen.id && api.projectIds().includes(id));
        if (localId) {
          if (api.activeId() !== localId) await api.openProject(localId);
          rerun = 'user';
          return;
        }
        setState('checking');
        const remoteProject = await downloadProject(chosen.id);
        const newId = await api.importProject(remoteProject, {
          title: 'Abrir desde Google Drive',
          message: 'Se abrirá «' + (remoteProject.title || chosen.name) + '» desde Google Drive como un guion de tu biblioteca. Los demás guiones se conservan. ¿Continuar?'
        });
        if (!newId) { rerun = 'check'; return; }
        await adoptImportedProject(api, newId, chosen.id);
        toast('Abriste «' + (remoteProject.title || chosen.name) + '» desde Google Drive.');
      } catch (err) { handleError(err); toast(err?.message || 'No se pudo abrir el guion de Drive.'); }
    });
    if (!ran) toast('Guionero está guardando en Drive. Inténtalo otra vez en unos segundos.');
  }

  function openPanel() {
    if (isEnabled() && !validToken()) { connect(''); return; } // Un toque para reconectar.
    if (clientId() && !isEnabled()) loadGis().catch(() => {}); // Así la ventana de Google abre al instante.
    showDialog((box, close) => {
      box.appendChild(el('h2', { id: 'gdriveDialogTitle' }, 'Guardar en Google Drive'));
      if (!clientId()) {
        box.appendChild(el('p', {}, 'Para guardar en tu Google Drive, Guionero necesita un «ID de cliente» de Google Cloud. Es gratis y se crea una sola vez.'));
        const help = el('p', { className: 'gdrive-note' });
        help.append('Los pasos están en ', el('a', { href: HELP_URL, target: '_blank', rel: 'noopener noreferrer' }, 'esta guía'), '. Nunca pegues aquí el «secreto del cliente».');
        box.appendChild(help);
        box.appendChild(el('label', { htmlFor: 'gdriveClientIdInput' }, 'ID de cliente'));
        const input = el('input', { id: 'gdriveClientIdInput', type: 'text', placeholder: '123456789-abc….apps.googleusercontent.com', autocomplete: 'off', spellcheck: false });
        box.appendChild(input);
        const error = el('p', { className: 'gdrive-error', hidden: true });
        box.appendChild(error);
        box.appendChild(actions(close, [
          { label: 'Cerrar', value: 'cancel' },
          { label: 'Guardar ID', value: 'save', primary: true, onClick: () => {
            const value = input.value.trim();
            if (!CLIENT_ID_PATTERN.test(value)) { error.hidden = false; error.textContent = 'Ese no parece un ID de cliente. Debe terminar en .apps.googleusercontent.com.'; input.focus(); return; }
            saveSettings({ clientId: value });
            close('saved');
            setTimeout(openPanel, 0);
          } }
        ]));
        return;
      }
      if (!isEnabled()) {
        box.appendChild(el('p', {}, 'Guionero guardará todos tus guiones en tu Google Drive y subirá cada cambio unos segundos después. También sigue guardando en este navegador.'));
        box.appendChild(el('label', { htmlFor: 'gdriveFolderInput' }, 'Carpeta de Drive'));
        const input = el('input', { id: 'gdriveFolderInput', type: 'text', value: folderName(), autocomplete: 'off', maxLength: 100 });
        box.appendChild(input);
        box.appendChild(el('p', { className: 'gdrive-note' }, 'Google te pedirá permiso solo para los archivos que cree Guionero. No podrá ver tus otros archivos de Drive.'));
        const buttons = [{ label: 'Cerrar', value: 'cancel' }];
        if (!clientIdFromFile()) buttons.unshift({ label: 'Cambiar ID de cliente', value: 'reset' });
        buttons.push({ label: 'Conectar con Google', value: 'connect', primary: true, id: 'gdriveConnectBtn', onClick: () => {
          const name = input.value.trim().slice(0, 100);
          if (name && name !== folderName()) saveSettings({ folderName: name });
          close('connect');
          connect('');
        } });
        box.appendChild(actions(value => { if (value === 'reset') saveSettings({ clientId: '' }); close(value); if (value === 'reset') setTimeout(openPanel, 0); }, buttons));
        return;
      }
      const email = settings().email;
      box.appendChild(el('p', {}, (email ? 'Conectado como ' + email + '. ' : 'Conectado. ') + 'Los guiones se guardan solos en la carpeta «' + folderName() + '» de tu Google Drive.'));
      if (lastSavedAt) box.appendChild(el('p', { className: 'gdrive-note' }, 'Último guardado en Drive: ' + new Date(lastSavedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.'));
      if (lastError && state === 'error') box.appendChild(el('p', { className: 'gdrive-error' }, lastError));
      if (state === 'conflict') box.appendChild(el('p', { className: 'gdrive-error' }, 'Google Drive tiene una versión distinta del guion abierto. Mientras no elijas qué hacer, Guionero no la sobrescribe.'));
      box.appendChild(el('p', { className: 'gdrive-note' }, accountSyncActive()
        ? 'Google da este permiso por una hora. Después, la copia en Drive queda en pausa hasta que toques el botón de Drive. Tus guiones siguen guardándose en tu cuenta de Guionero.'
        : 'Por seguridad, Google pide renovar el permiso más o menos cada hora y cada vez que abres Guionero. Se renueva solo con tu siguiente toque en la página: verás abrirse y cerrarse una ventana de Google.'));
      box.appendChild(actions(close, [
        { label: 'Desconectar', value: 'disconnect', onClick: () => { close('disconnect'); disconnect(); } },
        { label: 'Abrir un guion de Drive', value: 'open', onClick: () => { close('open'); openFromDrive(); } },
        { label: 'Cerrar', value: 'cancel' },
        { label: state === 'conflict' ? 'Revisar la versión de Drive' : 'Guardar ahora', value: 'now', primary: true, id: 'gdriveSyncNowBtn', onClick: () => { close('now'); syncNow('user'); } }
      ]));
    });
  }

  /* ---------- Renovar el permiso con el siguiente toque ---------- */
  // Los navegadores solo dejan abrir la ventana de Google justo después de un toque o clic,
  // así que el permiso caducado se renueva con el siguiente toque en cualquier parte de la página.
  let renewing = false, renewPausedUntil = 0;
  function renewOnTap(event) {
    if (accountSyncActive()) return; // Con cuenta, abrir Guionero no debe volver a pedir Google: solo el botón de Drive.
    if (renewing || !isEnabled() || validToken()) return;
    if (event.target?.closest?.('#googleDriveBtn, .gdrive-overlay, .gacc-gate, .gacc-overlay')) return; // El botón y las ventanas de Drive se ocupan solos.
    if (Date.now() < renewPausedUntil) return;
    if (!window.google?.accounts?.oauth2) { loadGis().catch(() => {}); return; }
    renewing = true;
    setState('connecting');
    requestToken('').then(() => {
      renewing = false;
      reconnectToastShown = false;
      syncNow('renew');
    }).catch(err => {
      renewing = false;
      // Si se cerró o se bloqueó la ventana, no volver a abrirla en cada toque: queda el botón «Reconectar Drive».
      renewPausedUntil = Date.now() + RENEW_PAUSE_MS;
      lastError = err?.message || String(err);
      setState('reconnect');
    });
  }
  document.addEventListener('click', renewOnTap, true);

  /* ---------- Arranque y eventos ---------- */
  button.addEventListener('click', openPanel);
  for (const id of ['script', 'mainTitle', 'sidebarTitle']) $(id)?.addEventListener('input', noteLocalChange);
  for (const name of ['guionero-script-dirty', 'guionero-studio-change', 'guionero-studio-mutated']) window.addEventListener(name, noteLocalChange);
  window.addEventListener('guionero-project-activated', () => { if (isEnabled() && validToken()) { if (busy) { rerun = rerun || 'activate'; return; } scheduleSync(600, 'activate'); } });
  const checkRemote = () => { if (isEnabled() && validToken() && !busy && Date.now() - lastCheckAt > 20000) syncNow('check'); };
  window.addEventListener('focus', checkRemote);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkRemote();
    else if (isEnabled() && validToken() && (state === 'pending' || idleTimer)) syncNow('hidden');
  });
  window.addEventListener('online', () => { if (isEnabled()) syncNow('online'); });
  setInterval(() => { if (document.visibilityState === 'visible') checkRemote(); }, CHECK_EVERY_MS);
  setInterval(() => { if (isEnabled() && state === 'saved' && !validToken()) { setState('reconnect'); loadGis().catch(() => {}); } }, 30000);

  // Exposed for tests and for debugging from the browser console.
  window.GuioneroGoogleDrive = Object.freeze({ state: () => state, syncNow: () => syncNow('user'), lastError: () => lastError });

  // guionero-account.js carga después: el aviso del botón se vuelve a escribir cuando ya se sabe si hay cuenta.
  document.addEventListener('DOMContentLoaded', () => { if (state === 'reconnect') setState('reconnect'); }, { once: true });
  if (!isEnabled()) setState('off');
  else if (!validToken()) { setState('reconnect'); loadGis().catch(() => {}); }
  else {
    setState('checking');
    loadGis().catch(() => {});
    const start = () => (libraryApi()?.ready?.() || Promise.resolve()).then(() => setTimeout(() => syncNow('start'), 1200));
    if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
  }
})();
