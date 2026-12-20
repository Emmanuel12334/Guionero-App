'use strict';
/* Revisión de Node (diagnóstico): recorre los nodos de imagen y el resto de Node en escritorio,
   Android 360 e iPhone SE, y escribe líneas DIAG con lo que encuentra. Guarda capturas en
   test-results/node-review. */
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'node-review');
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

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DAwMDAxMDAwAAAGQABAqTA6NwAAAAASUVORK5CYII=', 'base64');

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

async function run(browserType, options, label, { touch, dragKind }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ acceptDownloads: true, ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
  page.on('dialog', d => d.accept());
  const slug = label.toLowerCase().replace(/\s+/g, '-');
  const shot = async (name, show) => { await page.screenshot({ path: path.join(shots, slug + '-' + name + '.png') }).catch(() => {}); if (show) { const b = await page.screenshot({ type: 'jpeg', quality: 50 }).catch(() => null); if (b) console.log('SHOT ' + slug + '-' + name + ' ' + b.toString('base64')); } };
  const diag = (what, value) => console.log('DIAG ' + label + ' · ' + what + ': ' + (typeof value === 'string' ? value : JSON.stringify(value)));
  const step = async (name, fn) => { try { await fn(); } catch (e) { diag('FALLO ' + name, e.message.split('\n')[0]); await shot('fallo-' + name.replace(/\s+/g, '-')); } };
  try {
    await page.goto('http://127.0.0.1:4181/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);
    await page.waitForTimeout(300);
    let drawnId = null;

    await step('dibujar en un lienzo', async () => {
      await page.locator('#tabPaint').click();
      await page.locator('#pfGallery').waitFor({ state: 'visible' });
      await tap(page, page.locator('#pfGalleryNew'), touch);
      await page.locator('#pfDraw').waitFor({ state: 'visible' });
      drawnId = await page.evaluate(() => window.GuioneroStudio.exportState().activeBoard);
      await tap(page, page.locator('#pfDraw'), touch);
      await page.locator('#pfPenTray').waitFor({ state: 'visible' });
      const vp = await page.locator('#paintViewport').boundingBox();
      const cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;
      await stroke(page, dragKind, { x: cx - 60, y: cy - 20 }, { x: cx + 50, y: cy + 30 });
      await stroke(page, dragKind, { x: cx - 60, y: cy + 30 }, { x: cx + 50, y: cy - 20 });
      await page.waitForTimeout(300);
      await tap(page, page.locator('#pfDone'), touch);
      await page.waitForTimeout(300);
      const b = await page.evaluate(id => { const s = window.GuioneroStudio.exportState(); const b = s.boards.find(x => x.id === id); return { w: b.width, h: b.height, layer: b.layers[0].data, zoom: b.view?.zoom }; }, drawnId);
      diag('lienzo dibujado', { w: b.w, h: b.h, zoom: b.zoom, ink: await inkOf(page, b.layer) });
      await shot('1-dibujo');
    });

    await step('enviar desde la galería', async () => {
      await tap(page, page.locator('#pfBack'), touch);
      await page.locator('#pfGallery').waitFor({ state: 'visible' });
      // Otro lienzo abierto, para que el dibujado no sea el activo.
      await tap(page, page.locator('#pfGalleryNew'), touch);
      await page.locator('#pfDraw').waitFor({ state: 'visible' });
      await tap(page, page.locator('#pfBack'), touch);
      await page.locator('#pfGallery').waitFor({ state: 'visible' });
      const card = page.locator(`.pf-board-card[data-board-id="${drawnId}"]`);
      await tap(page, card.locator('.pf-board-more'), touch);
      await page.locator('#pfMenu').waitFor({ state: 'visible' });
      await shot('2-menu-galeria');
      await tap(page, page.locator('#pfMenu .pf-menu-item:has-text("Enviar a Node")'), touch);
      await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'), null, { timeout: 8000 });
      await page.waitForTimeout(500);
      const st = await page.evaluate(id => { const s = window.GuioneroStudio.exportState(); const im = s.images[s.images.length - 1]; const b = s.boards.find(x => x.id === id); return { im: im && { name: im.name, data: im.data, src: im.sourceBoardId }, layer: b.layers[0].data, boardData: b.data }; }, drawnId);
      diag('imagen enviada desde galería', { name: st.im?.name, fromDrawn: st.im?.src === drawnId, ink: await inkOf(page, st.im?.data) });
      diag('capa del lienzo tras enviar desde galería', await inkOf(page, st.layer));
      await page.waitForTimeout(400);
      const stLater = await page.evaluate(id => window.GuioneroStudio.exportState().boards.find(x => x.id === id).layers[0].data, drawnId);
      diag('capa del lienzo 0.4 s después', await inkOf(page, stLater));
      await shot('3-node-tras-galeria', true);
    });

    await step('enviar con compartir', async () => {
      await page.locator('#tabPaint').click();
      await page.waitForTimeout(300);
      if (await page.locator('#pfGallery').isVisible()) {
        await tap(page, page.locator(`.pf-board-card[data-board-id="${drawnId}"] .pf-board-open`), touch);
        await page.locator('#pfDraw').waitFor({ state: 'visible' });
        await page.waitForTimeout(500);
      }
      await tap(page, page.locator('#pfShare'), touch);
      await page.locator('#pfMenu').waitFor({ state: 'visible' });
      await tap(page, page.locator('#pfSendBoard'), touch);
      await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'), null, { timeout: 8000 });
      await page.waitForTimeout(500);
      const im = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return s.images[s.images.length - 1]; });
      diag('imagen enviada con compartir', { name: im.name, ink: await inkOf(page, im.data) });
      const nodeInfo = await page.evaluate(id => {
        const el = document.querySelector(`.note-node[data-node-id="${id}"]`); if (!el) return { missing: true };
        const img = el.querySelector('img'), r = img?.getBoundingClientRect();
        return { node: [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)], img: img && { natural: [img.naturalWidth, img.naturalHeight], shown: [Math.round(r.width), Math.round(r.height)], complete: img.complete } };
      }, im.id);
      diag('nodo de imagen en pantalla', nodeInfo);
      diag('nodo nuevo a la vista', await page.evaluate(id => { const el = document.querySelector(`.note-node[data-node-id="${id}"]`), w = document.getElementById('noteCanvasWrap').getBoundingClientRect(); const r = el.getBoundingClientRect(); return r.top >= w.top && r.bottom <= w.bottom && r.left >= w.left && r.right <= w.right; }, im.id));
      await shot('4-node-tras-compartir');
    });

    await step('lienzo vacío no crea nodo', async () => {
      await page.locator('#tabPaint').click();
      await page.waitForTimeout(300);
      if (!(await page.locator('#pfGallery').isVisible())) { await tap(page, page.locator('#pfBack'), touch); await page.locator('#pfGallery').waitFor({ state: 'visible' }); }
      await tap(page, page.locator('#pfGalleryNew'), touch);
      await page.locator('#pfDraw').waitFor({ state: 'visible' });
      const before = await page.evaluate(() => window.GuioneroStudio.exportState().images.length);
      await tap(page, page.locator('#pfShare'), touch);
      await page.locator('#pfMenu').waitFor({ state: 'visible' });
      await tap(page, page.locator('#pfSendBoard'), touch);
      await page.waitForTimeout(800);
      diag('enviar lienzo vacío', { before, after: await page.evaluate(() => window.GuioneroStudio.exportState().images.length), toast: await page.locator('#toast').textContent().catch(() => '') });
      await page.locator('#tabNote').click();
      await page.waitForTimeout(300);
    });

    await step('conectar imagen a página', async () => {
      await page.evaluate(() => { document.getElementById('noteArrangePages').click(); document.getElementById('noteFit').click(); });
      const content = page.locator('#noteToolbarContent');
      if (await content.count() && !(await content.evaluate(el => el.hidden)) && await page.locator('#noteToolbarToggle').isVisible()) await page.locator('#noteToolbarToggle').click();
      await page.waitForTimeout(200);
      await shot('5-antes-conectar');
      const ids = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { image: s.images[s.images.length - 1].id, page: s.pages[0].id }; });
      const out = page.locator(`.node-port[data-node-id="${ids.image}"][data-port="visual-out"]`);
      const inn = page.locator(`.node-port[data-node-id="${ids.page}"][data-port="visual-in"]`);
      const vis = async l => page.evaluate(el => { const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, hit = document.elementFromPoint(x, y); return { rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width)], hit: hit === el || el.contains(hit), over: hit ? (hit.id || hit.className?.baseVal || hit.className) : null }; }, await l.elementHandle());
      diag('puerto azul de imagen', await vis(out));
      diag('puerto azul de página', await vis(inn));
      await tap(page, out, touch); await page.waitForTimeout(150);
      await tap(page, inn, touch); await page.waitForTimeout(300);
      const ok = await page.evaluate(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg), { image: ids.image, pg: ids.page });
      diag('conexión creada con toques', ok);
      diag('pie del nodo de imagen', await page.locator(`.note-node[data-node-id="${ids.image}"] .node-foot`).textContent());
      diag('pie de la página', await page.locator(`.note-node[data-node-id="${ids.page}"] .node-foot`).textContent());
      await shot('6-conectado', true);
      // Alineación de líneas con sus puntos.
      const align = await page.evaluate(() => {
        const s = window.GuioneroStudio.exportState(), world = document.getElementById('noteWorld'), wr = document.getElementById('noteCanvasWrap').getBoundingClientRect();
        const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(world.style.transform); const px = +m[1], py = +m[2], z = +m[3];
        const center = (id, port) => { const el = document.querySelector(`.node-port[data-node-id="${id}"][data-port="${port}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: (r.left + r.width / 2 - wr.left - px) / z, y: (r.top + r.height / 2 - wr.top - py) / z }; };
        const paths = [...document.querySelectorAll('#noteLinks path.connection-visible')];
        return s.connections.map((c, i) => { const d = paths[i]?.getAttribute('d') || ''; const n = d.match(/-?[\d.]+/g)?.map(Number) || []; const a = center(c.fromNode, c.fromPort), b = center(c.toNode, c.toPort); return { type: c.type, from: c.fromPort, to: c.toPort, offStart: a && n.length ? Math.round(Math.hypot(a.x - n[0], a.y - n[1])) : null, offEnd: b && n.length ? Math.round(Math.hypot(b.x - n[n.length - 2], b.y - n[n.length - 1])) : null }; });
      });
      diag('líneas frente a sus puntos (px de desfase)', align);
    });

    await step('referencia en Script', async () => {
      await page.locator('#tabScript').click();
      await page.waitForTimeout(800);
      const ref = await page.evaluate(() => { const g = document.querySelector('#script .script-visual-reference'); if (!g) return { missing: true }; const img = g.querySelector('img'); const r = img?.getBoundingClientRect(); return { caption: g.querySelector('figcaption')?.textContent, img: img && { natural: [img.naturalWidth, img.naturalHeight], shown: [Math.round(r.width), Math.round(r.height)] } }; });
      diag('referencia visual en Script', ref);
      await page.locator('#script .script-visual-reference').first().scrollIntoViewIfNeeded().catch(() => {});
      await shot('7-script', true);
      await page.locator('#tabNote').click();
      await page.waitForTimeout(300);
    });

    await step('imagen desde archivo', async () => {
      const content = page.locator('#noteToolbarContent');
      if (await content.count() && (await content.evaluate(el => el.hidden))) await page.locator('#noteToolbarToggle').click();
      const chooser = page.waitForEvent('filechooser', { timeout: 4000 });
      await page.locator('#noteImport').click();
      await (await chooser).setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
      await page.waitForTimeout(400);
      const last = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); const im = s.images[s.images.length - 1]; const el = document.querySelector(`.note-node[data-node-id="${im.id}"] img`); return { name: im.name, natural: el && [el.naturalWidth, el.naturalHeight], shown: el && [Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)] }; });
      diag('imagen desde archivo', last);
      await shot('8-archivo');
    });

    await step('abrir el inspector de la imagen', async () => {
      const id = await page.evaluate(() => window.GuioneroStudio.exportState().images[0].id);
      const head = page.locator(`.note-node[data-node-id="${id}"] .image-preview`);
      if (touch) { await head.tap(); await page.waitForTimeout(80); await head.tap(); } else await head.dblclick();
      await page.waitForTimeout(500);
      const open = await page.evaluate(() => document.getElementById('noteInspector').classList.contains('open'));
      diag('inspector abierto con doble toque/clic', open);
      if (open) {
        diag('título del inspector', await page.locator('#inspectorTitle').textContent());
        const buttons = await page.locator('#inspectorContent button').allTextContents();
        diag('botones del inspector de imagen', buttons.map(t => t.trim()).filter(Boolean).slice(0, 20));
        await shot('9-inspector-imagen', true);
        await page.locator('#inspectorClose').click().catch(() => {});
      }
    });

    await step('merge visual', async () => {
      const ids = await page.evaluate(() => {
        const st = window.GuioneroStudio.exportState();
        return { images: st.images.map(i => i.id), page: st.pages[0].id };
      });
      await page.evaluate(() => document.getElementById('noteAddMergeChoice').click());
      await page.waitForTimeout(300);
      await page.locator('#inspectorClose').click().catch(() => {});
      const merge = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return s.utilityNodes[s.utilityNodes.length - 1]; });
      await page.evaluate(() => { document.getElementById('noteArrangePages').click(); document.getElementById('noteFit').click(); });
      await page.waitForTimeout(200);
      await shot('9b-ajustar', true);
      diag('merge creado', { mode: merge?.mode });
      await page.evaluate(() => { document.getElementById('noteArrangePages').click(); document.getElementById('noteFit').click(); });
      await page.waitForTimeout(200);
      diag('puertos del merge a la vista', await page.evaluate(m => [...document.querySelectorAll('.node-port')].filter(b => b.dataset.nodeId === m).map(b => { const r = b.getBoundingClientRect(), w = document.getElementById('noteCanvasWrap').getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.dataset.port + ':' + (r.top >= w.top && r.bottom <= w.bottom && r.left >= w.left && r.right <= w.right) + ':' + (hit === b); }), merge.id));
      const press = async (id, port) => { const l = page.locator(`.node-port[data-node-id="${id}"][data-port="${port}"]`); await l.scrollIntoViewIfNeeded().catch(() => {}); await tap(page, l, touch); await page.waitForTimeout(120); };
      await press(ids.images[0], 'visual-out'); await press(merge.id, 'image-in-1');
      await press(ids.images[ids.images.length - 1], 'visual-out'); await press(merge.id, 'image-in-2');
      await press(merge.id, 'merge-out'); await press(ids.page, 'merge-in');
      const conns = await page.evaluate(m => window.GuioneroStudio.exportState().connections.filter(c => c.fromNode === m || c.toNode === m).map(c => c.type + ':' + c.fromPort + '>' + c.toPort), merge.id);
      diag('conexiones del merge', conns);
      await shot('10-merge', true);
    });

    await step('desactivar imagen', async () => {
      const id = await page.evaluate(() => window.GuioneroStudio.exportState().images[0].id);
      await page.locator(`.note-node[data-node-id="${id}"] .image-preview`).click();
      await page.keyboard.press('Control+d');
      await page.waitForTimeout(200);
      diag('imagen desactivada con Ctrl+D', await page.evaluate(i => window.GuioneroStudio.exportState().images.find(x => x.id === i).enabled, id));
    });

    await step('eliminar imagen', async () => {
      const before = await page.evaluate(() => window.GuioneroStudio.exportState().images.length);
      const id = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return s.images[s.images.length - 1].id; });
      const del = page.locator(`.note-node[data-node-id="${id}"] .tiny-node-button`);
      diag('botón × visible', await del.isVisible());
      await tap(page, del, touch);
      await page.waitForTimeout(300);
      diag('imágenes antes/después de ×', [before, await page.evaluate(() => window.GuioneroStudio.exportState().images.length)]);
    });

    await step('recargar conserva', async () => {
      await page.evaluate(() => window.GuioneroStudio.flushPersistence?.());
      await page.waitForTimeout(800);
      const before = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { images: s.images.length, conns: s.connections.length }; });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => !!window.GuioneroStudio);
      await page.waitForTimeout(1200);
      const after = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { images: s.images.length, conns: s.connections.length }; });
      diag('antes/después de recargar', { before, after });
      await page.locator('#tabNote').click();
      await page.waitForTimeout(400);
      const broken = await page.evaluate(() => [...document.querySelectorAll('.image-node img')].map(i => i.complete && i.naturalWidth > 0));
      diag('imágenes cargadas tras recargar', broken);
      await shot('11-recargado');
    });

    diag('errores de JavaScript', errors);
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4181, '127.0.0.1', resolve));
  try {
    for (const [type, opts, label, flags] of [
      [chromium, { viewport: { width: 1440, height: 900 } }, 'Escritorio', { touch: false, dragKind: 'mouse' }],
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { touch: true, dragKind: 'cdp' }],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE', { touch: true, dragKind: 'mouse' }]
    ]) {
      try { await run(type, opts, label, flags); } catch (e) { console.log('DIAG ' + label + ' · se detuvo: ' + e.message.split('\n')[0]); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
})();
