'use strict';
// Dos pestañas no mezclan guiones, «Descartar cambios» descarta (también en la cuenta) y Ctrl+Z deshace
// lo escrito, lo pegado y lo borrado. Escritorio (Chromium y WebKit) y teléfono.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4197;
const ORIGIN = 'http://127.0.0.1:' + PORT;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data);
  });
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Cuenta simulada: la base de datos vive en Node y la comparten las pestañas.
function fakeAccount(context) {
  const db = {};
  const keys = p => String(p).split('/').filter(Boolean);
  const get = p => keys(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), db) ?? null;
  const update = (base, patch) => { for (const [k, v] of Object.entries(patch)) { const ks = keys(base + '/' + k); let n = db; for (const x of ks.slice(0, -1)) n = n[x] = n[x] || {}; if (v === null) delete n[ks.at(-1)]; else n[ks.at(-1)] = v; } };
  return Promise.all([
    context.exposeFunction('__dbGet', p => get(p)), context.exposeFunction('__dbUpdate', update),
    context.addInitScript(() => {
      window.GUIONERO_CONFIG = { signInHosts: ['127.0.0.1'], accountPushIdleMs: 200 };
      const user = { uid: 'u', email: 'enma@example.com', name: 'Enma' };
      localStorage.setItem('guionero_account_owner_v1', JSON.stringify({ uid: user.uid, email: user.email }));
      window.GuioneroAccountTestBackend = { create: () => ({
        onAuth(cb) { setTimeout(() => cb(user), 20); }, async signIn() {}, async signOut() {},
        get: p => window.__dbGet(p), update: (p, x) => window.__dbUpdate(p, x),
        onValue(p, cb) { window.__dbGet(p).then(cb); return () => {}; }, onConnected(cb) { cb(true); return () => {}; }
      }) };
    })
  ]).then(() => () => Object.fromEntries(Object.values(get('users/u/docs') || {}).map(d => { const o = JSON.parse(d.json); return [o.title, o.localState.blocks.map(b => b.text).join('|')]; })));
}

const ready = page => page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !!window.GuioneroScriptUndo).then(() => page.evaluate(() => window.GuioneroProjectLibraryAPI.ready()));
async function openPage(context) {
  const page = await context.newPage();
  page.on('pageerror', err => { console.error('pageerror:', err.message); process.exitCode = 1; });
  await page.goto(ORIGIN + '/', { waitUntil: 'domcontentloaded' }).catch(err => { if (!/interrupted|ERR_ABORTED/i.test(err.message)) throw err; });
  await ready(page);
  return page;
}
const text = page => page.evaluate(() => [...document.querySelectorAll('#script > .script-line')].map(l => l.dataset.type + ':' + l.innerText.replace(/\u00a0/g, ' ').trim()).join('|'));
const library = page => page.evaluate(() => Object.fromEntries(window.GuioneroProjectLibraryAPI.projectIds().map(id => { const p = window.GuioneroProjectLibraryAPI.storedProject(id); return [p.title, p.localState.blocks.map(b => b.text).join('|')]; })));
async function type(page, value) {
  await page.locator('#script .script-line').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(value, { delay: 12 });
}
async function newScript(page) {
  await page.evaluate(() => document.getElementById('newScriptBtn').click());
  await page.getByRole('button', { name: 'Sí, crear nuevo' }).click();
  await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Mi guion para YouTube' && !window.GuioneroProjectLibraryAPI.isBusy());
  await sleep(300);
}
async function twoScripts(page) {
  await page.fill('#mainTitle', 'A'); await type(page, 'TEXTO DE A');
  await page.evaluate(() => window.GuioneroSaveProject()); await sleep(400);
  const a = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
  await newScript(page);
  await page.fill('#mainTitle', 'B'); await type(page, 'TEXTO DE B');
  await page.evaluate(() => window.GuioneroSaveProject()); await sleep(600);
  return a;
}

async function tabs(browserType, options, label) {
  const browser = await browserType.launch();
  try {
    const context = await browser.newContext(options);
    const cloud = await fakeAccount(context);
    const one = await openPage(context);
    const idA = await twoScripts(one);
    await type(one, ' SIN GUARDAR');
    const two = await openPage(context);
    await one.waitForURL(/otra-pestana\.html$/);
    assert.ok((await text(two)).toUpperCase().includes('TEXTO DE B SIN GUARDAR'), label + ': la pestaña nueva abre lo último que se escribió: ' + await text(two));
    assert.ok(await one.getByRole('button', { name: 'Usar Guionero aquí' }).isVisible(), label + ': la pestaña anterior queda en pausa');

    await two.evaluate(id => window.GuioneroProjectLibraryAPI.openProject(id), idA);
    const keep = two.getByRole('button', { name: 'Guardar y continuar' });
    if (await keep.isVisible().catch(() => false)) await keep.click();
    await two.waitForFunction(() => document.getElementById('mainTitle').value === 'A');
    await type(two, ' MAS A');
    await sleep(900);

    // Volver a la primera: la segunda guarda y cede; cada guion conserva su texto.
    await one.getByRole('button', { name: 'Usar Guionero aquí' }).click();
    await one.waitForURL(ORIGIN + '/');
    await ready(one);
    await two.waitForURL(/otra-pestana\.html$/);
    const lib = await library(one);
    assert.deepEqual(Object.keys(lib).sort(), ['A', 'B'], label + ': siguen los dos guiones: ' + JSON.stringify(lib));
    assert.equal(lib.A.toUpperCase(), 'TEXTO DE A MAS A', label + ': A conserva su texto');
    assert.equal(lib.B.toUpperCase(), 'TEXTO DE B SIN GUARDAR', label + ': B conserva su texto');
    await sleep(900);
    const inCloud = await cloud();
    assert.equal(inCloud.A?.toUpperCase(), 'TEXTO DE A MAS A', label + ': A bien en la cuenta: ' + JSON.stringify(inCloud));
    assert.equal(inCloud.B?.toUpperCase(), 'TEXTO DE B SIN GUARDAR', label + ': B bien en la cuenta');

    // Una pestaña dormida que ya no tiene el turno no guarda nada al despertar.
    await one.evaluate(() => { localStorage.setItem('guionero_tab_owner_v1', 'tab-otra'); window.dispatchEvent(new Event('focus')); });
    await one.waitForURL(/otra-pestana\.html$/);
    // Recargar y quedarse sin la otra pestaña no deja a nadie fuera.
    await one.evaluate(() => localStorage.setItem('guionero_tab_owner_v1', 'tab-que-se-cerro'));
    await two.close();
    await one.goto(ORIGIN + '/').catch(() => {});
    await ready(one);
    await one.reload(); await ready(one);
    assert.equal(new URL(one.url()).pathname, '/', label + ': recargar no pone en pausa la única pestaña');
    console.log('PASS ' + label + ': dos pestañas no mezclan guiones');
  } finally { await browser.close(); }
}

async function discard(browserType, options, label) {
  const browser = await browserType.launch();
  try {
    const context = await browser.newContext(options);
    const cloud = await fakeAccount(context);
    const page = await openPage(context);
    const idA = await twoScripts(page);
    await type(page, ' NO LO QUIERO');
    await sleep(900);
    assert.ok((await cloud()).B.toUpperCase().includes('NO LO QUIERO'), label + ': la cuenta sube mientras se escribe');
    page.evaluate(id => window.GuioneroProjectLibraryAPI.openProject(id), idA).catch(() => {});
    await page.getByRole('button', { name: 'Descartar cambios' }).click();
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'A' && !window.GuioneroProjectLibraryAPI.isBusy());
    await sleep(900);
    assert.equal((await library(page)).B.toUpperCase(), 'TEXTO DE B', label + ': lo descartado no queda en la biblioteca');
    assert.equal((await cloud()).B.toUpperCase(), 'TEXTO DE B', label + ': lo descartado tampoco queda en la cuenta');

    // «Guardar y continuar» sí guarda.
    await type(page, ' SI LO QUIERO');
    page.evaluate(() => { const api = window.GuioneroProjectLibraryAPI; return api.openProject(api.projectIds().find(id => id !== api.activeId())); }).catch(() => {});
    await page.getByRole('button', { name: 'Guardar y continuar' }).click();
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'B' && !window.GuioneroProjectLibraryAPI.isBusy());
    assert.equal((await library(page)).A.toUpperCase(), 'TEXTO DE A SI LO QUIERO', label + ': guardar sigue guardando');
    console.log('PASS ' + label + ': «Descartar cambios» descarta y «Guardar y continuar» guarda');
  } finally { await browser.close(); }
}

const PASTED = 'INT. SALA - NOCHE\n\nAna entra y mira.\n\nANA\n(nerviosa)\n¿Hay alguien?\n\nEXT. CALLE - DÍA\n\nAna corre.';
async function undo(browserType, options, label) {
  const browser = await browserType.launch();
  try {
    const context = await browser.newContext(options);
    const page = await openPage(context);
    const z = () => page.keyboard.press('ControlOrMeta+z'), y = () => page.keyboard.press('ControlOrMeta+Shift+z');
    const paste = value => page.evaluate(v => { const d = new DataTransfer(); d.setData('text/plain', v); document.getElementById('script').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, value);
    const start = await text(page);
    await type(page, 'HOLA MUNDO');
    await sleep(300);
    const typed = await text(page);
    await z(); assert.match(await text(page), /:HOLA$/i, label + ': se deshace por palabras');
    await z(); assert.equal(await text(page), start, label + ': se vuelve al principio');
    await z(); assert.equal(await text(page), start, label + ': sin más que deshacer, no pasa nada');
    await y(); await y(); assert.equal(await text(page), typed, label + ': rehacer');

    await page.keyboard.press('Enter');
    await page.keyboard.type('Ana espera', { delay: 12 });
    const before = await text(page);
    await page.keyboard.press('Enter');
    const blank = await text(page);
    await paste(PASTED);
    const pasted = await text(page);
    assert.ok(pasted.split('|').length > blank.split('|').length + 4, label + ': el guion se pega: ' + pasted);
    await z(); assert.equal(await text(page), blank, label + ': Ctrl+Z quita todo lo pegado de una vez');
    await y(); assert.equal(await text(page), pasted, label + ': rehacer lo pega entero');
    await z(); await z(); assert.equal((await text(page)).replace('espera.', 'espera'), before, label + ': deshace también el Enter');
    await y(); await y();

    // Borrar todo se recupera, y lo recuperado queda guardado.
    await page.locator('#script .script-line').last().click();
    await page.keyboard.press('ControlOrMeta+a'); await page.keyboard.press('Delete');
    await sleep(200);
    assert.ok((await text(page)).length < 40, label + ': se borra todo');
    await z(); assert.equal(await text(page), pasted, label + ': borrar todo se deshace de una vez');
    await page.keyboard.type('!');
    assert.notEqual(await text(page), pasted, label + ': se puede seguir escribiendo');
    await z(); assert.equal(await text(page), pasted);

    // Cambio de tipo de línea.
    await page.evaluate(() => { const l = document.querySelectorAll('#script > .script-line'); const r = document.createRange(); r.selectNodeContents(l[l.length - 1]); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); window.GuioneroApplyScriptElementType('DIALOGUE'); });
    assert.match(await text(page), /DIALOGUE:Ana corre\.$/, label);
    await z(); assert.equal(await text(page), pasted, label + ': se deshace el cambio de tipo');

    await page.evaluate(() => window.GuioneroSaveProject()); await sleep(500);
    await page.reload(); await ready(page);
    assert.equal(await text(page), pasted, label + ': lo recuperado sigue ahí al recargar');

    // Al cambiar de guion no se puede deshacer hacia el anterior.
    await type(page, ' X'); await newScript(page);
    const fresh = await text(page);
    await page.locator('#script .script-line').last().click(); await z();
    assert.equal(await text(page), fresh, label + ': el historial es de cada guion');
    console.log('PASS ' + label + ': deshacer y rehacer');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const desktop = { viewport: { width: 1366, height: 800 } };
  try {
    for (const [type_, options, label] of [[chromium, desktop, 'Escritorio'], [webkit, desktop, 'Escritorio Safari']]) {
      await tabs(type_, options, label); await discard(type_, options, label); await undo(type_, options, label);
    }
    await tabs(chromium, { ...devices['Pixel 7'] }, 'Android');
    await tabs(webkit, { ...devices['iPhone 13'] }, 'iPhone 13');
  } finally { server.close(); }
})().then(() => console.log('Pestañas, descartar y deshacer: todo pasa.'), err => { console.error(err); process.exit(1); });
