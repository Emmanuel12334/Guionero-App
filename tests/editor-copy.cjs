'use strict';

// «Copia para el editor» en Guionero: el botón está junto a Google Drive, abre una ventana que cabe en el
// teléfono, descarga (o comparte) un .html con el guion abierto y su lista de edición.
// Cubre escritorio (Chromium), Android (Pixel 7, Chromium) e iPhone (WebKit, con la hoja de compartir simulada).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const PORT = 4183;
const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  });
});

const blocks = [
  { type:'SCENE', text:'INT. ESTUDIO - DÍA', html:'INT. ESTUDIO - DÍA' },
  { type:'ACTION', text:'Enma enciende la luz del aro.', html:'Enma enciende la luz del <strong>aro</strong>.' },
  { type:'CHARACTER', text:'ENMA', html:'ENMA' },
  { type:'DIALOGUE', text:'Hoy les enseño mi tenis en Blender.', html:'Hoy les enseño mi tenis en Blender.' },
  { type:'SCENE', text:'EXT. PARQUE - TARDE', html:'EXT. PARQUE - TARDE' },
  { type:'ACTION', text:'Plano detalle del tenis en el césped.', html:'Plano detalle del tenis en el césped.' }
];

async function boot(browser, options, label, { fakeShare = false, markDone = false } = {}) {
  const context = await browser.newContext({ ...options, acceptDownloads:true });
  if (fakeShare) {
    await context.addInitScript(() => {
      window.__shared = [];
      Object.defineProperty(navigator, 'canShare', { configurable:true, value: data => !!(data && data.files && data.files.length) });
      Object.defineProperty(navigator, 'share', { configurable:true, value: async data => {
        const file = data.files[0];
        window.__shared.push({ name:file.name, type:file.type, text: await file.text() });
      } });
    });
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroEditorCopy && !!document.getElementById('editorCopyBtn') &&
    window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const id = 'editor-copy-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await page.evaluate(({ id, blocks }) => {
    const model = window.GuioneroStudio.exportState();
    model.pages = [{ id, created:Date.now(), enabled:true, blocks }];
    model.pageIds = [id];
    model.connections = [{ id:'editor-copy-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
    model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
    model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
    model.viewerManuallyDisconnected = false;
    window.GuioneroStudio.importState(model, { notifyCloud:false });
    document.getElementById('tabScript').click();
    const title = document.getElementById('mainTitle');
    title.value = 'Mi tenis en Blender'; title.dispatchEvent(new Event('input', { bubbles:true }));
  }, { id, blocks });
  await page.waitForFunction(count => document.querySelectorAll('#script > .script-line').length === count, blocks.length);
  await page.waitForFunction(() => !!window.GuioneroEditList && window.GuioneroEditList.getItems().length === 2, null, { timeout:8000 });
  if (markDone) await page.evaluate(() => { const list = window.GuioneroEditList; list.setDone(list.getItems()[1].key, true); });
  return { context, page, errors };
}

function checkCopy(text, label, { done = false } = {}) {
  assert.match(text, /^<!DOCTYPE html>/, label + ': es una página');
  assert.ok(!/<script/i.test(text), label + ': sin scripts');
  assert.ok(text.includes('<h1>Mi tenis en Blender</h1>'), label + ': lleva el título');
  assert.ok(text.includes('<a href="#escena-2">EXT. PARQUE - TARDE</a>'), label + ': índice de escenas');
  assert.ok(text.includes('<span class="tag">A1</span>Enma enciende la luz del aro.'), label + ': acción numerada en el guion');
  assert.ok(text.includes('<p class="l dialogue">Hoy les enseño mi tenis en Blender.</p>'), label + ': lo que se dice');
  assert.ok(text.includes('href="#a1">A1</a><span class="txt">Enma enciende la luz del aro.<span class="note">'), label + ': la lista de edición de Guionero, con lo que se dice después');
  assert.ok(text.includes('ENMA dice: «Hoy les enseño mi tenis en Blender.»</span></span>'), label + ': la nota dice qué se dice después');
  const a2 = '<a class="num" href="#a2">A2</a><span class="txt">Plano detalle del tenis en el césped.';
  assert.ok(text.includes(a2), label + ': segunda acción en la lista');
  assert.equal(text.includes('<li class="done"><span class="box" aria-hidden="true"></span>' + a2), done, label + (done ? ': la acción hecha sale marcada' : ': nada marcado como hecho'));
}

async function openDialog(page, phone) {
  if (phone) {
    await page.locator('#mobileMenuBtn').tap();
    await page.locator('[data-gp-tab="herramientas"]').tap();
    const btn = page.locator('#editorCopyBtn');
    await btn.waitFor({ state:'visible', timeout:8000 });
    const box = await btn.boundingBox();
    assert.ok(box.height >= 40, 'El botón se puede tocar en el teléfono: ' + JSON.stringify(box));
    await btn.tap();
  } else {
    if (await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, 'herramientas')) await page.locator('[data-gp-tab="herramientas"]').click(); // En computadora, tocar la sección abierta la pliega.
    const btn = page.locator('#editorCopyBtn');
    await btn.waitFor({ state:'visible', timeout:8000 });
    await btn.click();
  }
  await page.locator('.editor-copy-dialog').waitFor({ state:'visible' });
  const fit = await page.evaluate(() => { const r = document.querySelector('.editor-copy-dialog').getBoundingClientRect(); return { left:r.left, right:r.right, bottom:r.bottom, width:innerWidth, height:innerHeight }; });
  assert.ok(fit.left >= 0 && fit.right <= fit.width + 1 && fit.bottom <= fit.height + 1, 'La ventana cabe en la pantalla: ' + JSON.stringify(fit));
}

async function downloadRun(browser, options, label, phone, extra = {}) {
  const { context, page, errors } = await boot(browser, options, label, extra);
  try {
    await openDialog(page, phone);
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout:10000 }),
      phone ? page.locator('#editorCopyDownload').tap() : page.locator('#editorCopyDownload').click()
    ]);
    assert.equal(download.suggestedFilename(), 'Mi tenis en Blender - para el editor.html', label + ': nombre del archivo');
    const file = await download.path();
    checkCopy(fs.readFileSync(file, 'utf8'), label, { done: !!extra.markDone });
    assert.equal(await page.locator('.editor-copy-overlay').count(), 0, label + ': la ventana se cierra');
    assert.deepEqual(errors, [], label + ': sin errores JavaScript');
    console.log('PASS ' + label + ' · descargar copia para el editor');
  } finally { await context.close(); }
}

async function shareRun(browser, options, label) {
  const { context, page, errors } = await boot(browser, options, label, { fakeShare:true });
  try {
    await openDialog(page, true);
    await page.locator('#editorCopyShare').tap();
    await page.waitForFunction(() => window.__shared.length === 1, null, { timeout:8000 });
    const shared = await page.evaluate(() => window.__shared[0]);
    assert.equal(shared.name, 'Mi tenis en Blender - para el editor.html', label + ': nombre del archivo compartido');
    assert.equal(shared.type, 'text/html', label + ': tipo del archivo');
    checkCopy(shared.text, label);
    assert.deepEqual(errors, [], label + ': sin errores JavaScript');
    console.log('PASS ' + label + ' · compartir copia para el editor');
  } finally { await context.close(); }
}

(async () => {
  const watchdog = setTimeout(() => { console.error('ERROR: la prueba de copia para el editor tardó más de 4 minutos.'); process.exit(1); }, 4 * 60 * 1000);
  watchdog.unref();
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  const safari = await webkit.launch({ headless:true });
  try {
    await downloadRun(chrome, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, 'Desktop Chromium', false);
    await downloadRun(chrome, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, 'Desktop Chromium con acción hecha', false, { markDone:true });
    await downloadRun(chrome, devices['Pixel 7'], 'Android Pixel 7 emulation', true);
    await shareRun(safari, devices['iPhone 13'], 'iPhone 13 WebKit');
  } finally {
    await chrome.close();
    await safari.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
