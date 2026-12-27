'use strict';
/* Pinceles artísticos de Paint (2026-12-27), en escritorio, Android e iPhone:
   - Los diez están en la bandeja y en el menú con su muestra, y el borrador sigue a la vista.
   - Cada uno pinta con el color elegido, distinto de los demás, y un toque deja una marca.
   - Deshacer quita el trazo y dos dedos a mitad de un trazo lo cancelan.
   Capturas en test-results/paint-brushes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'paint-brushes');
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});
const PORT = 4206;

const NAMES = { charcoal: 'Carboncillo', graphite: 'Grafito', ink: 'Tinta', calligraphy: 'Caligrafía', watercolor: 'Acuarela', oil: 'Óleo', drybrush: 'Pincel seco', spray: 'Aerosol', crayon: 'Crayón', splatter: 'Salpicadura' };
// Cuánto hay pintado en el lienzo y de qué color.
const painted = page => page.evaluate(() => {
  const c = document.getElementById('paintCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0, full = 0, r = 0, g = 0, b = 0, sum = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) { const a = d[i]; n++; if (a > 250) full++; r += d[i - 3] * a; g += d[i - 2] * a; b += d[i - 1] * a; sum += a; }
  return { n, solid: n ? full / n : 0, color: sum ? [r / sum, g / sum, b / sum].map(Math.round) : null };
});
async function run(browserType, options, label) {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext(options), page = await context.newPage(), errors = [], touch = !!options.hasTouch;
    const press = selector => touch ? page.locator(selector).tap() : page.locator(selector).click();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroPaintFreeform && window.GuioneroStudioBooting !== true);
    await press('#tabPaint'); await page.evaluate(() => document.getElementById('pfGalleryNew').click()); await press('#pfDraw');
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    assert.deepEqual(await page.evaluate(() => window.GuioneroBrushes.list.map(b => [b.tool, b.label])), Object.entries(NAMES), label + ': los diez pinceles');
    const inView = selector => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(), t = document.getElementById('pfPenTray').getBoundingClientRect(); return r.left >= t.left - 1 && r.right <= t.right + 1; }, selector);
    for (const s of ['#pfBrushes', '[data-pen-tool="pen"]', '[data-pen-tool="eraser"]', '#pfColor']) assert.ok(await inView(s), label + ': ' + s + ' a la vista');

    // El menú: los diez con su nombre y su muestra.
    await press('#pfBrushes');
    await page.waitForFunction(() => { const list = [...document.querySelectorAll('.pf-brush-card canvas')]; return list.length === 10 && list.every(c => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v)); }, null, { timeout: 15000 });
    assert.deepEqual(await page.locator('.pf-brush-card span').allTextContents(), Object.values(NAMES), label + ': nombres del menú');
    await page.screenshot({ path: path.join(shots, label.toLowerCase().replace(/\W+/g, '-') + '-menu.png') });
    await press('.pf-brush-card[data-brush="oil"]');
    assert.equal(await page.locator('#paintTool').inputValue(), 'oil', label + ': se elige desde el menú');
    assert.equal(await page.locator('#pfColorPop').isVisible(), false, label + ': el menú se cierra al elegir');
    await page.waitForTimeout(500);
    assert.ok(await inView('[data-pen-tool="oil"]'), label + ': la bandeja muestra el pincel elegido');

    // Cada uno pinta con su color y a su manera.
    await page.evaluate(() => { const c = document.getElementById('paintColor'); c.value = '#c2255c'; c.dispatchEvent(new Event('change')); });
    const v = await page.locator('#paintViewport').boundingBox(), x0 = v.x + 60, y0 = v.y + v.height * .42, looks = new Set();
    for (const tool of Object.keys(NAMES)) {
      await page.evaluate(t => document.querySelector('[data-pen-tool="' + t + '"]').click(), tool);
      const before = await painted(page);
      await page.mouse.move(x0, y0); await page.mouse.down();
      for (let i = 1; i <= 16; i++) await page.mouse.move(x0 + i * 14, y0 + Math.sin(i / 3) * 16);
      await page.mouse.up();
      const m = await painted(page);
      assert.ok(before.n === 0 && m.n > 300, label + ' ' + tool + ': pinta ' + JSON.stringify(m));
      const target = [194, 37, 92], off = Math.max(...m.color.map((c, i) => Math.abs(c - target[i])));
      assert.ok(off < 45, label + ' ' + tool + ': usa el color elegido ' + JSON.stringify(m.color));
      looks.add(m.n + '|' + m.solid.toFixed(4));
      await press('#pfUndo');
      await page.waitForFunction(() => { const c = document.getElementById('paintCanvas'); return !c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(x => x); }, null, { timeout: 5000 });
      await page.mouse.move(x0 + 80, y0); await page.mouse.down(); await page.mouse.up();
      assert.ok((await painted(page)).n > 3, label + ' ' + tool + ': un toque deja una marca');
      await press('#pfUndo');
      await page.waitForFunction(() => { const c = document.getElementById('paintCanvas'); return !c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(x => x); }, null, { timeout: 5000 });
    }
    assert.equal(looks.size, 10, label + ': cada pincel deja un trazo distinto: ' + [...looks]);

    // Un trazo cancelado (dos dedos para mover el lienzo) no deja nada a medias.
    await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + 60, y0 + 10, { steps: 5 });
    await page.evaluate(() => window.GuioneroStudio.cancelPaintStroke());
    await page.mouse.move(x0 + 120, y0, { steps: 4 }); await page.mouse.up();
    assert.equal((await painted(page)).n, 0, label + ': cancelar limpia el trazo');
    assert.equal(await page.evaluate(() => window.GuioneroBrushes.active()), false);

    // Los pinceles de antes siguen igual.
    await page.evaluate(() => document.querySelector('[data-pen-tool="pen"]').click());
    await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x0 + 100, y0, { steps: 6 }); await page.mouse.up();
    assert.ok((await painted(page)).n > 100, label + ': el lápiz de siempre sigue pintando');
    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label + ': diez pinceles artísticos');
  } finally { await browser.close(); }
}
(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    await run(chromium, { viewport: { width: 1366, height: 768 } }, 'Escritorio');
    await run(webkit, { viewport: { width: 1366, height: 768 } }, 'Escritorio Safari');
    await run(chromium, { ...devices['Pixel 7'] }, 'Android');
    await run(webkit, { ...devices['iPhone 13'] }, 'iPhone 13');
    await run(webkit, { ...devices['iPhone SE'] }, 'iPhone SE');
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
