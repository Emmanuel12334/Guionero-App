'use strict';
/* Nodos de imagen en Node, en escritorio, Android 360 (Chromium) e iPhone SE (WebKit):
   - «Mandar a Node» desde el menú de la galería de Paint manda el dibujo, no un cuadro en blanco.
   - Node recibe solo la zona dibujada, así un dibujo pequeño se ve en el nodo; un lienzo vacío no crea nodo.
   - La imagen nueva aparece a la vista, se une a una página con dos toques y sale en Script.
   - Cada línea sale del centro de su punto (en el teléfono los nodos son más estrechos).
   - Dos toques sobre un nodo abren su editor (en iPhone no llega el doble clic).
   - Ajustar no deja nodos debajo del botón «Opciones de Node».
   Capturas en test-results/node. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'node');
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


// Cuenta píxeles oscuros de una imagen data: URL dentro de la página.
const inkOf = (page, data) => page.evaluate(src => new Promise(resolve => {
  if (!src) { resolve({ none: true }); return; }
  const im = new Image();
  im.onload = () => {
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; let dark = 0, minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 20 && (d[i] + d[i + 1] + d[i + 2]) / 3 < 160) { dark++; const p = i / 4, px = p % c.width, py = Math.floor(p / c.width); if (px < minX) minX = px; if (py < minY) minY = py; if (px > maxX) maxX = px; if (py > maxY) maxY = py; } }
    resolve({ w: c.width, h: c.height, dark, box: dark ? [minX, minY, maxX, maxY] : null });
  };
  im.onerror = () => resolve({ error: true });
  im.src = src;
}), data);

async function tap(page, locator, touch) { if (touch) await locator.tap({ timeout: 5000 }); else await locator.click({ timeout: 5000 }); }

async function stroke(page, kind, from, to) {
  if (kind === 'cdp') {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: from.x, y: from.y }] });
      for (let i = 1; i <= 10; i++) { const t = i / 10; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }] }); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
    return;
  }
  await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 10 }); await page.mouse.up();
}

const inView = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel), w = document.getElementById('noteCanvasWrap').getBoundingClientRect();
  if (!el) return false; const r = el.getBoundingClientRect();
  return r.top >= w.top - 1 && r.bottom <= w.bottom + 1 && r.left >= w.left - 1 && r.right <= w.right + 1;
}, selector);

async function closeOptions(page) {
  const content = page.locator('#noteToolbarContent');
  if (await content.count() && !(await content.evaluate(el => el.hidden)) && await page.locator('#noteToolbarToggle').isVisible()) await page.locator('#noteToolbarToggle').click();
}

async function run(browserType, options, label, { touch, dragKind }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('dialog', d => d.accept());
  const slug = 'imagenes-' + label.toLowerCase().replace(/\s+/g, '-');
  const shot = name => page.screenshot({ path: path.join(shots, slug + '-' + name + '.png') }).catch(() => {});
  try {
    await page.goto('http://127.0.0.1:4183/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);
    await page.waitForTimeout(300);

    // 1. Un dibujo pequeño en un lienzo nuevo.
    await page.locator('#tabPaint').click();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await tap(page, page.locator('#pfGalleryNew'), touch);
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    const drawnId = await page.evaluate(() => window.GuioneroStudio.exportState().activeBoard);
    await tap(page, page.locator('#pfDraw'), touch);
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    const vp = await page.locator('#paintViewport').boundingBox();
    const cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;
    await stroke(page, dragKind, { x: cx - 60, y: cy - 20 }, { x: cx + 50, y: cy + 30 });
    await stroke(page, dragKind, { x: cx - 60, y: cy + 30 }, { x: cx + 50, y: cy - 20 });
    await page.waitForTimeout(300);
    await tap(page, page.locator('#pfDone'), touch);
    await page.waitForTimeout(200);

    // 2. Con otro lienzo abierto, «Mandar a Node» desde el menú del lienzo dibujado en la galería.
    await tap(page, page.locator('#pfBack'), touch);
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await tap(page, page.locator('#pfGalleryNew'), touch);
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    await tap(page, page.locator('#pfBack'), touch);
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await tap(page, page.locator(`.pf-board-card[data-board-id="${drawnId}"] .pf-board-more`), touch);
    await page.locator('#pfMenu').waitFor({ state: 'visible' });
    await tap(page, page.locator('#pfMenu .pf-menu-item:has-text("Mandar a Node")'), touch);
    await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'), null, { timeout: 8000 });
    await page.waitForTimeout(400);
    const sent = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return s.images[s.images.length - 1]; });
    assert.equal(sent.sourceBoardId, drawnId, label + ': la imagen viene del lienzo dibujado');
    const ink = await inkOf(page, sent.data);
    assert.ok(ink.dark > 300, label + ': la imagen enviada desde la galería tiene el dibujo, no está en blanco ' + JSON.stringify(ink));
    assert.ok(ink.w < 800 && ink.h < 600, label + ': Node recibe solo la zona dibujada ' + JSON.stringify(ink));
    const layer = await page.evaluate(id => window.GuioneroStudio.exportState().boards.find(b => b.id === id).layers[0].data, drawnId);
    assert.ok((await inkOf(page, layer)).dark > 300, label + ': el dibujo sigue guardado en su lienzo');
    assert.ok(await inView(page, `.note-node[data-node-id="${sent.id}"]`), label + ': el nodo de imagen nuevo aparece a la vista');
    const preview = await page.evaluate(id => { const img = document.querySelector(`.note-node[data-node-id="${id}"] img`); const r = img.getBoundingClientRect(); return { natural: img.naturalWidth, w: r.width, h: r.height }; }, sent.id);
    assert.ok(preview.natural > 0 && preview.w > 60 && preview.h > 60, label + ': la vista previa del nodo se ve con buen tamaño ' + JSON.stringify(preview));
    await shot('1-enviada');

    // 3. Un lienzo vacío no crea un nodo en blanco.
    await page.locator('#tabPaint').click();
    await page.waitForTimeout(300);
    if (!(await page.locator('#pfGallery').isVisible())) { await tap(page, page.locator('#pfBack'), touch); await page.locator('#pfGallery').waitFor({ state: 'visible' }); }
    await tap(page, page.locator('#pfGalleryNew'), touch);
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    const imagesBefore = await page.evaluate(() => window.GuioneroStudio.exportState().images.length);
    await tap(page, page.locator('#pfShare'), touch);
    await page.locator('#pfMenu').waitFor({ state: 'visible' });
    await tap(page, page.locator('#pfSendBoard'), touch);
    await page.waitForTimeout(800);
    assert.equal(await page.evaluate(() => window.GuioneroStudio.exportState().images.length), imagesBefore, label + ': un lienzo vacío no crea un nodo');
    await page.locator('#tabNote').click();
    await page.waitForTimeout(300);

    // 4. Ajustar deja los nodos debajo del botón de opciones, y la imagen se une a la página con dos toques.
    await closeOptions(page);
    await page.evaluate(() => { document.getElementById('noteArrangePages').click(); document.getElementById('noteFit').click(); });
    await page.waitForTimeout(200);
    const covered = await page.evaluate(() => {
      const t = document.getElementById('noteToolbarToggle'); if (!t || !t.offsetParent || getComputedStyle(document.querySelector('#paneNote .note-toolbar')).position !== 'absolute') return [];
      const tb = t.getBoundingClientRect();
      return [...document.querySelectorAll('.note-node')].filter(n => { const r = n.getBoundingClientRect(); return r.top < tb.bottom && r.bottom > tb.top && r.left < tb.right && r.right > tb.left; }).map(n => n.dataset.nodeId);
    });
    assert.deepEqual(covered, [], label + ': después de Ajustar ningún nodo queda debajo de «Opciones de Node»');
    const pageId = await page.evaluate(() => window.GuioneroStudio.exportState().pages[0].id);
    await tap(page, page.locator(`.node-port[data-node-id="${sent.id}"][data-port="visual-out"]`), touch);
    await page.waitForTimeout(120);
    await tap(page, page.locator(`.node-port[data-node-id="${pageId}"][data-port="visual-in"]`), touch);
    await page.waitForFunction(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg && c.type === 'visual'), { image: sent.id, pg: pageId }, { timeout: 4000 });
    assert.equal((await page.locator(`.note-node[data-node-id="${sent.id}"] .node-foot`).textContent()).trim(), '1 conexión visual');
    await shot('2-conectada');

    // 4b. Arrastrar la línea azul de la imagen y soltarla encima de la página (no justo en el punto)
    //     también la conecta directo, sin Merge (2026-12-20).
    await page.evaluate(({ image, pg }) => {
      const s = window.GuioneroStudio.exportState();
      s.connections = s.connections.filter(c => !(c.fromNode === image && c.toNode === pg && c.type === 'visual'));
      window.GuioneroStudio.importState(s, { notifyCloud: false });
    }, { image: sent.id, pg: pageId });
    await page.waitForTimeout(300);
    assert.ok(!(await page.evaluate(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg), { image: sent.id, pg: pageId })), label + ': la conexión se quitó para probar el arrastre');
    if (!(await page.evaluate(() => document.getElementById('paneNote').classList.contains('active')))) { await page.locator('#tabNote').click(); await page.waitForTimeout(300); }
    const outBox = await page.locator(`.node-port[data-node-id="${sent.id}"][data-port="visual-out"]`).boundingBox();
    const pageBox = await page.locator(`.note-node[data-node-id="${pageId}"] .note-node-body`).boundingBox() || await page.locator(`.note-node[data-node-id="${pageId}"]`).boundingBox();
    await stroke(page, dragKind, { x: outBox.x + outBox.width / 2, y: outBox.y + outBox.height / 2 }, { x: pageBox.x + pageBox.width / 2, y: pageBox.y + Math.min(pageBox.height / 2, 40) });
    await page.waitForFunction(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg && c.type === 'visual' && c.toPort === 'visual-in'), { image: sent.id, pg: pageId }, { timeout: 4000 })
      .catch(() => { throw new Error(label + ': soltar la línea azul de la imagen encima de la página debe conectarla directo'); });
    await shot('2b-arrastrada');

    // 5. Cada línea sale del centro de su punto.
    const offsets = await page.evaluate(() => {
      const s = window.GuioneroStudio.exportState(), world = document.getElementById('noteWorld'), wr = document.getElementById('noteCanvasWrap').getBoundingClientRect();
      const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(world.style.transform); const px = +m[1], py = +m[2], z = +m[3];
      const center = (id, port) => { const el = [...document.querySelectorAll('.node-port')].find(b => b.dataset.nodeId === id && b.dataset.port === port); if (!el) return null; const r = el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - wr.left - px) / z, y: (r.top + r.height / 2 - wr.top - py) / z }; };
      const paths = [...document.querySelectorAll('#noteLinks path.connection-visible')];
      return s.connections.map((c, i) => { const n = (paths[i]?.getAttribute('d') || '').match(/-?[\d.]+/g)?.map(Number) || []; const a = center(c.fromNode, c.fromPort), b = center(c.toNode, c.toPort); return { port: c.fromPort + '>' + c.toPort, start: a && n.length ? Math.round(Math.hypot(a.x - n[0], a.y - n[1])) : -1, end: b && n.length ? Math.round(Math.hypot(b.x - n[n.length - 2], b.y - n[n.length - 1])) : -1 }; });
    });
    assert.ok(offsets.length >= 2 && offsets.every(o => o.start >= 0 && o.start <= 2 && o.end >= 0 && o.end <= 2), label + ': las líneas salen de sus puntos ' + JSON.stringify(offsets));

    // 6. La imagen sale en Script como referencia visual.
    await page.locator('#tabScript').click();
    await page.waitForTimeout(800);
    assert.equal(await page.locator('#script .node-page-tags').count(), 0, label + ': en Script no hay etiquetas sueltas de Merge o de fondo debajo de la imagen');
    const ref = await page.evaluate(() => { const img = document.querySelector('#script .script-visual-reference img'); return img ? { natural: img.naturalWidth, w: img.getBoundingClientRect().width } : null; });
    assert.ok(ref && ref.natural > 0 && ref.w > 60, label + ': Script muestra la imagen unida a la página ' + JSON.stringify(ref));
    await page.locator('#script .script-visual-reference').first().scrollIntoViewIfNeeded();
    await shot('3-script');
    await page.locator('#tabNote').click();
    await page.waitForTimeout(300);

    // 7. Dos toques (o doble clic) sobre el nodo abren su editor.
    const target = page.locator(`.note-node[data-node-id="${sent.id}"] .image-preview`);
    if (touch) { await target.tap(); await page.waitForTimeout(90); await target.tap(); } else await target.dblclick();
    await page.waitForFunction(() => document.getElementById('noteInspector').classList.contains('open'), null, { timeout: 3000 });
    await shot('4-editor');
    assert.match(await page.locator('#inspectorTitle').textContent(), /^Imagen/, label + ': el panel de la imagen se abre');
    const big = await page.evaluate(() => { const img = document.querySelector('#inspectorContent .image-inspector-preview img'); if (!img) return null; const r = img.getBoundingClientRect(); return { natural: img.naturalWidth, w: r.width, h: r.height }; });
    assert.ok(big && big.natural > 0 && big.w > 100 && big.h > 50, label + ': el panel muestra la imagen en grande ' + JSON.stringify(big));
    const openInPaint = page.locator('#inspectorContent button', { hasText: 'en Paint' });
    assert.ok(await openInPaint.isVisible(), label + ': el panel ofrece abrir el lienzo en Paint');
    await tap(page, openInPaint, touch);
    await page.locator('#pfDraw').waitFor({ state: 'visible', timeout: 4000 });
    assert.equal(await page.evaluate(() => window.GuioneroStudio.exportState().activeBoard), drawnId, label + ': Paint abre el lienzo de donde salió la imagen');
    await page.locator('#tabNote').click();
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => document.getElementById('noteInspector').classList.contains('open')), false);
    const pageNode = page.locator(`.note-node[data-node-id="${pageId}"] .note-node-body`);
    if (touch) { await pageNode.tap(); await page.waitForTimeout(90); await pageNode.tap(); } else await pageNode.dblclick();
    await page.waitForFunction(() => document.getElementById('noteInspector').classList.contains('open'), null, { timeout: 3000 });
    assert.match(await page.locator('#inspectorTitle').textContent(), /Página/, label + ': dos toques sobre la página abren su editor');
    await page.locator('#inspectorClose').click();

    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Node imágenes ' + label);
  } catch (error) {
    await shot('error');
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4183, '127.0.0.1', resolve));
  let failed = false;
  try {
    for (const [type, opts, label, flags] of [
      [chromium, { viewport: { width: 1440, height: 900 } }, 'Escritorio', { touch: false, dragKind: 'mouse' }],
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { touch: true, dragKind: 'cdp' }],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE', { touch: true, dragKind: 'mouse' }]
    ]) {
      try { await run(type, opts, label, flags); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message.split('\n').slice(0, 14).join('\n')); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
