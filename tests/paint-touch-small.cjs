'use strict';
/* Paint en teléfonos pequeños: gestos con los dedos y que todo quepa en la pantalla.
   - Un dedo dibuja formas en cualquier dirección sin mover la página.
   - Un dedo nunca mueve el lienzo; dos dedos sí.
   - Mantener presionado un objeto lo mueve; deslizar sin mantener no lo mueve.
   - Los cuadros de texto nuevos se ajustan a lo escrito.
   - Menús y la barra del objeto seleccionado quedan dentro de la pantalla.
   Android pequeño (Chromium, 360×640) con toques reales por CDP e iPhone SE (WebKit). */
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

const objects = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState();
  return (s.boards.find(x => x.id === s.activeBoard)?.objects || []).map(o => ({ id: o.id, kind: o.kind, shape: o.shape, x: o.x, y: o.y, w: o.w, h: o.h, text: o.text }));
});
const view = page => page.evaluate(() => window.GuioneroStudio.getPaintView());
const scrollState = page => page.evaluate(() => ({
  y: window.scrollY, root: document.scrollingElement?.scrollTop || 0,
  pane: Math.round(document.getElementById('panePaint').getBoundingClientRect().top)
}));

/* Toques reales de Chromium. Cada dedo lleva su propio id. */
async function touch(page, steps) {
  const cdp = await page.context().newCDPSession(page);
  try {
    for (const step of steps) {
      if (step.wait) { await page.waitForTimeout(step.wait); continue; }
      if (step.probe) { step.probe.push(await page.evaluate(() => {
        const r = window.__pfProbe || {};
        return { moving: window.GuioneroStudio.isPaintObjectMoving?.(), begin: r.begin, mode: document.getElementById('paintMode').value, pf: window.GuioneroPaintFreeform.getView() };
      })); continue; }
      await cdp.send('Input.dispatchTouchEvent', { type: step.type, touchPoints: step.points || [] });
    }
  } finally { await cdp.detach(); }
}
const line = (id, from, to, n = 10) => Array.from({ length: n }, (_, i) => ({ type: 'touchMove', points: [{ id, x: from.x + (to.x - from.x) * (i + 1) / n, y: from.y + (to.y - from.y) * (i + 1) / n }] }));
const oneFingerDrag = (from, to, { hold = 0 } = {}) => [
  { type: 'touchStart', points: [{ id: 1, ...from }] },
  ...(hold ? [{ wait: hold }] : []),
  ...line(1, from, to),
  { type: 'touchEnd' }
];

async function assertInside(page, selector, label, hasText = '') {
  const info = await page.evaluate(({ sel, hasText }) => {
    const tabs = document.querySelector('.studio-tabs');
    const tabsTop = tabs && getComputedStyle(tabs).position === 'fixed' ? tabs.getBoundingClientRect().top : innerHeight;
    return [...document.querySelectorAll(sel)].filter(n => n.getClientRects().length && (!hasText || n.textContent.includes(hasText))).map(n => {
      const r = n.getBoundingClientRect();
      return { name: n.getAttribute('aria-label') || n.textContent.trim().slice(0, 30), l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, bottom: Math.min(innerHeight, tabsTop) };
    });
  }, { sel: selector, hasText });
  assert.ok(info.length, label + ': hay elementos visibles para ' + selector);
  for (const x of info) {
    assert.ok(x.l >= -1 && x.r <= x.vw + 1 && x.t >= -1 && x.b <= x.bottom + 1, label + ': "' + x.name + '" se sale de la pantalla ' + JSON.stringify(x));
  }
  return info;
}

async function run(browserType, options, label, { cdp }) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const shot = name => page.screenshot({ path: path.join(shots, 'small-' + label.toLowerCase().replace(/\s+/g, '-') + '-' + name + '.png') });
  try {
    await page.goto('http://127.0.0.1:4176/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);
    await page.locator('#tabPaint').tap();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });

    // Galería: el menú ⋯ de una tarjeta cabe entero, con Eliminar visible por encima de las pestañas.
    await page.locator('#pfGalleryNew').tap();
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    await page.locator('#pfBack').tap();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await page.waitForTimeout(150);
    await page.locator('#pfBoardList .pf-board-more').last().tap();
    await page.locator('#pfMenu').waitFor({ state: 'visible' });
    await page.locator('#pfMenu .pf-menu-item:has-text("Eliminar")').scrollIntoViewIfNeeded();
    await assertInside(page, '#pfMenu', label + ' menú de la tarjeta');
    await assertInside(page, '#pfMenu .pf-menu-item', label + ' Eliminar en el menú de la tarjeta', 'Eliminar');
    await shot('1-menu-tarjeta');
    await page.keyboard.press('Escape');
    await page.locator('#pfBoardList .pf-board-open').first().tap();
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    await assertInside(page, '#panePaint .pf-float > *', label + ' botones del lienzo');

    // Texto: el cuadro nuevo se ajusta a lo escrito.
    await page.locator('#pfText').tap();
    const textBox = page.locator('.paint-text-object .paint-text-content[contenteditable="true"]').last();
    await textBox.waitFor({ state: 'visible' });
    await page.keyboard.type('Hola');
    let text = (await objects(page)).filter(o => o.kind === 'text').pop();
    const shortW = text.w;
    assert.ok(text.h < text.w, label + ': el cuadro de "Hola" es más ancho que alto');
    await page.keyboard.type(' a todos los personajes');
    text = (await objects(page)).filter(o => o.kind === 'text').pop();
    assert.ok(text.w > shortW * 1.8, label + ': el cuadro crece con el texto (' + shortW + ' -> ' + text.w + ')');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Segunda línea');
    const taller = (await objects(page)).filter(o => o.kind === 'text').pop();
    assert.ok(taller.h > text.h * 1.6, label + ': una línea nueva hace el cuadro más alto');
    await page.evaluate(() => document.activeElement?.blur());
    await page.locator('#pfSelectionBar').waitFor({ state: 'visible' });
    await assertInside(page, '#pfSelectionBar .pf-icon-button', label + ' barra del texto seleccionado');
    assert.ok(await page.locator('#pfSelectionBar [aria-label="Eliminar"]').isVisible(), label + ': Eliminar se ve en la barra del texto');
    await shot('2-texto');

    // Rectángulo dibujado de arriba hacia abajo: crea una forma y la página no se mueve.
    await page.locator('#pfLibrary').tap();
    await page.locator('#pfMenu .pf-menu-item:has-text("Rectángulo")').tap();
    await page.locator('#pfPenTray').waitFor({ state: 'visible' });
    const vp = await page.locator('#paintViewport').boundingBox();
    const before = await scrollState(page);
    const from = { x: vp.x + vp.width * 0.3, y: vp.y + vp.height * 0.25 };
    const to = { x: vp.x + vp.width * 0.7, y: vp.y + vp.height * 0.5 };
    if (cdp) await touch(page, oneFingerDrag(from, to));
    else { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 10 }); await page.mouse.up(); }
    await page.waitForTimeout(150);
    const shapes = (await objects(page)).filter(o => o.kind === 'shape');
    assert.equal(shapes.length, 1, label + ': el rectángulo dibujado hacia abajo queda como forma');
    assert.ok(shapes[0].w > 20 && shapes[0].h > 20, label + ': la forma tiene ancho y alto');
    assert.deepEqual(await scrollState(page), before, label + ': la aplicación no se desplaza al dibujar hacia abajo');
    await page.locator('#pfDone').tap();
    await page.locator('#pfPenTray').waitFor({ state: 'hidden' });

    if (cdp) {
      // Un dedo en un espacio vacío no mueve el lienzo.
      const v0 = await view(page);
      const empty = { x: vp.x + vp.width * 0.15, y: vp.y + vp.height * 0.8 };
      await touch(page, oneFingerDrag(empty, { x: empty.x + 80, y: empty.y - 120 }));
      const v1 = await view(page);
      assert.deepEqual(v1.pan, v0.pan, label + ': un dedo no mueve el lienzo');

      // Dos dedos sí lo mueven.
      const a = { x: vp.x + vp.width * 0.35, y: vp.y + vp.height * 0.7 }, b = { x: vp.x + vp.width * 0.65, y: vp.y + vp.height * 0.7 };
      const twoFinger = [{ type: 'touchStart', points: [{ id: 1, ...a }, { id: 2, ...b }] }];
      for (let i = 1; i <= 8; i++) twoFinger.push({ type: 'touchMove', points: [{ id: 1, x: a.x + i * 6, y: a.y - i * 10 }, { id: 2, x: b.x + i * 6, y: b.y - i * 10 }] });
      twoFinger.push({ type: 'touchEnd' });
      await touch(page, twoFinger);
      const v2 = await view(page);
      assert.ok(Math.abs(v2.pan.y - v1.pan.y) > 40, label + ': dos dedos mueven el lienzo (' + v1.pan.y + ' -> ' + v2.pan.y + ')');
      assert.ok(Math.abs(v2.zoom - v1.zoom) < 0.05, label + ': mover con dos dedos sin separarlos no cambia el zoom');

      // Deslizar sobre la forma sin mantener: no se mueve.
      const shapeEl = page.locator('.paint-shape-object').first();
      let box = await shapeEl.boundingBox();
      const center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const s0 = (await objects(page)).find(o => o.kind === 'shape');
      await touch(page, oneFingerDrag(center, { x: center.x + 60, y: center.y + 40 }));
      const s1 = (await objects(page)).find(o => o.kind === 'shape');
      assert.equal(s1.x, s0.x, label + ': deslizar sin mantener no mueve la forma');

      // Mantener presionado y arrastrar: la forma se mueve.
      await page.evaluate(() => {
        window.__pfEvents = [];
        for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'contextmenu', 'dragstart', 'lostpointercapture']) {
          window.addEventListener(type, e => { const last = window.__pfEvents[window.__pfEvents.length - 1]; const tag = type + (e.defaultPrevented ? '!' : ''); if (last !== tag) window.__pfEvents.push(tag); }, true);
        }
      });
      box = await shapeEl.boundingBox();
      const c2 = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.evaluate(() => {
        const st = window.GuioneroStudio, orig = st.beginPaintObjectMove;
        window.__pfProbe = {};
        st.beginPaintObjectMove = (...args) => { const r = orig(...args); window.__pfProbe.begin = { args: args.slice(0, 2), r }; return r; };
      });
      const hit = await page.evaluate(({ x, y }) => { const n = document.elementFromPoint(x, y); return n ? (n.id || n.getAttribute('class') || n.tagName) : null; }, c2);
      const probes = [];
      const steps = oneFingerDrag(c2, { x: c2.x + 50, y: c2.y + 30 }, { hold: 450 });
      steps.splice(2, 0, { probe: probes });
      steps.splice(5, 0, { probe: probes });
      await touch(page, steps);
      await page.waitForTimeout(100);
      const s2 = (await objects(page)).find(o => o.kind === 'shape');
      const zoom = (await view(page)).zoom;
      assert.ok(Math.abs((s2.x - s1.x) * zoom - 50) < 12 && Math.abs((s2.y - s1.y) * zoom - 30) < 12, label + ': mantener y arrastrar mueve la forma ' + JSON.stringify({ s1, s2, zoom, events: await page.evaluate(() => window.__pfEvents), hit, probes }));
      await page.locator('#pfSelectionBar').waitFor({ state: 'visible' });
      await assertInside(page, '#pfSelectionBar .pf-icon-button', label + ' barra de la forma seleccionada');

      // La esquina cambia el tamaño.
      const handle = page.locator('.paint-shape-object .paint-transform-handle.se').first();
      const hb = await handle.boundingBox();
      const hc = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 };
      await touch(page, oneFingerDrag(hc, { x: hc.x + 40, y: hc.y + 40 }));
      const s3 = (await objects(page)).find(o => o.kind === 'shape');
      assert.ok(s3.w > s2.w + 20 / zoom, label + ': arrastrar la esquina agranda la forma');
      await shot('3-forma');

      // Mantener presionado el texto también lo mueve.
      const textEl = page.locator('.paint-text-object').first();
      const tb = await textEl.boundingBox();
      const tc = { x: tb.x + Math.min(30, tb.width / 2), y: tb.y + tb.height / 2 };
      const t0 = (await objects(page)).find(o => o.kind === 'text');
      await touch(page, oneFingerDrag(tc, { x: tc.x + 30, y: tc.y + 60 }, { hold: 450 }));
      const t1 = (await objects(page)).find(o => o.kind === 'text');
      assert.ok(t1.y > t0.y, label + ': mantener y arrastrar mueve el cuadro de texto');
    }

    // Enviar a Node sigue funcionando.
    await page.evaluate(() => window.GuioneroStudio.clearPaintSelection());
    await page.locator('#pfShare').tap();
    await page.locator('#pfMenu').waitFor({ state: 'visible' });
    await assertInside(page, '#pfMenu .pf-menu-item', label + ' menú Compartir');
    await page.locator('#pfSendBoard').tap();
    await page.waitForFunction(() => document.getElementById('paneNote').classList.contains('active'), null, { timeout: 8000 });

    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Paint en teléfono pequeño ' + label);
  } catch (error) {
    await shot('error').catch(() => {});
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4176, '127.0.0.1', resolve));
  try {
    await run(chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { cdp: true });
    await run(webkit, { ...devices['iPhone SE'] }, 'iPhone SE', { cdp: false });
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
