'use strict';
/* Paint estilo pizarra: galería de lienzos, bandeja de lápices, notas, tablas
   y envío del dibujo a Node, en escritorio, Android (Chromium) e iPhone (WebKit).
   Guarda capturas en test-results/paint para revisar el aspecto. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'paint');
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

const state = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState();
  const b = s.boards.find(x => x.id === s.activeBoard);
  return { boards: s.boards.length, activeBoard: s.activeBoard, boardName: b?.name, objects: (b?.objects || []).map(o => ({ id: o.id, kind: o.kind, fill: o.fill || null, rows: o.rows, cols: o.cols })), images: s.images.map(i => ({ id: i.id, sourceBoardId: i.sourceBoardId, png: String(i.data || '').startsWith('data:image/png') })) };
});

async function tap(page, selector, kind) {
  const target = page.locator(selector).first();
  await target.waitFor({ state: 'visible' });
  if (kind === 'touch') await target.tap();
  else await target.click();
}

async function drag(page, kind, from, to) {
  if (kind === 'cdp') {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: from.x, y: from.y }] });
      for (let i = 1; i <= 10; i++) {
        const t = i / 10;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
    return;
  }
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 10 });
  await page.mouse.up();
}

async function run(browserType, options, label, { tapKind, dragKind, pinch }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = name => page.screenshot({ path: path.join(shots, label.toLowerCase() + '-' + name + '.png') });
  try {
    await page.goto('http://127.0.0.1:4175/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);

    // 1. Paint abre en la galería de lienzos.
    await page.locator('#tabPaint').click();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    assert.equal(await page.locator('.pf-gallery-title').textContent(), 'Todos los lienzos');
    assert.ok(await page.locator('#pfBoardList .pf-board-card').count() >= 1, label + ': la galería muestra los lienzos');
    assert.equal(await page.locator('#paintToolbar').isVisible(), false, label + ': la barra antigua ya no se ve');
    await shot('1-galeria');

    // 2. Lienzo nuevo.
    const before = await state(page);
    await tap(page, '#pfGalleryNew', tapKind);
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    const created = await state(page);
    assert.equal(created.boards, before.boards + 1, label + ': se crea un lienzo nuevo');
    assert.notEqual(created.activeBoard, before.activeBoard, label + ': se abre el lienzo nuevo');
    const blankData = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); const b = s.boards.find(x => x.id === s.activeBoard); return b.layers.map(l => l.data || '').join('|'); });

    // 3. Dibujar con la bandeja de lápices.
    await tap(page, '#pfDraw', tapKind);
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    assert.ok(await page.locator('#pfDone').isVisible(), label + ': aparece el botón de terminar');
    assert.equal(await page.locator('#pfPenTray .pf-pen').count() >= 4, true, label + ': hay lápiz, rotulador, marcador y borrador');
    await tap(page, '#pfPenTray [data-pen-tool="marker"]', tapKind);
    assert.equal(await page.locator('#paintTool').inputValue(), 'marker');
    await tap(page, '#pfColor', tapKind);
    await page.locator('#pfColorPop').waitFor({ state: 'visible' });
    await tap(page, '#pfColorPop .pf-swatch[data-color="#fab005"]', tapKind);
    assert.equal(await page.locator('#paintColor').inputValue(), '#fab005');
    await page.keyboard.press('Escape');
    await page.locator('#pfColorPop').waitFor({ state: 'hidden' });
    await tap(page, '#pfPenTray [data-pen-tool="pen"]', tapKind);
    const vp = await page.locator('#paintViewport').boundingBox();
    const cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;
    await drag(page, dragKind, { x: cx - 90, y: cy - 30 }, { x: cx + 80, y: cy + 40 });
    await page.waitForFunction(blank => {
      const s = window.GuioneroStudio.exportState(), b = s.boards.find(x => x.id === s.activeBoard);
      return b.layers.map(l => l.data || '').join('|') !== blank;
    }, blankData, { timeout: 5000 });
    await shot('2-dibujando');
    await page.evaluate(() => {
      window.__pfDebug = [];
      const done = document.getElementById('pfDone');
      ['pointerdown', 'pointerup', 'pointercancel', 'click', 'touchstart', 'touchend'].forEach(type =>
        done.addEventListener(type, e => window.__pfDebug.push(type + (e.defaultPrevented ? '(prevented)' : '')), true));
    });
    await tap(page, '#pfDone', tapKind);
    try {
      await page.locator('#pfPenTray').waitFor({ state: 'hidden', timeout: 4000 });
    } catch (error) {
      const info = await page.evaluate(() => {
        const r = document.getElementById('pfDone').getBoundingClientRect();
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return { events: window.__pfDebug, view: window.GuioneroPaintFreeform.getView(), top: top && (top.id || top.className), mode: document.getElementById('paintMode').value };
      });
      throw new Error(label + ': el botón ✓ no cerró la bandeja de lápices ' + JSON.stringify(info));
    }
    assert.equal(await page.locator('#paintMode').inputValue(), 'select', label + ': al terminar se vuelve a seleccionar');

    // 4. Nota adhesiva y tabla desde el clip.
    await tap(page, '#pfAttach', tapKind);
    await tap(page, '#pfAddNote', tapKind);
    const note = page.locator('.paint-sticky-note .paint-text-content[contenteditable="true"]').last();
    await note.waitFor({ state: 'visible' });
    await note.fill('Idea para la escena 3');
    await page.evaluate(() => document.activeElement?.blur());
    await tap(page, '#pfAttach', tapKind);
    await tap(page, '#pfAddTable', tapKind);
    await page.locator('.paint-table-object').first().waitFor({ state: 'visible' });
    await page.locator('#pfSelectionBar').waitFor({ state: 'visible' });
    await tap(page, '#pfSelectionBar [aria-label="Añadir fila"]', tapKind);
    const withObjects = await state(page);
    assert.ok(withObjects.objects.some(o => o.kind === 'text' && o.fill), label + ': la nota adhesiva tiene color');
    const table = withObjects.objects.find(o => o.kind === 'table');
    assert.ok(table && table.rows === 4 && table.cols === 3, label + ': la tabla crece una fila');
    await page.evaluate(() => window.GuioneroStudio.clearPaintSelection());
    await page.evaluate(() => document.getElementById('paintFit').click());
    await page.waitForTimeout(150);
    await shot('3-editor');

    // 5. Mover el lienzo con un dedo o el trackpad, y zoom con dos dedos.
    const view0 = await page.evaluate(() => window.GuioneroStudio.getPaintView());
    if (dragKind === 'mouse' && tapKind === 'mouse') {
      await page.mouse.move(cx, cy);
      await page.mouse.wheel(0, 120);
      await page.waitForTimeout(80);
      const view1 = await page.evaluate(() => window.GuioneroStudio.getPaintView());
      assert.ok(Math.abs(view1.pan.y - view0.pan.y) > 50 && view1.zoom === view0.zoom, label + ': la rueda mueve el lienzo sin cambiar el zoom');
    }
    if (pinch) {
      const cdp = await page.context().newCDPSession(page);
      try {
        const zBefore = (await page.evaluate(() => window.GuioneroStudio.getPaintView())).zoom;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: cx - 40, y: cy }, { id: 2, x: cx + 40, y: cy }] });
        for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: cx - 40 - i * 10, y: cy }, { id: 2, x: cx + 40 + i * 10, y: cy }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        const zAfter = (await page.evaluate(() => window.GuioneroStudio.getPaintView())).zoom;
        assert.ok(zAfter > zBefore * 1.3, label + ': pellizcar con dos dedos acerca el lienzo (' + zBefore + ' -> ' + zAfter + ')');
      } finally { await cdp.detach(); }
    }

    // 6. Enviar el lienzo terminado a Node.
    await tap(page, '#pfShare', tapKind);
    await page.locator('#pfMenu').waitFor({ state: 'visible' });
    await shot('4-compartir');
    await tap(page, '#pfSendBoard', tapKind);
    await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'), null, { timeout: 8000 });
    const sent = await state(page);
    const copy = sent.images.find(i => i.sourceBoardId === created.activeBoard);
    assert.ok(copy && copy.png, label + ': Node recibe una imagen PNG del lienzo');
    assert.ok(await page.locator('.note-node.image-node').count() >= 1, label + ': aparece el nodo de imagen en Node');
    await shot('5-node');

    // 7. Volver a Paint mantiene el lienzo abierto; atrás lleva a la galería con miniatura.
    await page.locator('#tabPaint').click();
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    await tap(page, '#pfBack', tapKind);
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await page.waitForFunction(id => !!document.querySelector('.pf-board-card[data-board-id="' + id + '"] .pf-board-thumb img'), created.activeBoard, { timeout: 8000 });
    await page.locator('#pfSearch').fill(created.boardName);
    assert.ok(await page.locator('.pf-board-card[data-board-id="' + created.activeBoard + '"]').isVisible(), label + ': la búsqueda encuentra el lienzo');
    await page.locator('#pfSearch').fill('zzz-no-existe');
    assert.equal(await page.locator('#pfBoardList .pf-board-card').count(), 0);
    assert.ok(await page.locator('#pfGalleryEmpty').isVisible());
    await page.locator('#pfSearch').fill('');
    await tap(page, '#pfGalleryMenuBtn', tapKind);
    await tap(page, '#pfMenu .pf-menu-item:has-text("Lista")', tapKind);
    assert.ok(await page.locator('#pfBoardList').evaluate(el => el.classList.contains('pf-list-layout')));
    await shot('6-galeria-lista');
    await tap(page, '#pfGalleryMenuBtn', tapKind);
    await tap(page, '#pfMenu .pf-menu-item:has-text("Íconos")', tapKind);
    await shot('7-galeria-final');

    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Paint pizarra ' + label);
  } catch (error) {
    await shot('error').catch(() => {});
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4175, '127.0.0.1', resolve));
  try {
    await run(chromium, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, 'Escritorio', { tapKind: 'mouse', dragKind: 'mouse', pinch: false });
    await run(chromium, devices['Pixel 7'], 'Android', { tapKind: 'touch', dragKind: 'cdp', pinch: true });
    await run(webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, 'iPhone', { tapKind: 'touch', dragKind: 'mouse', pinch: false });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
