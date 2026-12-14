'use strict';
/* Node en el teléfono: agregar nodos con toques.
   - "＋ Nodo" abre el menú y cada opción (Página, Imagen, Background, Merge) crea su nodo con un toque.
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
  return { pages: s.pages.length, images: s.images.length, backgrounds: s.backgrounds.length, merges: (s.utilityNodes || []).length, connections: s.connections.length };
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

async function run(browserType, options, label) {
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
      { id: '#noteAddBackgroundChoice', key: 'backgrounds', name: 'Background' },
      { id: '#noteAddMergeChoice', key: 'merges', name: 'Merge' }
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
        const v = { pages: s.pages.length, images: s.images.length, backgrounds: s.backgrounds.length, merges: (s.utilityNodes || []).length }[key];
        return v === n + 1;
      }, { key: c.key, n: before[c.key] }, { timeout: 4000 }).catch(() => {});
      const after = await counts(page);
      assert.equal(after[c.key], before[c.key] + 1, label + ': un toque en ' + c.name + ' crea el nodo ' + JSON.stringify({ before, after }));
      assert.equal(await page.locator('#nodeAddMenu').isVisible(), false, label + ': el menú se cierra después de crear ' + c.name);
      await shot('creado-' + c.name.toLowerCase());
     } catch (error) {
      problems.push(error.message.split('\n')[0]);
      console.log('PROBLEMA ' + label + ': ' + problems[problems.length - 1]);
      await shot('fallo-' + c.name.toLowerCase()).catch(() => {});
      await page.keyboard.press('Escape').catch(() => {});
      await page.evaluate(() => { const m = document.getElementById('nodeAddMenu'); if (m) m.hidden = true; });
     }
    }

    // El botón "＋ Importar imagen" de las opciones también crea un nodo de imagen.
    await closeInspectorIfOpen(page);
    const content = page.locator('#noteToolbarContent');
    if (await content.count() && await content.evaluate(el => el.hidden)) await page.locator('#noteToolbarToggle').tap();
    await page.locator('#noteImport').scrollIntoViewIfNeeded();
    const beforeImport = await counts(page);
    const chooser = page.waitForEvent('filechooser', { timeout: 4000 });
    await page.locator('#noteImport').tap({ timeout: 4000 });
    await (await chooser).setFiles({ name: 'foto-2.png', mimeType: 'image/png', buffer: PNG });
    await page.waitForFunction(n => window.GuioneroStudio.exportState().images.length === n + 1, beforeImport.images, { timeout: 4000 });

    // Conectar la imagen a una página tocando los dos conectores.
    if (!(await content.evaluate(el => el.hidden))) await page.locator('#noteToolbarToggle').tap();
    const ids = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { image: s.images[0].id, page: s.pages[s.pages.length - 1].id }; });
    await page.locator('#noteFit').evaluate(el => el.click());
    await page.waitForTimeout(150);
    const outPort = page.locator(`.node-port[data-node-id="${ids.image}"]`).first();
    const inPort = page.locator(`.node-port[data-node-id="${ids.page}"].port-image`).first();
    await outPort.tap({ timeout: 4000 });
    await inPort.tap({ timeout: 4000 });
    await page.waitForFunction(({ image, pg }) => window.GuioneroStudio.exportState().connections.some(c => c.fromNode === image && c.toNode === pg), { image: ids.image, pg: ids.page }, { timeout: 4000 });
    await shot('conectado');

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
    for (const [type, opts, label] of [
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360'],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE']
    ]) {
      try { await run(type, opts, label); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message); }
    }
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
