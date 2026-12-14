'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

async function seedScriptPage(page, id) {
  const raw = await page.evaluate(() => window.GuioneroStudio.exportState());
  raw.pages = [{
    id, created: Date.now(), enabled: true,
    blocks: [
      { type: 'CHARACTER', text: 'ENMANUEL', html: 'ENMANUEL' },
      { type: 'ACTION', text: '', html: '' }
    ]
  }];
  raw.pageIds = [id];
  raw.connections = [{ id: 'flow-to-viewer', type: 'write', fromNode: id, fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' }];
  raw.images = [];
  raw.utilityNodes = [];
  raw.backgrounds = [];
  raw.orphanConnections = [];
  raw.positions = { [id]: { x: 80, y: 100 }, viewer: { x: 520, y: 100 } };
  raw.camera = { zoom: .8, pan: { x: 55, y: 50 } };
  raw.viewerManuallyDisconnected = false;
  await page.evaluate(model => window.GuioneroStudio.importState(model, { notifyCloud: false }), raw);
}

async function testParenthetical(page, label) {
  await seedScriptPage(page, 'parenthetical-' + label);
  await page.locator('#tabScript').click();
  const line = page.locator('#script .script-line').last();
  await line.click();
  await page.keyboard.press('Tab');
  await page.locator('#picker [data-pick="PARENTHETICAL"]').click();
  const parenthetical = page.locator('#script .script-line[data-type="PARENTHETICAL"]').last();
  await page.keyboard.type('tembloroso');
  // The tool starts with (), so a manually typed closing bracket must only move the caret.
  await page.keyboard.press(')');
  assert.equal(await parenthetical.textContent(), '(tembloroso)', label + ': no debe duplicar el paréntesis de cierre');
  await page.keyboard.press('Enter');
  const result = await parenthetical.evaluate(el => ({
    text: el.textContent,
    type: el.dataset.type,
    nextText: el.nextElementSibling?.textContent ?? null,
    nextType: el.nextElementSibling?.dataset.type ?? null,
    whiteSpace: getComputedStyle(el).whiteSpace,
    overflowWrap: getComputedStyle(el).overflowWrap,
    textAlign: getComputedStyle(el).textAlign,
    marginLeft: getComputedStyle(el).marginLeft,
    parentLeft: el.getBoundingClientRect().left,
    characterLeft: el.parentElement.querySelector('[data-type="CHARACTER"]')?.getBoundingClientRect().left ?? null,
    dialogueLeft: el.nextElementSibling?.getBoundingClientRect().left ?? null
  }));
  assert.equal(result.text, '(tembloroso)', label + ': Enter conserva la parentética');
  assert.equal(result.type, 'PARENTHETICAL');
  assert.equal(result.nextType, 'DIALOGUE', label + ': crea línea vacía para diálogo, sin palabras');
  assert.equal(result.nextText, '');
  assert.equal(result.whiteSpace, 'pre-wrap');
  assert.equal(result.overflowWrap, 'anywhere');
  assert.equal(result.textAlign, 'left');
  assert.ok(parseFloat(result.marginLeft) > 0, label + ': parentética en columna intermedia');
  assert.ok(result.dialogueLeft < result.parentLeft && result.parentLeft < result.characterLeft,
    label + ': parentética entre el margen del diálogo y el del personaje');

  await page.evaluate(() => document.activeElement?.blur());
  await page.evaluate(async () => { await window.GuioneroSaveProject?.(); });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio);
  await page.waitForFunction(() => document.querySelector('#script .script-line[data-type="PARENTHETICAL"]'));
  const restored = await page.locator('#script .script-line[data-type="PARENTHETICAL"]').last().textContent();
  assert.equal(restored, '(tembloroso)', label + ': parentética sobrevive Guardar y recargar');
  console.log('PASS Parentética Script ' + label);
}

async function testSanitizedImport(page, label) {
  const raw = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'sanitize-' + label;
  raw.pages = [{
    id, created: Date.now(), enabled: true,
    blocks: [{
      type: 'ACTION', text: 'ab',
      html: '<span data-script-shade="#ff0000" data-export="true" onmouseover="window.__guioneroXss=1">a</span><span onclick="window.__guioneroXss=2" title="x">b</span>'
    }]
  }];
  raw.pageIds = [id];
  raw.connections = [{ id: 'sanitize-to-viewer', type: 'write', fromNode: id, fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' }];
  raw.positions = { ...(raw.positions || {}), [id]: { x: 80, y: 100 } };
  raw.viewerManuallyDisconnected = false;
  await page.evaluate(model => window.GuioneroStudio.importState(model, { notifyCloud: false }), raw);
  await page.locator('#tabScript').click();
  await page.waitForFunction(() => [...document.querySelectorAll('#script .script-line')].some(el => el.textContent === 'ab'));
  const result = await page.evaluate(() => {
    const line = [...document.querySelectorAll('#script .script-line')].find(el => el.textContent === 'ab');
    const spans = [...line.querySelectorAll('span')];
    return {
      handlers: [...line.querySelectorAll('*')].flatMap(el => [...el.attributes].map(a => a.name)).filter(name => /^on/i.test(name)),
      plainSpanAttributes: spans.filter(el => !el.classList.contains('script-shade')).flatMap(el => [...el.attributes].map(a => a.name)),
      shade: spans.find(el => el.classList.contains('script-shade'))?.dataset.scriptShade ?? null
    };
  });
  assert.deepEqual(result.handlers, [], label + ': el HTML importado no conserva atributos de eventos');
  assert.deepEqual(result.plainSpanAttributes, [], label + ': un span sin sombreado queda sin atributos');
  assert.equal(result.shade, '#ff0000', label + ': el sombreado permitido se conserva');
  console.log('PASS HTML importado saneado ' + label);
}

async function touchTap(page, selector) {
  const target = page.locator(selector), rect = await target.boundingBox();
  assert.ok(rect, 'Elemento táctil visible: ' + selector);
  const cdp = await page.context().newCDPSession(page);
  try {
    const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 91, ...point }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await cdp.detach(); }
}

async function paintPointerDrag(page, useTouch, from, to) {
  if (!useTouch) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.mouse.up();
    return;
  }
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: from.x, y: from.y }] });
    for (let i = 1; i <= 8; i++) {
      const t = i / 8;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await cdp.detach();
  }
}

async function tapOrClick(page, selector, useTouch) {
  const target = page.locator(selector).first();
  await target.waitFor({ state: 'visible' });
  if (useTouch) {
    await target.scrollIntoViewIfNeeded();
    const rect = await target.boundingBox();
    const hit = await page.evaluate(({ sel, x, y }) => {
      const el = document.querySelector(sel), top = document.elementFromPoint(x, y);
      const name = n => n ? (n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')) : 'nada';
      return { ok: !!(el && top && (el === top || el.contains(top))), top: name(top), vw: innerWidth, vh: innerHeight };
    }, { sel: selector, x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 });
    assert.ok(hit.ok, selector + ' no se puede tocar: encima está ' + hit.top + ' (rect ' + JSON.stringify(rect) + ', pantalla ' + hit.vw + 'x' + hit.vh + ')');
    const cdp = await page.context().newCDPSession(page);
    try {
      const point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 92, ...point }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
  } else {
    await target.click();
  }
}

async function openPaintEditor(page, useTouch) {
  await page.locator('#tabPaint').click();
  // Al abrir Paint la galería se vuelve a dibujar; espera a que termine antes de tocar una tarjeta.
  await page.waitForTimeout(250);
  if (await page.locator('#pfGallery').isVisible()) {
    await tapOrClick(page, '#pfBoardList .pf-board-open', useTouch);
  }
  await page.locator('#pfText').waitFor({ state: 'visible' });
}

async function testPaintText(page, label, useTouch) {
  await openPaintEditor(page, useTouch);
  const box = await page.locator('#paintViewport').boundingBox();
  assert.ok(box && box.width > 80 && box.height > 50, label + ': lienzo Paint visible');
  await tapOrClick(page, '#pfText', useTouch);
  const textBox = page.locator('.paint-text-object .paint-text-content[contenteditable="true"]').last();
  await textBox.waitFor({ state: 'visible', timeout: 8000 });
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('role')), 'textbox', label + ': cursor focused in new text box');
  await textBox.fill('Primera línea\nSegunda línea');
  await page.evaluate(() => document.activeElement?.blur());
  // La barra del elemento seleccionado cambia tamaño y alineación del texto.
  await page.locator('#pfSelectionBar').waitFor({ state: 'visible' });
  const sizeBefore = await page.evaluate(() => window.GuioneroStudio.getSelectedPaintObject()?.fontSize);
  await tapOrClick(page, '#pfSelectionBar [aria-label="Letra más grande"]', useTouch);
  await page.waitForFunction(before => window.GuioneroStudio.getSelectedPaintObject()?.fontSize > before, sizeBefore);
  await tapOrClick(page, '#pfSelectionBar [aria-label="Alineación"]', useTouch);
  await page.waitForFunction(() => window.GuioneroStudio.getSelectedPaintObject()?.align === 'center');
  const expectedSize = await page.evaluate(() => window.GuioneroStudio.getSelectedPaintObject()?.fontSize);
  const stateBefore = await page.evaluate(() => {
    const state = window.GuioneroStudio.exportState(), board = state.boards.find(b => b.id === state.activeBoard);
    const object = board?.objects.find(o => o.kind === 'text');
    return object ? { id: object.id, text: object.text, w: object.w, h: object.h, fontSize: object.fontSize, align: object.align, layerId: object.layerId, layerExists: board.layers.some(l => l.id === object.layerId) } : null;
  });
  assert.ok(stateBefore, label + ': objeto de texto persistido en Paint');
  assert.equal(stateBefore.text, 'Primera línea\nSegunda línea');
  assert.equal(stateBefore.fontSize, expectedSize);
  assert.ok(expectedSize > sizeBefore, label + ': A+ agranda la letra');
  assert.equal(stateBefore.align, 'center');
  assert.ok(stateBefore.layerExists, label + ': objeto asociado a una capa');

  const side = page.locator('[data-paint-object-id="' + stateBefore.id + '"] .paint-transform-handle.e');
  await side.waitFor({ state: 'visible' });
  const handle = await side.boundingBox();
  assert.ok(handle, label + ': tirador lateral disponible');
  const start = { x: handle.x + handle.width / 2, y: handle.y + handle.height / 2 };
  const end = { x: start.x + 42, y: start.y };
  await paintPointerDrag(page, useTouch, start, end);
  const stateAfter = await page.evaluate(id => {
    const state = window.GuioneroStudio.exportState(), board = state.boards.find(b => b.id === state.activeBoard);
    const object = board?.objects.find(o => o.id === id);
    return object ? { w: object.w, h: object.h, fontSize: object.fontSize, text: object.text } : null;
  }, stateBefore.id);
  assert.ok(stateAfter.w > stateBefore.w, label + ': el tirador cambia anchura');
  assert.equal(stateAfter.fontSize, stateBefore.fontSize, label + ': redimensionar no cambia fuente');
  await page.evaluate(() => window.GuioneroStudio.flushPersistence());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio);
  await page.locator('#tabPaint').click();
  const restored = await page.evaluate(id => {
    const state = window.GuioneroStudio.exportState(), board = state.boards.find(b => b.id === state.activeBoard);
    return board?.objects.find(o => o.id === id) || null;
  }, stateBefore.id);
  assert.ok(restored, label + ': el texto se recupera al abrir el proyecto');
  assert.equal(restored.text, 'Primera línea\nSegunda línea');
  assert.equal(restored.w, stateAfter.w);
  assert.equal(restored.fontSize, expectedSize);
  const png = await page.evaluate(() => window.GuioneroStudio.composePaintBoard());
  assert.ok(png.startsWith('data:image/png;base64,'), label + ': compositor rasteriza el texto a PNG');
  console.log('PASS Paint texto ' + label);
}

async function seedGraph(page) {
  const raw = await page.evaluate(() => window.GuioneroStudio.exportState());
  raw.pages = [
    { id: 'edge-A', created: Date.now(), enabled: true, blocks: [{ type: 'ACTION', text: 'A' }] },
    { id: 'edge-B', created: Date.now(), enabled: true, blocks: [{ type: 'ACTION', text: 'B' }] }
  ];
  raw.pageIds = ['edge-A', 'edge-B'];
  raw.images = [];
  raw.utilityNodes = [];
  raw.backgrounds = [];
  raw.orphanConnections = [];
  raw.connections = [{ id: 'edge-A-B', type: 'write', fromNode: 'edge-A', fromPort: 'write-out', toNode: 'edge-B', toPort: 'write-in' }];
  raw.positions = { 'edge-A': { x: 100, y: 100 }, 'edge-B': { x: 500, y: 100 }, viewer: { x: 850, y: 350 } };
  raw.camera = { zoom: .8, pan: { x: 55, y: 50 } };
  raw.viewerManuallyDisconnected = true;
  await page.evaluate(model => window.GuioneroStudio.importState(model, { notifyCloud: false }), raw);
  await page.locator('#tabNote').click();
}

async function nodeDropPoint(page) {
  return page.evaluate(() => {
    const wrap = document.getElementById('noteCanvasWrap'), r = wrap.getBoundingClientRect();
    const state = window.GuioneroStudio.exportState(), zoom = state.camera?.zoom || .8, pan = state.camera?.pan || { x: 55, y: 50 };
    const world = { x: 425, y: 147 };
    return { x: r.left + pan.x + world.x * zoom, y: r.top + pan.y + world.y * zoom };
  });
}

async function dragNodeFromMenu(page, label, useTouch) {
  if (useTouch) {
    await page.locator('#noteToolbarToggle').waitFor({ state: 'visible' });
    await page.locator('#noteToolbarToggle').click();
    await page.waitForFunction(() => document.getElementById('noteToolbarContent')?.hidden === false);
    await page.locator('#noteAddNode').click();
  } else {
    await page.locator('#noteCanvasWrap').evaluate(el => el.focus());
    await page.keyboard.press('Shift+A');
  }
  const menu = page.locator('#nodeAddMenu');
  await menu.waitFor({ state: 'visible' });
  const choice = page.locator('#noteAddPageChoice');
  const b = await choice.boundingBox();
  const to = await nodeDropPoint(page);
  assert.ok(b, label + ': opción Página visible');
  const from = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  if (!useTouch) {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 8 });
    const during = await page.evaluate(() => window.GuioneroStudio.exportState().connections.map(c => c.id));
    assert.deepEqual(during, ['edge-A-B'], label + ': el grafo no cambia antes de soltar');
    assert.ok(await page.locator('.connection-visible.connection-insert-target').count(), label + ': conexión candidata resaltada');
    await page.mouse.up();
  } else {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 2, x: from.x, y: from.y }] });
      for (let i = 1; i <= 8; i++) {
        const t = i / 8;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 2, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }] });
      }
      const during = await page.evaluate(() => window.GuioneroStudio.exportState().connections.map(c => c.id));
      assert.deepEqual(during, ['edge-A-B'], label + ': el grafo no cambia antes de soltar');
      assert.ok(await page.locator('.connection-visible.connection-insert-target').count(), label + ': conexión candidata resaltada');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
  }
  await page.waitForFunction(() => window.GuioneroStudio.exportState().pages.length === 3);
  const result = await page.evaluate(() => {
    const state = window.GuioneroStudio.exportState();
    return { pages: state.pages.map(p => p.id), edges: state.connections.filter(c => c.type === 'write').map(c => [c.fromNode, c.toNode]) };
  });
  assert.equal(result.pages.length, 3, label + ': se creó el nodo soltado');
  assert.ok(!result.edges.some(([a, b]) => a === 'edge-A' && b === 'edge-B'), label + ': conexión original eliminada al soltar');
  const inserted = result.pages.find(id => id !== 'edge-A' && id !== 'edge-B');
  assert.ok(result.edges.some(([a, b]) => a === 'edge-A' && b === inserted), label + ': conexión de entrada creada');
  assert.ok(result.edges.some(([a, b]) => a === inserted && b === 'edge-B'), label + ': conexión de salida creada');
  console.log('PASS Node arrastre e inserción ' + label);
}

async function runContext(browser, options, label, useTouch) {
  const context = await browser.newContext({ acceptDownloads: true, ...options });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!document.getElementById('script'));
    if (label === 'Android') {
      await page.waitForFunction(() => document.body.classList.contains('android-device'));
      assert.ok(await page.locator('#tabNote').isVisible(), 'Android: pestaña Node accesible');
      assert.ok(await page.locator('#tabPaint').isVisible(), 'Android: pestaña Paint accesible');
    }
    await testParenthetical(page, label);
    await testPaintText(page, label, useTouch);
    await seedGraph(page);
    await dragNodeFromMenu(page, label, useTouch);
    await testSanitizedImport(page, label);
    assert.deepEqual(runtimeErrors, [], label + ': sin errores de ejecución de página');
  } finally {
    await context.close();
  }
}


async function testStorageFallback(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() { throw new DOMException('Storage access blocked for regression test', 'SecurityError'); }
    });
  });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', error => runtimeErrors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:4173/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.__guioneroStorageFallback
      && document.getElementById('projectLibraryStatus')?.textContent.includes('Biblioteca lista'));
    const fallback = await page.evaluate(() => ({
      enabled: window.__guioneroStorageFallback,
      safeStoreAvailable: !!window.__guioneroSafeStorage?.getItem,
      memoryStoreAvailable: !!window.__guioneroMemoryStorage?.getItem,
      sameStore: window.__guioneroSafeStorage === window.__guioneroMemoryStorage,
      initialProjectId: window.__guioneroSafeStorage?.getItem('guionero_active_project_id')
    }));
    assert.equal(fallback.enabled, true, 'Storage fallback: se activa cuando localStorage lanza SecurityError');
    assert.equal(fallback.safeStoreAvailable, true, 'Storage fallback: el almacén seguro sigue disponible');
    assert.equal(fallback.memoryStoreAvailable, true, 'Storage fallback: se expone el almacén en memoria');
    assert.equal(fallback.sameStore, true, 'Storage fallback: ambos alias apuntan al mismo almacén');
    assert.ok(fallback.initialProjectId, 'Storage fallback: la biblioteca inicializa un proyecto');

    // Si la creación empieza con Node activo (por ejemplo desde el menú móvil), debe volver a Script.
    // En escritorio el botón solo se ve en Script, así que se activa por código para cubrir ese camino.
    await page.locator('#tabNote').click();
    await page.evaluate(() => document.getElementById('newScriptBtn').click());
    await page.getByRole('dialog', { name: 'Crear un nuevo guion' }).getByRole('button', { name: 'Sí, crear nuevo' }).click();
    await page.waitForFunction(oldId => {
      const nextId = window.__guioneroSafeStorage?.getItem('guionero_active_project_id');
      return nextId && nextId !== oldId
        && document.getElementById('projectLibraryStatus')?.textContent.includes('Nuevo guion creado y listo para escribir');
    }, fallback.initialProjectId, { timeout: 12000 });

    const result = await page.evaluate(() => {
      const id = window.__guioneroSafeStorage.getItem('guionero_active_project_id');
      const select = document.getElementById('savedScriptSelect');
      return {
        activeId: id,
        title: document.getElementById('mainTitle')?.value,
        firstLineType: document.querySelector('#script .script-line')?.dataset.type,
        selectedId: select?.value,
        libraryIds: [...(select?.options || [])].map(option => option.value)
      };
    });
    assert.notEqual(result.activeId, fallback.initialProjectId, 'Storage fallback: activa el proyecto nuevo');
    assert.equal(result.firstLineType, 'SCENE', 'Storage fallback: el nuevo guion tiene su primera escena editable');
    assert.equal(await page.locator('#paneScript').evaluate(el => el.classList.contains('active')), true, 'Storage fallback: el nuevo guion vuelve a Script');
    assert.equal(result.selectedId, result.activeId, 'Storage fallback: la biblioteca refleja el proyecto activo');
    assert.ok(result.libraryIds.includes(result.activeId), 'Storage fallback: el proyecto nuevo aparece en la biblioteca');
    assert.deepEqual(runtimeErrors, [], 'Storage fallback: no hay excepciones de ejecución');
    console.log('PASS Storage fallback · creación y activación de proyectos con localStorage bloqueado');
  } finally {
    await context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4173, '127.0.0.1', resolve));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    await runContext(browser, { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 }, 'Escritorio', false);
    const android = devices['Pixel 7'];
    await runContext(browser, android, 'Android', true);
    await testStorageFallback(browser);
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
