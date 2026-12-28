'use strict';
/* Paint sin bordes: se puede dibujar en cualquier parte.
   - Un trazo que sale por arriba y por la izquierda de la hoja no se corta: la hoja crece hacia ese lado
     y lo ya dibujado se queda en el mismo sitio de la pantalla.
   - Se puede empezar un trazo lejos de la hoja (en el espacio que antes quedaba fuera).
   - Deshacer después de crecer deja todo donde estaba.
   - Una nota puesta fuera de la hoja queda dentro de la hoja que creció.
   - Muy lejos, la hoja recorta el espacio vacío y no pierde el dibujo.
   Escritorio (Chromium), Android 360 (toques reales por CDP) e iPhone 13 (WebKit). */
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

async function tap(page, selector, kind) {
  const target = page.locator(selector).first();
  await target.waitFor({ state: 'visible' });
  if (kind === 'touch') await target.tap(); else await target.click();
}
async function drag(page, kind, points) {
  if (kind === 'cdp') {
    const cdp = await page.context().newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: points[0].x, y: points[0].y }] });
      for (let k = 1; k < points.length; k++) for (let i = 1; i <= 8; i++) {
        const a = points[k - 1], b = points[k], t = i / 8;
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } finally { await cdp.detach(); }
    return;
  }
  await page.mouse.move(points[0].x, points[0].y);
  await page.mouse.down();
  for (let k = 1; k < points.length; k++) await page.mouse.move(points[k].x, points[k].y, { steps: 8 });
  await page.mouse.up();
}
/* Tinta bajo un punto de la pantalla (máximo de opacidad en un cuadradito), leída del lienzo activo. */
const inkAt = (page, pt, r = 5) => page.evaluate(({ pt, r }) => {
  const c = document.getElementById('paintCanvas'), rect = c.getBoundingClientRect();
  const x = Math.round((pt.x - rect.left) * c.width / rect.width), y = Math.round((pt.y - rect.top) * c.height / rect.height);
  if (x < -r || y < -r || x > c.width + r || y > c.height + r) return -1;
  const x0 = Math.max(0, x - r), y0 = Math.max(0, y - r), w = Math.min(c.width, x + r + 1) - x0, h = Math.min(c.height, y + r + 1) - y0;
  if (w <= 0 || h <= 0) return -1;
  const d = c.getContext('2d').getImageData(x0, y0, w, h).data; let max = 0;
  for (let i = 3; i < d.length; i += 4) max = Math.max(max, d[i]);
  return max;
}, { pt, r });
/* Espera a que la capa termine de cargarse (deshacer la vuelve a cargar; en WebKit tarda) y a que la hoja se asiente. */
const settled = async page => { await page.waitForFunction(() => !window.GuioneroStudio.getPaintSheetInfo().loading, null, { timeout: 10000 }); await page.waitForTimeout(250); };
const sheet = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState(), b = s.boards.find(x => x.id === s.activeBoard), c = document.getElementById('paintCanvas');
  return { w: c.width, h: c.height, bw: b.width, bh: b.height, origin: b.origin, objects: (b.objects || []).map(o => ({ x: o.x, y: o.y, w: o.w, h: o.h })), view: window.GuioneroStudio.getPaintView() };
});
/* Coloca la vista para que el punto (x, y) de la hoja quede en el punto (sx, sy) del visor. */
const lookAt = (page, x, y, sx, sy, zoom, settle = true) => page.evaluate(({ x, y, sx, sy, zoom, settle }) => {
  window.GuioneroStudio.setPaintView(zoom, { x: sx - x * zoom, y: sy - y * zoom });
  if (settle) window.GuioneroStudio.savePaintView();
}, { x, y, sx, sy, zoom, settle });

async function run(browserType, options, label, { tapKind, dragKind }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = name => page.screenshot({ path: path.join(shots, 'infinito-' + label.toLowerCase().replace(/\s+/g, '-') + '-' + name + '.png') });
  try {
    await page.goto('http://127.0.0.1:4177/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);
    await tap(page, '#tabPaint', tapKind);
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await tap(page, '#pfGalleryNew', tapKind);
    await tap(page, '#pfDraw', tapKind);
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    await tap(page, '#pfPenTray [data-pen-tool="pen"]', tapKind);
    // En el teléfono, tocar el lápiz que ya está elegido abre el color: se cierra para dibujar.
    if (await page.locator('#pfColorPop').isVisible()) { await page.keyboard.press('Escape'); await page.locator('#pfColorPop').waitFor({ state: 'hidden' }); }
    await page.evaluate(() => { const s = document.getElementById('paintSize'); s.value = '8'; s.dispatchEvent(new Event('change', { bubbles: true })); });
    const vp = await page.locator('#paintViewport').boundingBox();
    const local = (fx, fy) => ({ x: vp.x + vp.width * fx, y: vp.y + vp.height * fy });

    // 1. La esquina de arriba a la izquierda de la hoja queda en medio de la pantalla (sin crecer todavía).
    const z = 1;
    await lookAt(page, 0, 0, vp.width * 0.55, vp.height * 0.5, z, false);
    const s0 = await sheet(page);
    assert.equal(s0.origin.x, 0, label + ': la hoja nueva empieza sin correrse');
    // Primer trazo dentro de la hoja.
    const a1 = local(0.62, 0.56), a2 = local(0.8, 0.64);
    await page.evaluate(() => { window.__pi = []; for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture']) window.addEventListener(t, e => { const last = window.__pi[window.__pi.length - 1], tag = t + ':' + (e.pointerType || '') + ':' + (e.target.id || e.target.className || e.target.tagName); if (last !== tag) window.__pi.push(tag); }, true); });
    const hit = await page.evaluate(p => { const n = document.elementFromPoint(p.x, p.y); return n ? (n.id || String(n.className) || n.tagName) : null; }, a1);
    await drag(page, dragKind, [a1, a2]);
    await page.waitForTimeout(150);
    const firstInk = await inkAt(page, a2);
    if (!(firstInk > 0)) {
      const diag = await page.evaluate(() => ({ events: window.__pi, mode: document.getElementById('paintMode').value, tool: document.getElementById('paintTool').value, size: document.getElementById('paintSize').value, canvas: (() => { const r = document.getElementById('paintCanvas').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })(), pe: getComputedStyle(document.getElementById('paintCanvas')).pointerEvents, pf: window.GuioneroPaintFreeform.getView() }));
      throw new Error(label + ': el primer trazo se dibuja ' + JSON.stringify({ firstInk, hit, a1, a2, vp, s0, now: await sheet(page), diag, ink1: await inkAt(page, a1, 12) }));
    }
    // 2. Trazo que sale por arriba y por la izquierda de la hoja.
    const b1 = local(0.6, 0.55), b2 = local(0.35, 0.42), b3 = local(0.15, 0.28);
    await drag(page, dragKind, [b1, b2, b3]);
    await page.waitForTimeout(200);
    const s1 = await sheet(page);
    assert.ok(s1.origin.x > 0 && s1.origin.y > 0, label + ': la hoja crece hacia arriba y hacia la izquierda ' + JSON.stringify(s1));
    assert.ok(await inkAt(page, b3) > 0, label + ': la punta del trazo fuera de la hoja original no se corta');
    assert.ok(await inkAt(page, b2) > 0, label + ': el trazo sigue entero fuera de la hoja original');
    assert.ok(await inkAt(page, a2) > 0, label + ': el primer trazo sigue en el mismo sitio de la pantalla');
    await shot('1-crece-arriba-izquierda');

    // 3. Deshacer quita solo el último trazo; lo demás no se mueve en la pantalla.
    await tap(page, '#pfUndo', tapKind);
    await page.waitForTimeout(300);
    await settled(page);
    assert.ok(await inkAt(page, b3) <= 0, label + ': deshacer quita el trazo de fuera');
    assert.ok(await inkAt(page, a2) > 0, label + ': deshacer deja el primer trazo en su sitio');

    // 4. Empezar a dibujar fuera de la hoja, a su derecha (sin que la vista se asiente: la hoja no cubre ese sitio).
    const s2 = await sheet(page);
    const vw = vp.width, vh = vp.height;
    await lookAt(page, s2.w + vw * 0.6, s2.h / 2, vw * 0.5, vh * 0.5, z, false);
    const c1 = local(0.4, 0.45), c2 = local(0.62, 0.55);
    assert.equal(await inkAt(page, c1), -1, label + ': ese sitio está fuera de la hoja antes de dibujar');
    await drag(page, dragKind, [c1, c2]);
    await page.waitForTimeout(200);
    assert.ok(await inkAt(page, c1) > 0 && await inkAt(page, c2) > 0, label + ': se puede empezar un trazo fuera de la hoja');

    // 5. Al asentarse la vista con el lápiz en la mano, la hoja cubre toda la pantalla.
    const s3 = await sheet(page);
    await settled(page);
    await lookAt(page, 0, s3.h / 2, vw * 0.8, vh * 0.5, z, true);
    const cover = await page.waitForFunction(() => {
      const c = document.getElementById('paintCanvas').getBoundingClientRect(), v = document.getElementById('paintViewport').getBoundingClientRect();
      return c.left <= v.left + 1 && c.top <= v.top + 1 && c.right >= v.right - 1 && c.bottom >= v.bottom - 1;
    }, null, { timeout: 3000 }).then(() => true, () => false);
    if (!cover) { const before = await sheet(page), info = await page.evaluate(() => window.GuioneroStudio.getPaintSheetInfo()); throw new Error(label + ': con el lápiz, la hoja cubre lo que se ve ' + JSON.stringify({ before, info, after: await sheet(page), vp })); }
    assert.ok((await sheet(page)).origin.x > s3.origin.x, label + ': la hoja creció hacia la izquierda para cubrir la pantalla');
    await shot('2-cubre-pantalla');

    // 6. Una nota puesta fuera de la hoja queda dentro de la hoja.
    await tap(page, '#pfDone', tapKind);
    await page.locator('#pfPenTray').waitFor({ state: 'hidden' });
    const s4 = await sheet(page);
    await lookAt(page, -500, s4.h / 2, vw * 0.5, vh * 0.5, z, false);
    await tap(page, '#pfAttach', tapKind);
    await tap(page, '#pfAddNote', tapKind);
    await page.waitForTimeout(300);
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(300);
    const s5 = await sheet(page);
    assert.ok(s5.objects.length >= 1, label + ': se añadió la nota');
    for (const o of s5.objects) assert.ok(o.x >= 0 && o.y >= 0 && o.x + o.w <= s5.w && o.y + o.h <= s5.h, label + ': la nota queda dentro de la hoja ' + JSON.stringify({ o, s5 }));
    await shot('3-nota-fuera');

    // 7. Lienzo nuevo, un trazo y otro muy lejos: la hoja recorta el espacio vacío y no pierde el primero.
    await page.evaluate(() => document.getElementById('pfNewBoard').click());
    await page.waitForTimeout(400);
    await tap(page, '#pfDraw', tapKind);
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    const n0 = await sheet(page);
    await lookAt(page, n0.w / 2, n0.h / 2, vw * 0.5, vh * 0.5, z, false);
    const e1 = local(0.45, 0.5), e2 = local(0.55, 0.52);
    await drag(page, dragKind, [e1, e2]);
    await page.waitForTimeout(200);
    const n1 = await sheet(page);
    const abs = { x: n0.w / 2 + vw * 0.05 - n0.origin.x, y: n0.h / 2 + vh * 0.02 - n0.origin.y };
    await lookAt(page, abs.x + n1.origin.x + 3600, abs.y + n1.origin.y + 3000, vw * 0.5, vh * 0.5, z, false);
    const d1 = local(0.42, 0.48), d2 = local(0.58, 0.52);
    await drag(page, dragKind, [d1, d2]);
    await page.waitForTimeout(300);
    const n2 = await sheet(page);
    assert.ok(n2.w * n2.h <= 16e6, label + ': la hoja no pasa del tamaño que aguanta el teléfono ' + JSON.stringify(n2));
    assert.ok(await inkAt(page, d2) > 0, label + ': se dibuja también muy lejos ' + JSON.stringify(n2));
    await lookAt(page, abs.x + n2.origin.x, abs.y + n2.origin.y, vw * 0.5, vh * 0.5, z, false);
    assert.ok(await inkAt(page, local(0.5, 0.5), 8) > 0, label + ': el primer trazo sigue ahí después de recortar ' + JSON.stringify({ n0, n1, n2 }));
    await shot('4-lejos');

    // 8. Lo guardado conserva el dibujo.
    await page.waitForTimeout(400);
    const saved = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(), b = s.boards.find(x => x.id === s.activeBoard); return { w: b.width, h: b.height, data: !!b.layers[0].data, ox: b.layers[0].ox || 0 }; });
    assert.ok(saved.data && saved.ox === 0, label + ': la capa queda guardada ' + JSON.stringify(saved));

    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Paint sin bordes ' + label);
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
    for (const [type, opts, label, flags] of [
      [chromium, { viewport: { width: 1024, height: 720 }, deviceScaleFactor: 1 }, 'Escritorio', { tapKind: 'mouse', dragKind: 'mouse' }],
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { tapKind: 'touch', dragKind: 'cdp' }],
      [webkit, { ...devices['iPhone 13'], viewport: { width: 390, height: 844 } }, 'iPhone 13', { tapKind: 'touch', dragKind: 'mouse' }]
    ]) {
      try { await run(type, opts, label, flags); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message.split('\n').slice(0, 14).join('\n')); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
