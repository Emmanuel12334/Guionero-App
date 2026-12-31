'use strict';

// Teleprompter y lista de grabación y edición: están en el menú y se quitan en Configuración,
// la lista junta sola las acciones (y se actualiza al escribir), se marca, se descarga como .txt,
// y el teleprompter muestra solo lo que se dice y se desplaza solo.
// Escritorio (Chromium), Android (Pixel 7), iPhone 13 y iPhone SE (WebKit).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const PORT = 4187;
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
  { type:'INTRO', text:'INTRO, a cámara' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'DIALOGUE', text:'Hola a todos, bienvenidos otra vez al canal.' },
  { type:'SCENE', text:'INT. COCINA - DÍA' },
  { type:'ACTION', text:'Zoom dramático a la taza.' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'PARENTHETICAL', text:'(serio)' },
  { type:'DIALOGUE', text:'Esto no es un juego, esto es café.' },
  { type:'ACTION', text:'Efecto de trueno y corte rápido.' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'DIALOGUE', text:'Y ahora viene lo mejor de todo el video, así que quédate hasta el final.' },
  { type:'DIALOGUE', text:'Primero, el agua tiene que estar caliente pero no hirviendo.' },
  { type:'DIALOGUE', text:'Segundo, el café recién molido cambia todo.' },
  { type:'DIALOGUE', text:'Tercero, paciencia.' }
];
const ACTIONS = ['Zoom dramático a la taza.', 'Efecto de trueno y corte rápido.'];

async function boot(browser, options, label) {
  const context = await browser.newContext({ ...options, acceptDownloads:true });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroEditList && !!document.getElementById('script') &&
    window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const id = 'prod-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await page.evaluate(({ id, blocks }) => {
    const model = window.GuioneroStudio.exportState();
    model.pages = [{ id, created:Date.now(), enabled:true, blocks:blocks.map(b => ({ ...b, html:b.text })) }];
    model.pageIds = [id];
    model.connections = [{ id:'prod-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
    model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
    model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
    model.viewerManuallyDisconnected = false;
    window.GuioneroStudio.importState(model, { notifyCloud:false });
    document.getElementById('tabScript').click();
  }, { id, blocks });
  await page.waitForFunction(count => document.querySelectorAll('#script > .script-line').length === count, blocks.length);
  return { context, page, errors };
}

async function run(browser, options, label) {
  const mobile = !!options.hasTouch;
  const { context, page, errors } = await boot(browser, options, label);
  const act = locator => mobile ? locator.tap() : locator.click();
  const openMenu = async (section = 'herramientas') => {
    await openDrawer();
    if (await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, section)) await act(page.locator('[data-gp-tab="' + section + '"]')); // En computadora, tocar la sección abierta la pliega.
  };
  const openDrawer = async () => {
    if (!mobile) return;
    const open = await page.locator('#sidebar').evaluate(el => el.classList.contains('open'));
    if (!open) await page.locator('#mobileMenuBtn').tap();
    await page.waitForFunction(() => document.getElementById('sidebar').classList.contains('open'));
  };
  try {
    // Encendidas desde el principio: los dos botones están en el menú.
    await page.waitForSelector('#guioneroManagementActions', { state:'attached', timeout:10000 });
    await page.waitForSelector('#guioneroProductionActions', { state:'attached', timeout:10000 });
    await openMenu();
    assert.equal(await page.locator('#guioneroTeleprompterBtn').isVisible(), true, label + ': el teleprompter está a mano');
    assert.equal(await page.locator('#guioneroEditListBtn').isVisible(), true, label + ': la lista está a mano');

    // Quitarlas y volver a ponerlas en Configuración.
    await openMenu('cuenta');
    await act(page.locator('#guioneroSettingsBtn'));
    await page.locator('#guioneroSettingsModal').waitFor({ state:'visible', timeout:8000 });
    const section = page.locator('#guioneroProductionSettings');
    await section.waitFor({ state:'visible', timeout:5000 });
    assert.match(await section.innerText(), /Herramientas de grabación/);
    assert.match(await section.innerText(), /Modo teleprompter/);
    assert.match(await section.innerText(), /Lista de grabación y edición/);
    await section.scrollIntoViewIfNeeded();
    await act(page.locator('#prefTeleprompterEnabled'));
    await act(page.locator('#prefEditListEnabled'));
    assert.deepEqual(await page.evaluate(() => window.GuioneroProduction.getSettings()), { teleprompter:false, editList:false });
    assert.equal(await page.evaluate(() => document.getElementById('guioneroProductionActions').hidden), true, label + ': se quitan del menú');
    await act(page.locator('#prefTeleprompterEnabled'));
    await act(page.locator('#prefEditListEnabled'));
    assert.equal(await page.locator('#prefTeleprompterEnabled').isChecked(), true, label + ': casilla del teleprompter marcada');
    assert.equal(await page.locator('#prefEditListEnabled').isChecked(), true, label + ': casilla de la lista marcada');
    assert.deepEqual(await page.evaluate(() => window.GuioneroProduction.getSettings()), { teleprompter:true, editList:true });
    await act(page.locator('#guioneroSettingsClose'));
    await page.locator('#guioneroSettingsModal').waitFor({ state:'hidden', timeout:5000 });

    // Lista de grabación y edición.
    await openMenu();
    const listBtn = page.locator('#guioneroEditListBtn');
    assert.equal(await listBtn.isVisible(), true, label + ': el botón de la lista aparece en el menú');
    assert.equal(await page.locator('#guioneroTeleprompterBtn').isVisible(), true, label + ': el botón del teleprompter aparece en el menú');
    await act(listBtn);
    const modal = page.locator('#guioneroEditListModal');
    await modal.waitFor({ state:'visible', timeout:5000 });
    if (mobile) assert.equal(await page.locator('#sidebar').evaluate(el => el.classList.contains('open')), false, label + ': el menú se cierra al abrir la lista');
    const texts = await page.locator('#guioneroEditListModal .guionero-edit-text').allInnerTexts();
    assert.deepEqual(texts, ACTIONS, label + ': la lista tiene las acciones en orden');
    assert.match(await page.locator('#guioneroEditListModal .guionero-edit-section h3').first().innerText(), /COCINA/i);
    assert.match(await page.locator('#guioneroEditListModal .guionero-edit-next').first().innerText(), /ENMA dice: «Esto no es un juego, esto es café\.»/);

    // Marcar una acción como hecha (se guarda).
    await act(page.locator('#guioneroEditListModal input[data-edit-key]').first());
    assert.equal(await page.locator('#guioneroEditListModal .guionero-edit-item').first().evaluate(el => el.classList.contains('done')), true);
    assert.equal(await page.evaluate(() => window.GuioneroEditList.getItems()[0].done), true, label + ': la marca se guarda');

    // Se llena sola: una acción nueva escrita en Script aparece sin cerrar la lista.
    await page.evaluate(() => {
      const script = document.getElementById('script');
      const last = [...script.querySelectorAll(':scope > .script-line')].pop();
      const line = last.cloneNode(false);
      line.dataset.type = 'ACTION';
      line.textContent = 'Plano final con el logo.';
      script.appendChild(line);
      script.dispatchEvent(new Event('input', { bubbles:true }));
    });
    await page.waitForFunction(() => document.querySelectorAll('#guioneroEditListModal .guionero-edit-text').length === 3, null, { timeout:5000 });
    assert.equal((await page.locator('#guioneroEditListModal .guionero-edit-text').allInnerTexts())[2], 'Plano final con el logo.');

    // La API para otras partes de Guionero.
    const api = await page.evaluate(() => ({
      items: window.GuioneroEditList.getItems().map(i => i.text),
      sections: window.GuioneroEditList.getSections().length,
      enabled: window.GuioneroEditList.isEnabled(),
      fromBlocks: window.GuioneroEditList.fromBlocks([{ type:'ACTION', text:'Uno' }, { type:'DIALOGUE', text:'Dos' }]).map(i => i.text)
    }));
    assert.deepEqual(api, { items:[...ACTIONS, 'Plano final con el logo.'], sections:1, enabled:true, fromBlocks:['Uno'] });

    // Descargar como .txt.
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout:10000 }),
      act(page.locator('#guioneroEditListDownload'))
    ]);
    // WebKit cambia los espacios del nombre por guiones bajos.
    assert.match(download.suggestedFilename(), /lista[ _]de[ _]edicion\.txt$/);
    const file = await download.path();
    const content = fs.readFileSync(file, 'utf8').replace(/^\ufeff/, '');
    assert.match(content, /^GUIONERO · LISTA DE GRABACIÓN Y EDICIÓN/);
    assert.match(content, /3 acciones/);
    assert.match(content, /\[x\] 1\. Zoom dramático a la taza\./);
    assert.match(content, /\[ \] 2\. Efecto de trueno y corte rápido\./);
    assert.match(await page.locator('#guioneroEditListStatus').innerText(), /Descargado/);

    // Cabe en la pantalla.
    const fits = await page.evaluate(() => {
      const r = document.querySelector('#guioneroEditListModal .guionero-dialog').getBoundingClientRect();
      const b = document.getElementById('guioneroEditListDownload').getBoundingClientRect();
      return r.left >= -1 && r.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1;
    });
    assert.ok(fits, label + ': la lista y su botón de descarga caben en la pantalla');
    await act(page.locator('#guioneroEditListClose'));
    await modal.waitFor({ state:'hidden', timeout:5000 });

    // Teleprompter.
    await openMenu();
    await act(page.locator('#guioneroTeleprompterBtn'));
    const tp = page.locator('#guioneroTeleprompter');
    await tp.waitFor({ state:'visible', timeout:5000 });
    const tpText = await page.locator('#guioneroTeleprompterText').innerText();
    assert.match(tpText, /Hola a todos, bienvenidos otra vez al canal\./);
    assert.match(tpText, /Esto no es un juego, esto es café\./);
    assert.ok(!tpText.includes('Zoom dramático'), label + ': el teleprompter no muestra las acciones');
    assert.ok(!tpText.includes('Plano final'), label + ': el teleprompter no muestra las acciones nuevas');
    const size = await page.locator('#guioneroTeleprompterText').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    assert.ok(size >= 30, label + ': letra grande (' + size + 'px)');
    const barFits = await page.evaluate(() => [...document.querySelectorAll('#guioneroTeleprompterBar button')]
      .every(b => { const r = b.getBoundingClientRect(); return r.width >= 40 && r.height >= 40 && r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
    assert.ok(barFits, label + ': los botones del teleprompter caben y se pueden tocar');

    await act(page.locator('#gtpPlay'));
    await page.waitForFunction(() => window.GuioneroTeleprompter.isPlaying(), null, { timeout:5000 });
    const start = await page.locator('#guioneroTeleprompterScroll').evaluate(el => el.scrollTop);
    await page.waitForTimeout(1200);
    const moved = await page.locator('#guioneroTeleprompterScroll').evaluate(el => el.scrollTop);
    assert.ok(moved - start > 15, label + ': el texto sube solo (' + start + ' → ' + moved + ')');
    await act(page.locator('#gtpPlay'));
    assert.equal(await page.evaluate(() => window.GuioneroTeleprompter.isPlaying()), false, label + ': se pausa');
    await act(page.locator('#gtpFaster'));
    assert.match(await page.locator('#gtpSpeed').innerText(), /Velocidad 5/);
    await act(page.locator('#gtpMirror'));
    assert.equal(await page.locator('#guioneroTeleprompterText').evaluate(el => el.classList.contains('mirror')), true, label + ': modo espejo');
    await act(page.locator('#gtpClose'));
    await tp.waitFor({ state:'hidden', timeout:5000 });

    // Apagar el teleprompter: desaparece del menú y la lista sigue.
    await openMenu();
    await openMenu('cuenta');
    await act(page.locator('#guioneroSettingsBtn'));
    await page.locator('#guioneroSettingsModal').waitFor({ state:'visible', timeout:8000 });
    await page.locator('#prefTeleprompterEnabled').scrollIntoViewIfNeeded();
    await act(page.locator('#prefTeleprompterEnabled'));
    await act(page.locator('#guioneroSettingsClose'));
    await openMenu();
    assert.equal(await page.locator('#guioneroTeleprompterBtn').isVisible(), false, label + ': apagado, el teleprompter no está en el menú');
    assert.equal(await page.locator('#guioneroEditListBtn').isVisible(), true, label + ': la lista sigue en el menú');

    // Se recuerda después de recargar.
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroProduction && !!document.getElementById('guioneroProductionActions'), null, { timeout:20000 });
    assert.deepEqual(await page.evaluate(() => window.GuioneroProduction.getSettings()), { teleprompter:false, editList:true }, label + ': los ajustes se recuerdan');

    assert.deepEqual(errors, [], label + ': no debe haber errores JavaScript');
    console.log('PASS production tools ' + label);
  } finally {
    await context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  const safari = await webkit.launch({ headless:true });
  try {
    await run(chrome, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, 'Desktop Chromium');
    await run(chrome, devices['Pixel 7'], 'Android Pixel 7 emulation');
    await run(safari, devices['iPhone 13'], 'iPhone 13 WebKit');
    await run(safari, devices['iPhone SE'], 'iPhone SE WebKit');
  } finally {
    await chrome.close();
    await safari.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
