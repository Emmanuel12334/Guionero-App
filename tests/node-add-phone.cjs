'use strict';
/* Node en el teléfono: agregar nodos con toques.
   - "＋ Nodo" abre el menú y cada opción (Página, Imagen, Background) crea su nodo con un toque.
   - "＋ Importar imagen" y la opción Imagen del menú crean un nodo de imagen a partir de un archivo.
   - El nodo de imagen se puede conectar a una página tocando los dos conectores.
   Android pequeño (Chromium, 360×640) e iPhone SE (WebKit). Cada paso se comprueba con toques reales
   (Playwright tap revisa que el dedo caiga sobre el botón y no sobre otra cosa encima). */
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

// PNG rojo de 2×2.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP4z8DAwMDAxMDAwAAAGQABAqTA6NwAAAAASUVORK5CYII=', 'base64');

const counts = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState();
  return { pages: s.pages.length, images: s.images.length, backgrounds: s.backgrounds.length, connections: s.connections.length };
});

/* Qué hay bajo el centro de un elemento: ayuda a ver si otra cosa lo tapa. */
const whatIsOver = (page, selector) => page.evaluate(sel => {
  const el = document.querySelector(sel);
  if (!el) return { sel, missing: true };
  const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const hit = document.elementFromPoint(x, y);
  return { sel, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)], vw: innerWidth, vh: innerHeight, hit: hit ? (hit.id ? '#' + hit.id : hit.tagName + '.' + [...hit.classList].join('.')) : null, ok: !!hit && (hit === el || el.contains(hit)) };
}, selector);

async function closeInspectorIfOpen(page) {
  if (await page.locator('#noteInspector.open').count()) {
    await page.locator('#inspectorClose').tap();
    await page.waitForFunction(() => !document.getElementById('noteInspector').classList.contains('open'));
  }
}

async function openAddMenu(page, label) {
  await closeInspectorIfOpen(page);
  const content = page.locator('#noteToolbarContent');
  if (await content.count() && await content.evaluate(el => el.hidden)) await page.locator('#noteToolbarToggle').tap();
  const add = page.locator('#noteAddNode');
  await add.waitFor({ state: 'visible' });
  await add.scrollIntoViewIfNeeded();
  await add.tap({ timeout: 4000 });
  await page.locator('#nodeAddMenu').waitFor({ state: 'visible', timeout: 4000 });
  await page.waitForTimeout(120);
}

async function run(browserType, options, label, { cdp }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = name => page.screenshot({ path: path.join(shots, label.toLowerCase().replace(/\s+/g, '-') + '-' + name + '.png') });
  try {
    await page.goto('http://127.0.0.1:4177/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio);
    assert.equal(await page.evaluate(() => window.__guioneroMobileTouchDevice), true, label + ': se detecta como teléfono');
    await page.locator('#tabNote').tap();
    await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'));
    await page.waitForTimeout(200);
    await shot('0-node');

    const choices = [
      { id: '#noteAddPageChoice', key: 'pages', name: 'Página' },
      { id: '#noteAddImageChoice', key: 'images', name: 'Imagen', file: true },
      { id: '#noteAddBackgroundChoice', key: 'backgrounds', name: 'Background' }
    ];
    const problems = [];
    for (const c of choices) {
     try {
      await openAddMenu(page, label);
      await shot('menu-' + c.name.toLowerCase());
      const over = await whatIsOver(page, c.id);
      assert.ok(!over.missing, label + ': el menú tiene la opción ' + c.name);
      assert.ok(over.ok, label + ': la opción ' + c.name + ' no está tapada por otra cosa ' + JSON.stringify(over));
      const before = await counts(page);
      if (c.file) {
        const chooser = page.waitForEvent('filechooser', { timeout: 4000 });
        await page.locator(c.id).tap({ timeout: 4000 });
        await (await chooser).setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PNG });
      } else {
        await page.locator(c.id).tap({ timeout: 4000 });
      }
      await page.waitForFunction(({ key, n }) => {
        const s = window.GuioneroStudio.exportState();
        const v = { pages: s.pages.length, images: s.images.length, backgrounds: s.backgrounds.length }[key];
        return v === n + 1;
      }, { key: c.key, n: before[c.key] }, { timeout: 4000 }).catch(() => {});
      const after = await counts(page);
      assert.equal(after[c.key], before[c.key] + 1, label + ': un toque en ' + c.name + ' crea el nodo ' + JSON.stringify({ before, after }));
      await page.locator('#nodeAddMenu').waitFor({ state: 'hidden', timeout: 2000 }).catch(() => {});
      assert.equal(await page.locator('#nodeAddMenu').isVisible(), false, label + ': el menú se cierra después de crear ' + c.name);
      assert.equal(await page.locator('#noteAddNode').isVisible(), false, label + ': las opciones de Node se cierran para dejar ver el nodo nuevo');
      await closeInspectorIfOpen(page);
      const seen = await page.evaluate(key => {
        const s = window.GuioneroStudio.exportState();
        const list = { pages: s.pages, images: s.images, backgrounds: s.backgrounds }[key];
        const id = list[list.length - 1].id, el = document.querySelector('[data-node-id="' + id + '"]'), w = document.getElementById('noteCanvasWrap').getBoundingClientRect();
        if (!el) return { id, missing: true };
        const r = el.getBoundingClientRect(), cx = r.left + Math.min(r.width, 60) / 2, cy = r.top + Math.min(r.height, 40) / 2;
        return { id, inView: cx >= w.left && cx <= w.right && cy >= w.top && cy <= w.bottom, rect: [Math.round(r.left), Math.round(r.top)], wrap: [Math.round(w.left), Math.round(w.top), Math.round(w.width), Math.round(w.height)] };
      }, c.key);
      assert.ok(seen.inView, label + ': el nodo nuevo de ' + c.name + ' aparece en la parte visible ' + JSON.stringify(seen));
      await shot('creado-' + c.name.toLowerCase());
     } catch (error) {
      problems.push(error.message.split('\n')[0]);
      console.log('PROBLEMA ' + label + ': ' + problems[problems.length - 1]);
      await shot('fallo-' + c.name.toLowerCase()).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await page.evaluate(() => { const m = document.getElementById('nodeAddMenu'); if (m) m.hidden = true; });
     }
    }

    // Un dedo real se mueve un poco al tocar. Un toque con ese pequeño movimiento sobre la opción también crea el nodo.
    if (cdp) {
      try {
        await openAddMenu(page, label);
        const b = await page.locator('#noteAddPageChoice').boundingBox();
        const from = { x: b.x + 30, y: b.y + b.height / 2 };
        const before = await counts(page);
        const session = await page.context().newCDPSession(page);
        try {
          await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 5, x: from.x, y: from.y }] });
          for (const dx of [4, 8, 12]) await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 5, x: from.x + dx, y: from.y + dx / 4 }] });
          await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } finally { await session.detach(); }
        await page.waitForFunction(n => window.GuioneroStudio.exportState().pages.length === n + 1, before.pages, { timeout: 3000 }).catch(() => {});
        const after = await counts(page);
        assert.equal(after.pages, before.pages + 1, label + ': un toque con el dedo un poco movido sobre Página crea el nodo ' + JSON.stringify({ before, after }));
        await shot('toque-movido');
      } catch (error) {
        problems.push(error.message.split('\n')[0]);
        console.log('PROBLEMA ' + label + ': ' + problems[problems.length - 1]);
        await page.evaluate(() => { const m = document.getElementById('nodeAddMenu'); if (m) m.hidden = true; });
      }
    }

    await page.waitForTimeout(500); // Las opciones se recogen un momento después de crear el nodo.
    // Sin botones repetidos: página e imagen están en «＋ Nodo», y una conexión se elimina tocando su línea.
    await closeInspectorIfOpen(page);
    const content = page.locator('#noteToolbarContent');
    if (await content.count() && await content.evaluate(el => el.hidden)) await page.locator('#noteToolbarToggle').tap();
    assert.deepEqual((await content.locator('.outline-button:visible').allTextContents()).map(t => t.trim()), ['Ajustar vista', 'Organizar', '＋ Nodo', 'Desconectar nodo'], label + ': las opciones de Node');

    // Conectar la imagen a una página tocando los dos conectores.
    if (!(await content.evaluate(el => el.hidden))) await page.locator('#noteToolbarToggle').tap();
    const ids = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { image: s.images[0].id, page: s.pages[s.pages.length - 1].id }; });
    await page.locator('#noteArrangePages').evaluate(el => el.click());
    await page.locator('#noteFit').evaluate(el => el.click());
    // Bajar la vista para que los conectores no queden bajo el botón de opciones.
    await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); s.camera = { zoom: Math.max(.55, s.camera?.zoom || .8), pan: { x: (s.camera?.pan?.x || 0) + 20, y: (s.camera?.pan?.y || 0) + 90 } }; window.GuioneroStudio.importState(s, { notifyCloud: false }); });
    await page.waitForTimeout(150);
    const outPort = page.locator(`.node-port[data-node-id="${ids.image}"]`).first();
    const inPort = page.locator(`.node-port[data-node-id="${ids.page}"].port-image`).first();
    await outPort.tap({ timeout: 4000 });
    await inPort.tap({ timeout: 4000 });
    await page.waitForFunction(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg), { image: ids.image, pg: ids.page }, { timeout: 4000 });
    await shot('conectado');
    // Tocar la línea pregunta y la elimina; el toque que recoge las opciones no toca lo de debajo.
    const linked = () => page.evaluate(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg), { image: ids.image, pg: ids.page });
    const line = () => page.evaluate(({ image, pg }) => { const i = window.GuioneroStudio.exportState().connections.findIndex(c => c.fromNode === image && c.toNode === pg), l = document.querySelectorAll('.connection-hit')[i], m = l.getScreenCTM(); for (let k = 1; k < 40; k++) { const q = l.getPointAtLength(l.getTotalLength() * k / 40), x = q.x * m.a + m.e, y = q.y * m.d + m.f; if (document.elementFromPoint(x, y) === l) return { x, y }; } return null; }, { image: ids.image, pg: ids.page });
    const at = await line(); assert.ok(at, label + ': la línea se puede tocar');
    let asked = 0, answer = false; page.on('dialog', d => { asked++; if (answer) d.accept(); else d.dismiss(); });
    await page.locator('#noteToolbarToggle').tap(); await page.evaluate(() => { document.getElementById('noteToolbarContent').style.pointerEvents = 'none'; }); await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(900);
    await page.evaluate(() => { document.getElementById('noteToolbarContent').style.pointerEvents = ''; });
    assert.deepEqual([asked, await linked(), await content.evaluate(el => el.hidden)], [0, true, true], label + ': ese toque solo recoge las opciones');
    await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(400); assert.deepEqual([asked, await linked()], [1, true], label + ': pregunta antes');
    answer = true; await page.touchscreen.tap(at.x, at.y); await page.waitForTimeout(400); assert.deepEqual([asked, await linked()], [2, false], label + ': y la elimina');

    assert.deepEqual(problems, [], label + ': todas las opciones del menú crean su nodo');
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Node agregar nodos en teléfono ' + label);
  } catch (error) {
    await shot('error').catch(() => {});
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4177, '127.0.0.1', resolve));
  let failed = false;
  try {
    for (const [type, opts, label, arguments_cdp] of [
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', true],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE', false]
    ]) {
      try { await run(type, opts, label, { cdp: arguments_cdp }); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message.split('\n').slice(0, 14).join('\n')); }
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
