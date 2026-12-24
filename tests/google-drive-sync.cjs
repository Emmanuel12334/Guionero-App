'use strict';
// Prueba el guardado automático en Google Drive con un Google falso:
// el inicio de sesión (GIS) y la API de Drive se simulan aquí, así que no hace falta una cuenta real.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4177;
const ORIGIN = 'http://127.0.0.1:' + PORT;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const FAKE_GIS = `window.google={accounts:{oauth2:{
  initTokenClient(cfg){return{requestAccessToken(){
    window.__fakeGisRequests=(window.__fakeGisRequests||0)+1;
    if(window.__fakeGisFailNext){window.__fakeGisFailNext=false;setTimeout(()=>cfg.error_callback&&cfg.error_callback({type:'popup_closed'}),20);return;}
    if(cfg.client_id!=='1234-prueba.apps.googleusercontent.com'){cfg.error_callback&&cfg.error_callback({type:'unknown',message:'client id'});return;}
    setTimeout(()=>cfg.callback({access_token:'fake-token',expires_in:3600,scope:'${SCOPE}'}),20);
  }};},
  revoke(token,done){window.__fakeGisRevoked=token;done&&done();}
}}};`;

/* ---------- Drive falso ---------- */
class FakeDrive {
  constructor() { this.files = new Map(); this.next = 1; this.requests = []; }
  create(meta, content) {
    const id = 'file' + this.next++;
    const file = { id, name: meta.name, mimeType: meta.mimeType || 'application/json', parents: meta.parents || [], appProperties: { ...(meta.appProperties || {}) }, content: content ?? null, version: 1, modifiedTime: new Date().toISOString(), trashed: false };
    this.files.set(id, file);
    return file;
  }
  touch(file) { file.version += 1; file.modifiedTime = new Date(Date.now() + 1000).toISOString(); }
  meta(file) { const { content, ...rest } = file; return { ...rest, version: String(file.version) }; }
  projects() { return [...this.files.values()].filter(f => f.appProperties.guioneroApp === '1'); }
  folders() { return [...this.files.values()].filter(f => f.mimeType === 'application/vnd.google-apps.folder'); }
  query(q) {
    let list = [...this.files.values()].filter(f => !f.trashed);
    const name = q.match(/name='((?:[^'\\]|\\.)*)'/); if (name) list = list.filter(f => f.name === name[1].replace(/\\(.)/g, '$1'));
    if (q.includes("mimeType='application/vnd.google-apps.folder'")) list = list.filter(f => f.mimeType === 'application/vnd.google-apps.folder');
    for (const m of q.matchAll(/appProperties has \{ key='([^']+)' and value='([^']*)' \}/g)) list = list.filter(f => f.appProperties[m[1]] === m[2]);
    const parent = q.match(/'([^']+)' in parents/); if (parent) list = list.filter(f => f.parents.includes(parent[1]));
    return list.sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime));
  }
  handle(method, url, headers, body) {
    this.requests.push(method + ' ' + url.pathname);
    if (headers.authorization !== 'Bearer fake-token') return [401, { error: { message: 'Invalid Credentials' } }];
    const p = url.pathname;
    if (method === 'GET' && p === '/drive/v3/about') return [200, { user: { emailAddress: 'prueba@example.com', displayName: 'Prueba' } }];
    if (method === 'GET' && p === '/drive/v3/files') return [200, { files: this.query(url.searchParams.get('q') || '').map(f => this.meta(f)) }];
    if (method === 'POST' && p === '/drive/v3/files') return [200, this.meta(this.create(JSON.parse(body), null))];
    let m = p.match(/^\/drive\/v3\/files\/([^/]+)$/);
    if (m) {
      const file = this.files.get(decodeURIComponent(m[1]));
      if (!file) return [404, { error: { message: 'File not found' } }];
      if (method === 'GET' && url.searchParams.get('alt') === 'media') return [200, file.content, true];
      if (method === 'GET') return [200, this.meta(file)];
      if (method === 'PATCH') { const meta = JSON.parse(body); Object.assign(file.appProperties, meta.appProperties || {}); if (meta.name) file.name = meta.name; this.touch(file); return [200, this.meta(file)]; }
    }
    const boundary = (headers['content-type'] || '').match(/boundary=(.+)$/)?.[1];
    const parts = boundary ? body.split('--' + boundary).slice(1, -1).map(part => part.slice(part.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, '')) : [];
    if (method === 'POST' && p === '/upload/drive/v3/files') return [200, this.meta(this.create(JSON.parse(parts[0]), parts[1]))];
    m = p.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/);
    if (method === 'PATCH' && m) {
      const file = this.files.get(decodeURIComponent(m[1]));
      if (!file) return [404, { error: { message: 'File not found' } }];
      const meta = JSON.parse(parts[0]);
      if (meta.name) file.name = meta.name;
      Object.assign(file.appProperties, meta.appProperties || {});
      file.content = parts[1];
      this.touch(file);
      return [200, this.meta(file)];
    }
    return [400, { error: { message: 'Fake Drive: ruta no simulada ' + method + ' ' + p } }];
  }
}

const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS' };
async function newPage(browser, fake, options = {}) {
  const context = await browser.newContext(options);
  await context.addInitScript(withAccount => {
    window.GUIONERO_CONFIG = { googleClientId: '1234-prueba.apps.googleusercontent.com', googleDriveIdleMs: 300, googleDriveMaxWaitMs: 1500, googleDriveCheckMs: 600000, signInHosts: withAccount ? ['127.0.0.1'] : [] };
    if (!withAccount) return;
    // Cuenta de Google de Guionero simulada (ya entró en este dispositivo), con una base de datos en memoria.
    const user = { uid: 'uid-drive', email: 'drive@example.com', name: 'Prueba' };
    localStorage.setItem('guionero_account_owner_v1', JSON.stringify({ uid: user.uid, email: user.email }));
    const db = {};
    const at = p => String(p).split('/').filter(Boolean).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), db) ?? null;
    const put = (p, v) => { const ks = String(p).split('/').filter(Boolean); let n = db; for (let i = 0; i < ks.length - 1; i++) n = n[ks[i]] = (n[ks[i]] && typeof n[ks[i]] === 'object') ? n[ks[i]] : {}; if (v === null) delete n[ks[ks.length - 1]]; else n[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v)); };
    window.GuioneroAccountTestBackend = { create: () => ({
      onAuth(cb) { setTimeout(() => cb(user), 20); return () => {}; },
      async signIn() {}, async signOut() {},
      async get(p) { return JSON.parse(JSON.stringify(at(p))); },
      async update(base, patch) { for (const [k, v] of Object.entries(patch)) put(base + '/' + k, v); },
      onValue(p, cb) { setTimeout(() => cb(at(p)), 20); return () => {}; },
      onConnected(cb) { cb(true); return () => {}; }
    }) };
  }, !!options.account);
  delete options.account;
  await context.route('https://accounts.google.com/**', route => {
    if (new URL(route.request().url()).pathname === '/gsi/client') return route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_GIS });
    return route.fulfill({ status: 404, body: '' });
  });
  await context.route('https://www.googleapis.com/**', route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const [status, payload, raw] = fake.handle(request.method(), new URL(request.url()), request.headers(), request.postData() || '');
    return route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8' }, body: raw ? payload : JSON.stringify(payload) });
  });
  const page = await context.newPage();
  page.on('pageerror', err => console.error('pageerror:', err.message));
  await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !!window.GuioneroGoogleDrive);
  await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
  return { context, page };
}
const driveState = page => page.evaluate(() => window.GuioneroGoogleDrive.state());
const waitState = (page, value, timeout = 10000) => page.waitForFunction(v => window.GuioneroGoogleDrive.state() === v, value, { timeout });
async function waitFor(check, message, timeout = 10000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 100)); }
  assert.fail(message);
}
async function typeInScript(page, text) {
  await page.locator('#tabScript').click();
  const line = page.locator('#script .script-line').last();
  await line.click();
  await page.keyboard.press('End');
  await page.keyboard.type(text);
}
function changeRemote(fake, fileId, title) {
  const file = fake.files.get(fileId);
  const project = JSON.parse(file.content);
  project.title = title;
  project.localState.title = title;
  file.content = JSON.stringify(project);
  fake.touch(file);
}

async function desktopFlow(browser) {
  const fake = new FakeDrive();
  const { context, page } = await newPage(browser, fake, { viewport: { width: 1280, height: 900 } });
  try {
    assert.equal(await driveState(page), 'off', 'Drive empieza desactivado');
    assert.equal(fake.requests.length, 0, 'No se contacta Google antes de activar Drive');

    // Conectar: crea la carpeta y sube el proyecto abierto.
    await page.locator('#googleDriveBtn').click();
    await page.locator('#gdriveConnectBtn').click();
    await waitState(page, 'saved');
    const activeId = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    assert.equal(fake.folders().length, 1, 'Se crea una carpeta');
    assert.equal(fake.folders()[0].name, 'Guionero');
    assert.equal(fake.projects().length, 1, 'Se sube un archivo');
    const file = fake.projects()[0];
    assert.equal(file.appProperties.guioneroProjectId, activeId);
    assert.deepEqual(file.parents, [fake.folders()[0].id]);
    assert.ok(file.name.endsWith('.guionero'));

    // Cada cambio se sube solo.
    await typeInScript(page, 'HOLA DRIVE');
    await waitFor(() => (fake.files.get(file.id).content || '').includes('HOLA DRIVE'), 'El texto escrito se sube a Drive');
    await waitState(page, 'saved');
    assert.equal(fake.projects().length, 1, 'Se actualiza el mismo archivo, no se crean copias');

    // Otro dispositivo guardó una versión más nueva y este no tiene cambios: se ofrece abrirla.
    changeRemote(fake, file.id, 'Version desde el telefono');
    // No esperar a syncNow: queda abierta hasta que se responde la ventana de Drive.
    await page.evaluate(() => { window.GuioneroGoogleDrive.syncNow(); });
    await page.locator('[data-drive-choice="drive"]').click();
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Version desde el telefono');
    await waitState(page, 'saved');
    assert.equal(await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId()), activeId, 'Se actualiza el mismo proyecto');

    // Cambios en los dos lados: no se sobrescribe nada hasta que la persona elige.
    changeRemote(fake, file.id, 'Otra version remota');
    await typeInScript(page, ' LOCAL');
    await waitState(page, 'conflict');
    assert.ok(!fake.files.get(file.id).content.includes('LOCAL'), 'No se sobrescribe Drive sin preguntar');
    await page.locator('#googleDriveBtn').click();
    await page.locator('#gdriveSyncNowBtn').click();
    await page.locator('[data-drive-choice="local"]').click();
    await waitFor(() => fake.files.get(file.id).content.includes('LOCAL'), 'Al elegir, se guarda la versión de este navegador');
    await waitState(page, 'saved');

    // El permiso de Google caduca: el siguiente toque en la página lo renueva solo, sin tocar el botón de Drive.
    await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('guionero_gdrive_token_v1')); raw.expires_at = Date.now() - 1000; localStorage.setItem('guionero_gdrive_token_v1', JSON.stringify(raw)); });
    const gisBefore = await page.evaluate(() => window.__fakeGisRequests || 0);
    await typeInScript(page, ' TRAS RENOVAR');
    await waitFor(async () => (await page.evaluate(() => window.__fakeGisRequests || 0)) > gisBefore, 'Un toque en la página pide a Google renovar el permiso');
    await waitFor(() => fake.files.get(file.id).content.includes('TRAS RENOVAR'), 'Después de renovar, se suben los cambios pendientes');
    await waitState(page, 'saved');

    // Si la ventana de Google falla, no se reabre en cada toque y el botón «Reconectar Drive» sigue funcionando.
    await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('guionero_gdrive_token_v1')); raw.expires_at = Date.now() - 1000; localStorage.setItem('guionero_gdrive_token_v1', JSON.stringify(raw)); window.__fakeGisFailNext = true; });
    await typeInScript(page, ' TRAS RECONECTAR');
    await waitState(page, 'reconnect');
    const afterFail = await page.evaluate(() => window.__fakeGisRequests || 0);
    await page.locator('#script .script-line').last().click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__fakeGisRequests || 0), afterFail, 'Tras un fallo, un toque en la página no vuelve a abrir la ventana de Google');
    await page.locator('#googleDriveBtn').click();
    await waitFor(() => fake.files.get(file.id).content.includes('TRAS RECONECTAR'), 'Después de reconectar con el botón, se suben los cambios pendientes');
    await waitState(page, 'saved');

    // Desconectar no borra nada y deja de subir.
    await page.locator('#googleDriveBtn').click();
    await page.locator('[data-drive-choice="disconnect"]').click();
    assert.equal(await driveState(page), 'off');
    const before = fake.requests.length;
    await typeInScript(page, ' SIN DRIVE');
    await page.waitForTimeout(2000);
    assert.equal(fake.requests.length, before, 'Desconectado, no se contacta Drive');
    console.log('OK: Google Drive · escritorio (conectar, subir cambios, versión más nueva, conflicto, renovar con un toque, reconectar, desconectar)');
    return { fake, fileId: file.id };
  } finally { await context.close(); }
}

async function secondDeviceFlow(browser, fake, fileId) {
  const { context, page } = await newPage(browser, fake, { viewport: { width: 1280, height: 900 } });
  try {
    await page.locator('#googleDriveBtn').click();
    await page.locator('#gdriveConnectBtn').click();
    await waitState(page, 'saved');
    const remoteTitle = JSON.parse(fake.files.get(fileId).content).title;
    await page.locator('#googleDriveBtn').click();
    await page.locator('[data-drive-choice="open"]').click();
    await page.locator('[data-drive-file-id="' + fileId + '"]').click();
    // Diálogo de la biblioteca: importar (y guardar el actual si lo pide).
    const end = Date.now() + 15000;
    while (Date.now() < end) {
      if (await page.evaluate(t => document.getElementById('mainTitle').value === t, remoteTitle)) break;
      const confirm = page.locator('.guionero-project-dialog button.primary');
      if (await confirm.count() && await confirm.first().isVisible()) await confirm.first().click();
      await page.waitForTimeout(150);
    }
    await page.waitForFunction(t => document.getElementById('mainTitle').value === t, remoteTitle);
    await waitState(page, 'saved');
    const newId = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    assert.equal(fake.files.get(fileId).appProperties.guioneroProjectId, newId, 'El archivo de Drive queda unido al guion abierto en este dispositivo');
    await typeInScript(page, ' DESDE EL SEGUNDO');
    await waitFor(() => fake.files.get(fileId).content.includes('DESDE EL SEGUNDO'), 'El segundo dispositivo actualiza el mismo archivo');
    assert.equal(fake.projects().filter(f => f.appProperties.guioneroProjectId === newId).length, 1, 'No se crea un archivo duplicado del guion abierto');
    console.log('OK: Google Drive · abrir un guion de Drive en otro dispositivo');
  } finally { await context.close(); }
}

async function allScriptsFlow(browser) {
  const fake = new FakeDrive();
  const { context, page } = await newPage(browser, fake, { viewport: { width: 1280, height: 900 } });
  try {
    await typeInScript(page, 'GUION PRIMERO');
    const firstId = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    await page.locator('#newScriptBtn').click();
    const end = Date.now() + 15000;
    while (Date.now() < end) {
      if (await page.evaluate(id => window.GuioneroProjectLibraryAPI.activeId() !== id && !window.GuioneroProjectLibraryAPI.isBusy(), firstId)) break;
      const confirm = page.locator('.guionero-project-dialog button.primary');
      if (await confirm.count() && await confirm.first().isVisible()) await confirm.first().click();
      await page.waitForTimeout(150);
    }
    const secondId = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    assert.notEqual(secondId, firstId, 'Se creó un segundo guion');
    await typeInScript(page, 'GUION SEGUNDO');

    // Al conectar se suben los dos guiones, también el que no está abierto.
    await page.locator('#googleDriveBtn').click();
    await page.locator('#gdriveConnectBtn').click();
    await waitFor(() => fake.projects().length === 2, 'Al conectar se suben todos los guiones de la biblioteca');
    const byId = id => fake.projects().find(f => f.appProperties.guioneroProjectId === id);
    assert.ok(byId(firstId), 'El guion que no está abierto también está en Drive');
    assert.ok((byId(firstId).content || '').includes('GUION PRIMERO'), 'El guion que no está abierto se sube con su texto');
    await waitFor(() => (byId(secondId)?.content || '').includes('GUION SEGUNDO'), 'El guion abierto se sube con su texto');
    console.log('OK: Google Drive · subir todos los guiones de la biblioteca');
  } finally { await context.close(); }
}

// Con la cuenta de Google de Guionero, Drive es solo una copia: nunca pregunta y guarda lo de este navegador.
async function accountFlow(browser) {
  const fake = new FakeDrive();
  const { context, page } = await newPage(browser, fake, { viewport: { width: 1280, height: 900 }, account: true });
  try {
    await page.waitForFunction(() => window.GuioneroAccount?.enabled === true && !!window.GuioneroAccount.user());
    await page.locator('#googleDriveBtn').click();
    await page.locator('#gdriveConnectBtn').click();
    await waitState(page, 'saved');
    const file = fake.projects()[0];
    await typeInScript(page, 'CON CUENTA');
    await waitFor(() => (fake.files.get(file.id).content || '').includes('CON CUENTA'), 'El texto se sube a Drive');
    await waitState(page, 'saved');

    // El permiso de Drive caduca (cada hora, o al volver otro día): con cuenta, tocar la página o escribir
    // no abre la ventana de Google. Solo se renueva al tocar el botón de Drive.
    const gis = () => page.evaluate(() => window.__fakeGisRequests || 0);
    await page.evaluate(() => { const raw = JSON.parse(localStorage.getItem('guionero_gdrive_token_v1')); raw.expires_at = Date.now() - 1000; localStorage.setItem('guionero_gdrive_token_v1', JSON.stringify(raw)); });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroGoogleDrive && !!window.GuioneroProjectLibraryAPI && window.GuioneroAccount?.state() === 'synced');
    await waitState(page, 'reconnect');
    await page.waitForFunction(() => !!window.google?.accounts?.oauth2);
    const gisBefore = await gis();
    await typeInScript(page, ' SIN VENTANA');
    await page.locator('#mainTitle').click();
    await page.waitForTimeout(800);
    assert.equal(await gis(), gisBefore, 'Con cuenta, al volver a entrar no se abre la ventana de Google');
    await page.locator('#googleDriveBtn').click();
    await waitFor(() => (fake.files.get(file.id).content || '').includes('SIN VENTANA'), 'Al tocar el botón de Drive se renueva y se sube lo pendiente');
    assert.equal(await gis(), gisBefore + 1, 'El botón de Drive pide el permiso una sola vez');
    await waitState(page, 'saved');

    // Otro dispositivo cambió Drive y este también cambió: no pregunta, guarda lo de aquí.
    changeRemote(fake, file.id, 'Version de otro dispositivo');
    await typeInScript(page, ' AQUI');
    await waitFor(() => (fake.files.get(file.id).content || '').includes('AQUI'), 'Con cuenta, Drive guarda la versión de este navegador sin preguntar');
    await waitState(page, 'saved');
    assert.equal(await page.locator('.gdrive-overlay').count(), 0, 'Con cuenta, no aparece la ventana de «cambió en dos lugares»');

    // Al volver a abrir Guionero con Drive cambiado por otro dispositivo, tampoco pregunta.
    changeRemote(fake, file.id, 'Otra version de otro dispositivo');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroGoogleDrive && !!window.GuioneroProjectLibraryAPI);
    await waitFor(() => !JSON.parse(fake.files.get(file.id).content).title.startsWith('Otra version'), 'Al abrir, Drive vuelve a tener la versión de este navegador', 15000);
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('.gdrive-overlay').count(), 0, 'Al abrir Guionero con cuenta, no aparece ninguna ventana de Drive');
    assert.notEqual(await page.inputValue('#mainTitle'), 'Otra version de otro dispositivo', 'No se reemplaza el guion con la copia de Drive');
    console.log('OK: Google Drive · con cuenta de Google, copia sin preguntar (también al abrir) y sin ventanas de Google al volver a entrar');
  } finally { await context.close(); }
}

async function phoneFlow(browser) {
  const fake = new FakeDrive();
  const { context, page } = await newPage(browser, fake, { ...devices['Pixel 7'] });
  try {
    await page.locator('#mobileMenuBtn').tap();
    const drive = page.locator('#googleDriveBtn');
    await drive.waitFor({ state: 'visible', timeout: 8000 });
    const box = await drive.boundingBox();
    assert.ok(box.height >= 40, 'El botón de Drive se puede tocar en el teléfono: ' + JSON.stringify(box));
    await drive.tap();
    const dialog = page.locator('.gdrive-dialog');
    await dialog.waitFor({ state: 'visible' });
    const fit = await page.evaluate(() => { const r = document.querySelector('.gdrive-dialog').getBoundingClientRect(); return { left: r.left, right: r.right, width: innerWidth, overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
    assert.ok(fit.left >= 0 && fit.right <= fit.width + 1 && fit.overflow <= 2, 'La ventana de Drive cabe en el teléfono: ' + JSON.stringify(fit));
    await page.locator('#gdriveConnectBtn').tap();
    await waitState(page, 'saved');
    assert.equal(fake.projects().length, 1);
    console.log('OK: Google Drive · teléfono Android');
  } finally { await context.close(); }
}

(async () => {
  // Si algo se queda esperando, fallar con un mensaje en vez de colgar el workflow.
  const watchdog = setTimeout(() => { console.error('ERROR: la prueba de Google Drive tardó más de 4 minutos.'); process.exit(1); }, 4 * 60 * 1000);
  watchdog.unref();
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const { fake, fileId } = await desktopFlow(browser);
    await secondDeviceFlow(browser, fake, fileId);
    await allScriptsFlow(browser);
    await accountFlow(browser);
    await phoneFlow(browser);
  } finally {
    await browser.close();
    server.close();
  }
})().catch(err => { console.error(err); process.exit(1); });
