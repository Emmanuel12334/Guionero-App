'use strict';
// Prueba la cuenta de Google y la sincronización en vivo con un Firebase falso:
// el inicio de sesión y Realtime Database se simulan en Node y se comparten entre "dispositivos"
// (contextos de navegador separados, cada uno con su propio almacenamiento).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4181;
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

/* ---------- Realtime Database falsa, compartida por todos los dispositivos ---------- */
class FakeDb {
  constructor() { this.root = {}; this.docWrites = 0; this.pages = new Set(); }
  parts(p) { return String(p || '').split('/').filter(Boolean); }
  get(p) { let node = this.root; for (const k of this.parts(p)) { if (!node || typeof node !== 'object' || !(k in node)) return null; node = node[k]; } return node === undefined ? null : JSON.parse(JSON.stringify(node)); }
  set(p, value) {
    const keys = this.parts(p); let node = this.root;
    for (let i = 0; i < keys.length - 1; i++) { if (!node[keys[i]] || typeof node[keys[i]] !== 'object') node[keys[i]] = {}; node = node[keys[i]]; }
    const last = keys[keys.length - 1];
    if (value === null || value === undefined) delete node[last]; else node[last] = JSON.parse(JSON.stringify(value));
  }
  update(base, patch) {
    for (const [k, v] of Object.entries(patch || {})) { if (/^docs\//.test(k)) this.docWrites++; this.set(base + '/' + k, v); }
    for (const page of this.pages) page.evaluate(() => window.__fakeDbChanged && window.__fakeDbChanged()).catch(() => {});
    return null;
  }
}

const FAKE_BACKEND = `window.GuioneroAccountTestBackend={create(){
  const listeners=[];const authCbs=[];
  const user=()=>{try{return JSON.parse(localStorage.getItem('fake_auth_user')||'null');}catch(_){return null;}};
  let running=false,again=false;
  window.__fakeDbChanged=async()=>{if(running){again=true;return;}running=true;try{do{again=false;for(const l of listeners.slice()){const v=await window.__fakeDbGet(l.path);const s=JSON.stringify(v);if(s!==l.last){l.last=s;l.cb(v);}}}while(again);}finally{running=false;}};
  return{
    onAuth(cb){authCbs.push(cb);setTimeout(()=>cb(user()),30);return()=>{};},
    async signIn(){window.__fakeSignInClicks=(window.__fakeSignInClicks||0)+1;await new Promise(r=>setTimeout(r,60));const u=window.__fakeNextUser||{uid:'uid-enma',email:'enma@example.com',name:'Enma'};localStorage.setItem('fake_auth_user',JSON.stringify(u));authCbs.forEach(cb=>cb(u));},
    async signOut(){localStorage.removeItem('fake_auth_user');authCbs.forEach(cb=>cb(null));},
    get:p=>window.__fakeDbGet(p),
    update:(p,patch)=>window.__fakeDbUpdate(p,patch),
    onValue(p,cb){const l={path:p,cb,last:undefined};listeners.push(l);window.__fakeDbChanged();return()=>{const i=listeners.indexOf(l);if(i>=0)listeners.splice(i,1);};},
    onConnected(cb){setTimeout(()=>cb(true),10);return()=>{};}
  };
}};`;

async function newDevice(browserType, db, label, options = {}) {
  const browser = await browserType.launch();
  const context = await browser.newContext(options);
  await context.exposeFunction('__fakeDbGet', p => db.get(p));
  await context.exposeFunction('__fakeDbUpdate', async (p, patch) => {
    if (db.slow) await new Promise(r => setTimeout(r, db.slow));
    if (db.fail) throw new Error('fallo de prueba');
    return db.update(p, patch);
  });
  await context.addInitScript(() => {
    window.GUIONERO_CONFIG = { signInHosts: localStorage.getItem('test_no_gate') ? [] : ['127.0.0.1'], accountPushIdleMs: 300 };
  });
  await context.addInitScript(FAKE_BACKEND);
  const page = await context.newPage();
  page.on('pageerror', err => console.error(label + ' pageerror:', err.message));
  db.pages.add(page);
  await open(page);
  return { browser, context, page, label };
}
async function open(page) {
  await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !!window.GuioneroAccount);
  await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
}
const gateVisible = page => page.evaluate(() => { const g = document.getElementById('guioneroAccountGate'); return !!g && !g.hidden && getComputedStyle(g).display !== 'none'; });
async function waitFor(check, message, timeout = 12000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await check()) return; await new Promise(r => setTimeout(r, 120)); }
  assert.fail(message);
}
const scriptText = page => page.evaluate(() => document.getElementById('script')?.innerText || '');
async function typeInScript(page, text) {
  await page.locator('#tabScript').click();
  const line = page.locator('#script .script-line').last();
  await line.click();
  await page.keyboard.press('End');
  await page.keyboard.type(text, { delay: 15 });
}
async function signIn(device) {
  const btn = device.page.locator('#gaccSignInBtn');
  await btn.waitFor({ state: 'visible' });
  await waitFor(() => btn.isEnabled(), device.label + ': el botón de Google debe activarse');
  await btn.click();
  await waitFor(async () => !(await gateVisible(device.page)), device.label + ': la pantalla de entrada debe cerrarse al entrar');
  await waitFor(() => device.page.evaluate(() => window.GuioneroAccount.state() === 'synced'), device.label + ': debe terminar sincronizado', 15000);
}
async function checkGateFits(page, label) {
  const box = await page.locator('#gaccSignInBtn').boundingBox();
  const vp = page.viewportSize();
  assert.ok(box && box.width >= 200 && box.height >= 44, label + ': el botón de Google debe ser grande y tocable');
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= vp.width && box.y + box.height <= vp.height, label + ': el botón de Google debe verse entero sin desplazar');
  const blocked = await page.evaluate(() => !!document.getElementById('mainTitle').closest('[inert]'));
  assert.equal(blocked, true, label + ': el guion no se puede usar sin entrar');
}

async function run() {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const db = new FakeDb();
  const devicesOpen = [];
  try {
    // 1) Computadora: un guion escrito antes de que existiera la cuenta.
    const pc = await newDevice(chromium, db, 'Computadora', { viewport: { width: 1366, height: 800 } });
    devicesOpen.push(pc);
    await pc.page.evaluate(() => localStorage.setItem('test_no_gate', '1'));
    await open(pc.page);
    assert.equal(await gateVisible(pc.page), false, 'sin signInHosts no se pide cuenta');
    await pc.page.fill('#mainTitle', 'Mi video local');
    await typeInScript(pc.page, 'INT. CASA - DIA');
    await pc.page.evaluate(() => window.GuioneroSaveProject());
    await pc.page.evaluate(() => localStorage.removeItem('test_no_gate'));
    await open(pc.page);
    assert.equal(await gateVisible(pc.page), true, 'Computadora: debe pedir entrar con Google');
    await checkGateFits(pc.page, 'Computadora');
    await signIn(pc);
    await waitFor(() => Object.values(db.get('users/uid-enma/index') || {}).some(e => e.title === 'Mi video local'), 'el guion local debe subirse a la cuenta al entrar');
    // En computadora la cuenta está solo en la columna de la izquierda, y desde ahí se abre.
    assert.equal(await pc.page.locator('#guioneroAccountBtn').isVisible(), false, 'Computadora: la cuenta no se repite arriba');
    await pc.page.click('[data-gp-tab="cuenta"]'); await pc.page.click('#gpAccountBtn');
    await pc.page.locator('[role="dialog"]:visible', { hasText: 'Cerrar sesión' }).waitFor({ timeout: 5000 }); await pc.page.keyboard.press('Escape');
    await pc.page.click('[data-gp-tab="proyecto"]');
    console.log('PASS Computadora: pide entrar, sube el guion que ya tenía y muestra la cuenta');

    // 2) Teléfono Android: entra y encuentra el guion.
    const android = await newDevice(chromium, db, 'Android (Pixel 7)', { ...devices['Pixel 7'] });
    devicesOpen.push(android);
    assert.equal(await gateVisible(android.page), true, 'Android: debe pedir entrar');
    await checkGateFits(android.page, 'Android');
    await signIn(android);
    await waitFor(async () => (await android.page.inputValue('#mainTitle')) === 'Mi video local' && (await scriptText(android.page)).includes('INT. CASA - DIA'), 'Android: debe abrir el guion de la cuenta');
    console.log('PASS Android: entra y abre el guion de la cuenta');

    // 3) iPhone: entra en Safari (WebKit).
    const iphone = await newDevice(webkit, db, 'iPhone 13', { ...devices['iPhone 13'] });
    devicesOpen.push(iphone);
    assert.equal(await gateVisible(iphone.page), true, 'iPhone: debe pedir entrar');
    await checkGateFits(iphone.page, 'iPhone 13');
    await signIn(iphone);
    await waitFor(async () => (await scriptText(iphone.page)).includes('INT. CASA - DIA'), 'iPhone: debe abrir el guion de la cuenta');
    console.log('PASS iPhone 13: entra y abre el guion de la cuenta');

    // 4) Cambios en vivo entre dispositivos.
    await typeInScript(pc.page, ' UNO');
    await waitFor(async () => (await scriptText(android.page)).includes('UNO') && (await scriptText(iphone.page)).includes('UNO'), 'lo escrito en la computadora debe aparecer en Android y en el iPhone', 15000);
    console.log('PASS En vivo: computadora → Android e iPhone');
    await typeInScript(iphone.page, ' DOS');
    await waitFor(async () => (await scriptText(pc.page)).includes('DOS') && (await scriptText(android.page)).includes('DOS'), 'lo escrito en el iPhone debe aparecer en la computadora y en Android', 15000);
    console.log('PASS En vivo: iPhone → computadora y Android');
    await android.page.fill('#mainTitle', 'Título desde Android');
    await waitFor(async () => (await pc.page.inputValue('#mainTitle')) === 'Título desde Android', 'el título cambiado en Android debe llegar a la computadora', 15000);
    console.log('PASS En vivo: título desde Android');

    // 4b) Comentarios en las líneas: viajan con el guion a los otros dispositivos, con el nombre de la cuenta.
    await pc.page.evaluate(() => window.GuioneroComments.add(0, 'Comentario desde la compu'));
    const commentsOn = (page, n) => page.evaluate(n => window.GuioneroComments.count() === n && !!document.querySelector('.gcm-bubble.has-comments'), n);
    await waitFor(async () => (await commentsOn(android.page, 1)) && (await commentsOn(iphone.page, 1)), 'el comentario de la computadora debe aparecer en Android y en el iPhone', 15000);
    const author = await android.page.evaluate(() => window.GuioneroComments.exportState().threads[0].comments[0].author.name);
    assert.equal(author, 'Enma', 'el comentario lleva el nombre de la cuenta de Google');
    await android.page.evaluate(() => window.GuioneroComments.add(0, 'Respuesta desde Android'));
    await waitFor(async () => (await commentsOn(pc.page, 2)) && (await commentsOn(iphone.page, 2)), 'el comentario de Android debe llegar a la computadora y al iPhone', 15000);
    console.log('PASS En vivo: comentarios en las líneas');

    // 5) Sin rebotes: con todos quietos, nadie vuelve a escribir en la nube.
    await new Promise(r => setTimeout(r, 2500));
    const before = db.docWrites;
    // Tocar una vez basta para que suba; copiar el guion para subirlo no puede contar como otro cambio (era un ciclo sin fin).
    for (const d of [pc, android, iphone]) {
      await d.page.evaluate(() => { window.__cambios = 0; window.addEventListener('guionero-studio-mutated', () => window.__cambios++); });
      await d.page.locator('#tabScript').click();
    }
    await new Promise(r => setTimeout(r, 4000));
    for (const d of [pc, android, iphone]) { const n = await d.page.evaluate(() => window.__cambios); assert.ok(n <= 1, d.label + ': quieto, no se guarda una y otra vez (' + n + ')'); }
    assert.equal(db.docWrites, before, 'con los dispositivos quietos no debe haber escrituras de ida y vuelta');
    assert.equal(Object.keys(db.get('users/uid-enma/index') || {}).length, 1, 'debe haber un solo guion en la cuenta, sin copias de más');
    console.log('PASS Sin escrituras de ida y vuelta, sin copias de más');

    // 5b) El aviso de guardado no parpadea: ni al tocar, ni al escribir. Solo cambia si guardar tarda o falla.
    for (const d of [pc, android, iphone]) {
      const { page } = d;
      await page.evaluate(() => {
        const cloud = document.getElementById('gpCloud'), dot = document.getElementById('gpSaveDot'), btn = document.getElementById('guioneroAccountBtn');
        const read = () => [cloud.hidden ? 'oculto' : cloud.textContent.trim(), cloud.dataset.state, dot.dataset.state, btn.dataset.state].join('|');
        window.__avisos = [read()];
        new MutationObserver(() => { const now = read(); if (window.__avisos.at(-1) !== now) window.__avisos.push(now); }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-state', 'hidden'] });
      });
      const seen = () => page.evaluate(() => window.__avisos), last = async () => (await seen()).at(-1);
      const saved = 'Guardado en tu cuenta|saved|saved|synced', saving = 'Guardando en tu cuenta…|saving|saving|saving';
      const menu = page.locator('#mobileMenuBtn');
      if (await menu.isVisible()) await menu.click();
      for (const tab of ['escenas', 'proyecto', 'personajes', 'proyecto']) { await page.locator('[data-gp-tab="' + tab + '"]').click(); await new Promise(r => setTimeout(r, 700)); }
      if (await page.evaluate(() => document.getElementById('sidebar').classList.contains('open'))) await page.evaluate(() => document.getElementById('sidebar').classList.remove('open'));
      const writes = db.docWrites;
      await typeInScript(page, ' escribo un rato y el aviso sigue quieto');
      await waitFor(() => db.docWrites > writes, d.label + ': lo escrito se sube', 15000);
      await waitFor(() => page.evaluate(() => window.GuioneroAccount.state() === 'synced'), d.label + ': termina de subir', 15000);
      assert.deepEqual(await seen(), [saved], d.label + ': al tocar y escribir el aviso no cambia');
      db.slow = 6500;
      await typeInScript(page, ' lento');
      await waitFor(async () => (await last()) === saving, d.label + ': si guardar tarda, se avisa', 15000);
      db.slow = 0;
      await waitFor(async () => (await last()) === saved, d.label + ': y al terminar dice guardado', 20000);
      db.fail = true;
      await typeInScript(page, ' falla');
      await waitFor(async () => /\|error\|error\|error$/.test(await last()), d.label + ': si falla, se avisa enseguida', 4000);
      db.fail = false;
      await typeInScript(page, ' ya');
      await waitFor(async () => (await last()) === saved, d.label + ': y al lograrlo vuelve a decir guardado', 15000);
      assert.equal((await seen()).length, 5, d.label + ': cada aviso sale una sola vez: ' + JSON.stringify(await seen()));
      console.log('PASS ' + d.label + ': el aviso de guardado no parpadea y sí avisa si tarda o falla');
    }

    // 6) El botón de cuenta cabe en los teléfonos.
    for (const d of [android, iphone]) {
      const box = await d.page.locator('#guioneroAccountBtn').boundingBox();
      const vp = d.page.viewportSize();
      assert.ok(box && box.x >= 0 && box.x + box.width <= vp.width + 1, d.label + ': el botón de cuenta debe caber en la pantalla');
    }

    // 6b) Se entra una sola vez: al volver a abrir Guionero la sesión sigue ahí y no se pide la cuenta.
    for (const d of [pc, android, iphone]) {
      const clicks = await d.page.evaluate(() => window.__fakeSignInClicks || 0);
      await open(d.page);
      assert.equal(await gateVisible(d.page), false, d.label + ': al volver a abrir no se pide entrar');
      await waitFor(() => d.page.evaluate(() => window.GuioneroAccount.state() === 'synced'), d.label + ': al volver a abrir sigue sincronizado', 15000);
      assert.equal(await gateVisible(d.page), false, d.label + ': la sesión sigue abierta');
      assert.ok((await d.page.evaluate(() => window.__fakeSignInClicks || 0)) <= clicks, d.label + ': no se vuelve a llamar a Google');
    }
    console.log('PASS La sesión sigue abierta al volver a entrar');

    // 6c) Configuración → Cuenta: muestra el correo, cabe en la pantalla y cambia de idioma.
    for (const d of [pc, iphone]) {
      await d.page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
      const section = d.page.locator('#guioneroSettingsAccount');
      await section.waitFor({ state: 'visible' });
      assert.equal(await section.locator('h3').textContent(), 'Cuenta', d.label + ': el apartado se llama Cuenta');
      assert.ok((await section.textContent()).includes('enma@example.com'), d.label + ': se ve con qué cuenta se entró');
      const box = await d.page.locator('#guioneroSettingsSignOutBtn').boundingBox();
      const vp = d.page.viewportSize();
      assert.ok(box && box.height >= 40 && box.x >= 0 && box.x + box.width <= vp.width, d.label + ': «Cerrar sesión» cabe y se puede tocar');
      await d.page.locator('#prefLanguage').selectOption('en');
      assert.equal(await section.locator('h3').textContent(), 'Account', d.label + ': el apartado cambia a inglés');
      await d.page.locator('#prefLanguage').selectOption('es');
      await d.page.locator('#guioneroSettingsClose').click();
    }
    // Cancelar no cierra la sesión.
    await pc.page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
    await pc.page.locator('#guioneroSettingsSignOutBtn').click();
    await pc.page.locator('#gaccSignOutCancelBtn').click();
    assert.equal(await gateVisible(pc.page), false, 'Cancelar deja la sesión abierta');
    await pc.page.locator('#guioneroSettingsClose').click();
    console.log('PASS Configuración → Cuenta: correo, tamaño, idioma y cancelar');

    // 6c2) Palabras omitidas en el corrector: van con la cuenta a los otros dispositivos, y al volver a marcarlas también.
    const omitted = page => page.evaluate(() => window.GuioneroOrtografia.omitted().join());
    await android.page.evaluate(() => window.GuioneroOrtografia.setWord('Ashh', true));
    await waitFor(async () => (await omitted(pc.page)) === 'ashh' && (await omitted(iphone.page)) === 'ashh', 'la palabra omitida en Android llega a la computadora y al iPhone');
    await pc.page.evaluate(() => window.GuioneroOrtografia.setWord('ashh', false));
    await waitFor(async () => (await omitted(android.page)) === '' && (await omitted(iphone.page)) === '', 'y se vuelve a marcar en todos');
    console.log('PASS Palabras omitidas: van con la cuenta');

    // 6d) Borrar guiones: se van de la cuenta y de los otros dispositivos, y no vuelven.
    const index = () => db.get('users/uid-enma/index') || {};
    const local = page => page.evaluate(() => window.GuioneroProjectLibraryAPI.projectIds().sort());
    const activeOf = page => page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    const mainId = Object.keys(index())[0];
    const addScript = (page, id, title) => page.evaluate(async ([id, title]) => {
      const api = window.GuioneroProjectLibraryAPI, snap = api.snapshot();
      await api.saveCloudRecord({ ...snap, id, title, updatedAt:Date.now(), localState:{ ...snap.localState, title } });
    }, [id, title]);
    for (const id of ['viejo-a', 'viejo-b', 'viejo-c', 'viejo-d']) await addScript(pc.page, id, 'Prueba ' + id);
    await open(pc.page); // Al entrar se suben los que faltan en la cuenta.
    await waitFor(async () => (await local(android.page)).length === 5 && (await local(iphone.page)).length === 5, 'los guiones nuevos deben llegar a los otros dispositivos', 20000);
    const remove = async (page, picks) => {
      await page.evaluate(() => { if (window.GuioneroPanel.current() !== 'proyecto') document.querySelector('[data-gp-tab="proyecto"]').click(); if (document.querySelector('.guionero-project-menu').hidden) document.querySelector('.guionero-project-trigger').click(); });
      for (const id of picks) await page.evaluate(id => document.querySelector('.guionero-project-row[data-value="' + id + '"] .guionero-project-check').click(), id);
      await page.evaluate(() => document.querySelector('.guionero-project-delete-marked').click());
      const dialog = page.locator('.guionero-project-dialog');
      assert.match(await dialog.textContent(), /de tu cuenta y de tus otros dispositivos/, 'la pregunta dice que también se borra de la cuenta');
      await dialog.getByRole('button', { name:'Sí, eliminar' }).click();
    };
    // El iPhone está apagado mientras se borran dos en la computadora.
    db.pages.delete(iphone.page);
    await iphone.page.goto(ORIGIN + '/guionero-config.js');
    await remove(pc.page, ['viejo-a', 'viejo-b']);
    await waitFor(() => index()['viejo-a']?.deleted && index()['viejo-b']?.deleted && !db.get('users/uid-enma/docs/viejo-a') && !db.get('users/uid-enma/media/viejo-a'), 'se borran de la cuenta');
    await waitFor(async () => (await local(android.page)).join() === [mainId, 'viejo-c', 'viejo-d'].sort().join(), 'se borran también en Android');
    db.pages.add(iphone.page);
    await open(iphone.page);
    await waitFor(async () => (await local(iphone.page)).join() === [mainId, 'viejo-c', 'viejo-d'].sort().join(), 'el iPhone, que estaba apagado, los borra al volver', 15000);
    await open(pc.page);
    await waitFor(() => pc.page.evaluate(() => window.GuioneroAccount.state() === 'synced'), 'Computadora: sincronizada', 15000);
    await new Promise(r => setTimeout(r, 2000));
    assert.ok(index()['viejo-a'].deleted && index()['viejo-b'].deleted, 'nadie los vuelve a subir');
    assert.deepEqual(await local(pc.page), [mainId, 'viejo-c', 'viejo-d'].sort(), 'no vuelven a la computadora');
    console.log('PASS Borrar varios: se van de la cuenta y de todos los dispositivos, y no vuelven');

    // Borrado en un dispositivo mientras está abierto en otro: allí se abre otro guion.
    await android.page.evaluate(async () => { const api = window.GuioneroProjectLibraryAPI; await api.saveNow(); await api.openProject('viejo-c'); });
    await waitFor(async () => (await activeOf(android.page)) === 'viejo-c', 'Android abre viejo-c');
    await new Promise(r => setTimeout(r, 1500));
    await remove(pc.page, ['viejo-c']);
    await waitFor(async () => (await activeOf(android.page)) !== 'viejo-c' && !(await local(android.page)).includes('viejo-c'), 'Android deja el guion borrado y abre otro', 15000);
    await new Promise(r => setTimeout(r, 2500));
    assert.ok(index()['viejo-c'].deleted && !db.get('users/uid-enma/docs/viejo-c'), 'Android no lo vuelve a subir');
    console.log('PASS Borrar uno que está abierto en otro dispositivo');

    // Si después de borrarlo se siguió escribiendo en otro dispositivo sin conexión, lo escrito no se pierde.
    db.pages.delete(android.page);
    await android.page.goto(ORIGIN + '/guionero-config.js');
    await remove(pc.page, ['viejo-d']);
    await waitFor(() => index()['viejo-d']?.deleted, 'viejo-d se borra de la cuenta');
    await android.context.addInitScript(() => { if (sessionStorage.getItem('sin_red')) window.GuioneroAccountTestBackend = { create() { throw new Error('sin red'); } }; });
    await android.page.evaluate(() => sessionStorage.setItem('sin_red', '1'));
    await open(android.page);
    assert.equal(await activeOf(android.page), 'viejo-d', 'Android tiene abierto viejo-d');
    await android.page.fill('#mainTitle', 'Seguí escribiendo');
    await android.page.evaluate(async () => { await window.GuioneroSaveProject(); sessionStorage.removeItem('sin_red'); });
    db.pages.add(android.page);
    await open(android.page);
    await waitFor(() => index()['viejo-d']?.title === 'Seguí escribiendo' && !!db.get('users/uid-enma/docs/viejo-d'), 'lo que se escribió después de borrarlo vuelve a la cuenta', 15000);
    await waitFor(async () => (await local(pc.page)).includes('viejo-d'), 'y a la computadora', 15000);

    // Borrar sin conexión: se borra de la cuenta al volver.
    await pc.context.addInitScript(() => { if (sessionStorage.getItem('sin_red')) window.GuioneroAccountTestBackend = { create() { throw new Error('sin red'); } }; });
    await pc.page.evaluate(() => sessionStorage.setItem('sin_red', '1'));
    await open(pc.page);
    await remove(pc.page, ['viejo-d']);
    await waitFor(async () => !(await local(pc.page)).includes('viejo-d'), 'sin conexión se borra de la computadora');
    assert.ok(index()['viejo-d'].hash, 'sin conexión la cuenta aún lo tiene');
    await pc.page.evaluate(() => sessionStorage.removeItem('sin_red'));
    await open(pc.page);
    await waitFor(() => index()['viejo-d']?.deleted, 'al volver la conexión se borra de la cuenta', 15000);
    await waitFor(async () => (await local(android.page)).join() === mainId && (await local(iphone.page)).join() === mainId, 'y de los otros dispositivos', 15000);
    assert.deepEqual(await local(pc.page), [mainId], 'no vuelve a la computadora');
    for (const d of [android, iphone]) await waitFor(async () => (await activeOf(d.page)) === mainId, d.label + ': queda abierto el guion que no se borró');
    console.log('PASS Borrar sin conexión, y escribir después de un borrado');

    // 7) Cambiar de cuenta en el mismo dispositivo no borra ni mezcla nada, y al volver está todo.
    for (const d of [iphone, android, pc]) {
      const page = d.page, tag = 'cambio-' + d.label.replace(/\W+/g, '').toLowerCase();
      const signOut = async () => {
        await page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
        await page.locator('#guioneroSettingsSignOutBtn').click();
        await page.locator('#gaccSignOutConfirmBtn').click();
        await waitFor(() => gateVisible(page), d.label + ': al cerrar sesión vuelve la pantalla de entrada');
        await open(page);
        assert.equal(await gateVisible(page), true, d.label + ': después de cerrar sesión, al volver a abrir se pide entrar');
      };
      const enter = async user => {
        await waitFor(() => page.locator('#gaccSignInBtn').isEnabled(), d.label + ': el botón de Google debe activarse');
        await page.evaluate(u => { window.__fakeNextUser = u; }, user);
        await page.locator('#gaccSignInBtn').click();
        await waitFor(() => page.evaluate(uid => window.GuioneroAccount?.user?.()?.uid === uid && window.GuioneroAccount.state() === 'synced', user.uid).catch(() => false), d.label + ': entra con ' + user.email, 20000);
        await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
      };
      const enma = { uid: 'uid-enma', email: 'enma@example.com', name: 'Enma' }, otra = { uid: 'uid-otra', email: 'otra@example.com', name: 'Otra' };
      const texts = () => page.evaluate(() => { const api = window.GuioneroProjectLibraryAPI; return Object.fromEntries(api.projectIds().map(id => [id, api.storedProject(id).title])); });

      await addScript(page, tag, 'Guion de ' + d.label);
      await open(page);
      await waitFor(() => index()[tag]?.hash, d.label + ': el guion nuevo se sube a la cuenta', 15000);
      // Uno que nunca llegó a la nube: solo existe en este dispositivo.
      await page.evaluate(() => localStorage.setItem('guionero_gdrive_settings_v1', JSON.stringify({ enabled: true, email: 'enma@example.com' })));
      await signOut();
      await addScript(page, tag + '-sin-subir', 'Sin subir');
      const before = await texts();
      const cloud = JSON.stringify(db.get('users/uid-enma'));

      await enter(otra);
      const seen = await texts();
      for (const id of Object.keys(before)) assert.ok(!(id in seen), d.label + ': la otra cuenta no ve los guiones de la primera');
      assert.equal(JSON.stringify(db.get('users/uid-enma')), cloud, d.label + ': la nube de la primera cuenta no se toca');
      for (const id of Object.keys(before)) assert.ok(!db.get('users/uid-otra/index/' + id), d.label + ': los guiones de una cuenta no se suben a otra');
      assert.ok(!(await page.evaluate(() => JSON.parse(localStorage.getItem('guionero_gdrive_settings_v1') || '{}').enabled)), d.label + ': la otra cuenta no hereda el Drive de la primera');
      await page.fill('#mainTitle', 'De la otra ' + tag);
      await waitFor(() => Object.values(db.get('users/uid-otra/index') || {}).some(e => e.title === 'De la otra ' + tag), d.label + ': la otra cuenta guarda lo suyo', 15000);

      for (const id of Object.keys(before)) assert.ok(!db.get('users/uid-otra/index/' + id), d.label + ': la otra cuenta solo guarda sus propios guiones');

      await signOut();
      await enter(enma);
      await waitFor(async () => { const now = await texts(); return Object.keys(before).every(id => now[id] === before[id]); }, d.label + ': al volver a la primera cuenta están todos sus guiones', 15000);
      await waitFor(() => index()[tag + '-sin-subir']?.hash, d.label + ': y el que faltaba por subir llega a la nube', 15000);
      assert.ok(!Object.values(await texts()).some(t => t.startsWith('De la otra')), d.label + ': sin guiones de la otra cuenta');
      assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('guionero_gdrive_settings_v1') || '{}').enabled), true, d.label + ': recupera su Drive');

      // Aunque el dispositivo pierda su copia (la borró una versión anterior o el navegador), se baja otra vez de la nube.
      await page.evaluate(async () => { const api = window.GuioneroProjectLibraryAPI; for (const id of api.projectIds()) await api.removeProject(id); });
      assert.equal((await local(page)).length, 1, d.label + ': solo queda el que está abierto');
      await open(page);
      await waitFor(async () => { const now = await texts(); return Object.keys(before).every(id => now[id] === before[id]); }, d.label + ': los guiones que faltan se bajan de la nube', 15000);
      console.log('PASS ' + d.label + ': cambiar de cuenta y volver conserva todos los guiones');
    }

    // 8) Si el dispositivo no puede guardar aparte los guiones, no se cambia de cuenta y no se toca nada.
    for (const d of [iphone, android]) {
      const page = d.page, titles = () => page.evaluate(() => { const api = window.GuioneroProjectLibraryAPI; return api.projectIds().map(id => api.storedProject(id).title).sort(); });
      await page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
      await page.locator('#guioneroSettingsSignOutBtn').click();
      await page.locator('#gaccSignOutConfirmBtn').click();
      await waitFor(() => gateVisible(page), d.label + ': sesión cerrada');
      const before = await titles(), cloud = JSON.stringify(db.root);
      await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put; let left = 1; // Guarda uno y falla en el segundo: a mitad del cambio.
        IDBObjectStore.prototype.put = function (value) { if (String(value?.id).includes('guardado|') && left-- <= 0) throw new DOMException('Sin espacio', 'QuotaExceededError'); return put.call(this, value); };
        window.__fakeNextUser = { uid: 'uid-tercera', email: 'tercera@example.com', name: 'Tercera' };
      });
      await waitFor(() => page.locator('#gaccSignInBtn').isEnabled(), d.label + ': el botón de Google debe activarse');
      await page.locator('#gaccSignInBtn').click();
      const dialog = page.locator('.gacc-dialog');
      await dialog.waitFor({ state: 'visible' });
      assert.match(await dialog.textContent(), /no los borra/, d.label + ': explica que los guiones siguen ahí');
      await dialog.getByRole('button', { name: 'Entendido' }).click();
      await waitFor(() => gateVisible(page), d.label + ': vuelve a la pantalla de entrada');
      await open(page);
      assert.deepEqual(await titles(), before, d.label + ': los guiones siguen todos en el dispositivo');
      assert.equal(JSON.stringify(db.root), cloud, d.label + ': la nube no se toca');
      await signIn(d);
      assert.deepEqual(await titles(), before, d.label + ': y al volver a la cuenta están todos');
      console.log('PASS ' + d.label + ': sin espacio para cambiar de cuenta, no se pierde nada');
    }
    // La bienvenida: sale en una cuenta nueva y no en el otro dispositivo de quien ya tiene guiones.
    {
      const fresh = new FakeDb(), human = async (type, label, options) => {
        const d = await newDevice(type, fresh, label, options); devicesOpen.push(d);
        await d.context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
        await open(d.page); await signIn(d); return d;
      };
      const first = await human(chromium, 'Cuenta nueva', { viewport: { width: 1366, height: 700 } });
      await first.page.locator('.gw-overlay').waitFor({ state: 'visible', timeout: 10000 });
      for (let i = 0; i < 3; i++) await first.page.locator('.gw-next').click();
      await first.page.fill('.gw-name', 'Desde la bienvenida'); await first.page.locator('.gw-next').click();
      await waitFor(() => JSON.stringify(fresh.root).includes('Desde la bienvenida'), 'el primer guion debe llegar a la cuenta');
      const second = await human(webkit, 'Su teléfono', devices['iPhone 13']);
      await waitFor(async () => (await second.page.inputValue('#mainTitle')) === 'Desde la bienvenida', 'el teléfono abre el guion de la cuenta');
      await second.page.waitForTimeout(2500);
      assert.equal(await second.page.locator('.gw-overlay').count(), 0, 'quien ya tiene guiones no ve la bienvenida en su otro dispositivo');
      console.log('PASS La bienvenida: solo en una cuenta nueva');
    }
  } finally {
    for (const d of devicesOpen) await d.browser.close().catch(() => {});
    server.close();
  }
}

run().then(() => console.log('Pruebas de cuenta y sincronización: todas pasan.'), err => { console.error(err); process.exitCode = 1; });
