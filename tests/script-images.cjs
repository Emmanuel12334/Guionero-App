'use strict';
/* Imágenes en Script (2026-12-21), en escritorio (Chromium y WebKit), Android 360 e iPhone SE:
   - Una imagen sale como un recuadro pequeño, sin un cuadro grande ni espacio vacío alrededor.
   - Varias imágenes de una página van una al lado de la otra, 3 a lo ancho, y las demás bajan.
   - Las letras de antes y de después quedan cerca: la imagen no deja un hueco grande.
   - Se cambian de puesto desde Script con ‹ y › (y arrastrando en la computadora), el orden se
     guarda en la conexión, así Node y Script muestran lo mismo, y sigue igual al volver a abrir.
   - El texto del guion no cambia al moverlas.
   Capturas en test-results/script-images. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'script-images');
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
const PORT = 4197;
const URL_ROOT = 'http://127.0.0.1:' + PORT + '/';

const BLOCKS = [
  { type: 'CHARACTER', text: 'ENMA' },
  { type: 'PARENTHETICAL', text: '(serio)' },
  { type: 'DIALOGUE', text: 'Te apuesto este vaso a que alguna vez en tu vida tomaste sol.' },
  { type: 'ACTION', text: 'Pausa. Dejas el vaso a un lado como si hubieras ganado.' },
  { type: 'CHARACTER', text: 'ENMA' },
  { type: 'DIALOGUE', text: 'Y hoy hablaremos de algo que todos hemos sufrido o vamos a sufrir... ¡BUSCAR TRABAJO!' }
];
const IMAGES = ['img-a', 'img-b', 'img-c', 'img-d'];
const COLORS = ['#d33', '#3a3', '#33d', '#c90'];

// Estado: una página unida al visor; las imágenes pedidas (y un Merge si withMerge) salen después de la acción.
async function openApp(page, count, withMerge) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL_ROOT, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
  await page.evaluate(({ blocks, ids, colors, count, withMerge }) => {
    const png = (color, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = color; x.fillRect(w * .2, h * .2, w * .6, h * .6); return c.toDataURL('image/png'); };
    const m = window.GuioneroStudio.exportState();
    m.pages = [{ id: 'img-page', created: Date.now(), enabled: true, blocks, visualAfterBlockIndex: 4 }];
    m.pageIds = ['img-page'];
    m.images = ids.slice(0, Math.max(count, withMerge ? 2 : 0)).map((id, i) => ({ id, name: 'Dibujo ' + (i + 1), data: png(colors[i], i % 2 ? 900 : 640, i % 2 ? 500 : 640), enabled: true }));
    m.connections = [{ id: 'img-viewer', type: 'write', fromNode: 'img-page', fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' }];
    ids.slice(0, count).forEach(id => m.connections.push({ id: 'edge-' + id, type: 'visual', fromNode: id, fromPort: 'visual-out', toNode: 'img-page', toPort: 'visual-in' }));
    m.utilityNodes = [];
    if (withMerge) {
      m.utilityNodes.push({ id: 'merge-1', kind: 'merge', mode: 'visual', title: 'Merge', enabled: true, opacity: .55 });
      m.connections.push({ id: 'edge-m-1', type: 'visual', fromNode: ids[0], fromPort: 'visual-out', toNode: 'merge-1', toPort: 'image-in-1' });
      m.connections.push({ id: 'edge-m-2', type: 'visual', fromNode: ids[1], fromPort: 'visual-out', toNode: 'merge-1', toPort: 'image-in-2' });
      m.connections.push({ id: 'edge-merge-1', type: 'composite', fromNode: 'merge-1', fromPort: 'merge-out', toNode: 'img-page', toPort: 'merge-in' });
    }
    m.backgrounds = []; m.orphanConnections = [];
    m.positions = { 'img-page': { x: 80, y: 100 }, viewer: { x: 520, y: 100 } };
    m.viewerManuallyDisconnected = false;
    window.GuioneroStudio.importState(m, { notifyCloud: false });
  }, { blocks: BLOCKS, ids: IMAGES, colors: COLORS, count, withMerge });
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-visual-card').length === n && [...document.querySelectorAll('#script .script-visual-card img')].every(im => im.complete && im.naturalWidth > 0), count + (withMerge ? 1 : 0), { timeout: 10000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.evaluate(() => window.GuioneroScriptPages?.layout?.());
  await page.waitForTimeout(500);
  return errors;
}

function measure() {
  const script = document.getElementById('script'), group = script.querySelector('.script-visual-reference');
  const sr = script.getBoundingClientRect(), ss = getComputedStyle(script);
  const box = el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, width: r.width, height: r.height }; };
  const children = [...script.children];
  const gi = children.indexOf(group);
  const prev = children.slice(0, gi).reverse().find(el => el.classList.contains('script-line') && el.textContent.trim());
  const next = children.slice(gi + 1).find(el => el.classList.contains('script-line') && el.textContent.trim());
  const visibleText = el => [...el.querySelectorAll('figcaption')].filter(f => { const r = f.getBoundingClientRect(); return r.width > 2 && r.height > 2; }).map(f => f.textContent);
  return {
    group: box(group), groupBg: getComputedStyle(group).backgroundColor, groupBorder: getComputedStyle(group).borderTopWidth,
    cards: [...group.querySelectorAll('.script-visual-card')].map(c => ({ edge: c.dataset.edgeId, ...box(c), media: box(c.querySelector('img,canvas')) })),
    visibleCaptions: visibleText(group),
    prev: prev ? { ...box(prev), text: prev.textContent, fontSize: parseFloat(getComputedStyle(prev).fontSize) } : null,
    next: next ? { ...box(next), text: next.textContent, fontSize: parseFloat(getComputedStyle(next).fontSize) } : null,
    contentLeft: sr.left + parseFloat(ss.paddingLeft), contentRight: sr.right - parseFloat(ss.paddingRight),
    text: [...script.querySelectorAll('.script-line')].map(el => el.textContent).join('\n')
  };
}

const order = page => page.evaluate(() => [...document.querySelectorAll('#script .script-visual-card')].map(c => c.dataset.edgeId));

async function run(type, opts, label, { touch, drag }) {
  const browser = await type.launch({ headless: true });
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  const shot = async name => { await page.locator('#paper').screenshot({ path: path.join(shots, label.replace(/\W+/g, '-').toLowerCase() + '-' + name + '.png') }).catch(() => {}); };
  try {
    // 1. Una sola imagen: un recuadro pequeño, nada más.
    let errors = await openApp(page, 1, false);
    let m = await page.evaluate(measure);
    await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
    await shot('1-una');
    const one = m.cards[0];
    assert.ok(one.width <= 172 && one.width >= 60, label + ': una imagen sale pequeña ' + JSON.stringify(one));
    assert.ok(one.media.height <= 135, label + ': el recuadro de la imagen es bajito ' + JSON.stringify(one.media));
    assert.ok(m.group.width <= one.width + 2 && m.group.height <= one.height + 2, label + ': no hay un cuadro grande alrededor de la imagen ' + JSON.stringify({ group: m.group, card: one }));
    assert.equal(m.groupBorder, '0px', label + ': sin marco grande');
    assert.deepEqual(m.visibleCaptions, [], label + ': sin letreros debajo de la imagen');
    assert.ok(m.group.left >= m.contentLeft - 1 && m.group.right <= m.contentRight + 1, label + ': la imagen queda dentro de la hoja');
    assert.equal(await page.locator('#script .script-visual-move-btn').count(), 0, label + ': con una sola imagen no hay flechas para moverla');
    // Las letras quedan cerca: como mucho una línea en blanco y media antes y después.
    const gapAbove = m.group.top - m.prev.bottom, gapBelow = m.next.top - m.group.bottom;
    assert.ok(gapAbove >= 0 && gapAbove <= m.prev.fontSize * 1.6 + 2, label + ': poco espacio entre el texto y la imagen (arriba ' + gapAbove + ')');
    assert.ok(gapBelow >= 0 && gapBelow <= m.next.fontSize * 1.6 + 2, label + ': poco espacio entre la imagen y el texto que sigue (abajo ' + gapBelow + ')');

    // 2. Cuatro imágenes y un Merge: 3 a lo ancho y el resto debajo.
    errors = errors.concat(await openApp(page, 4, true));
    m = await page.evaluate(measure);
    await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
    await shot('2-varias');
    const c = m.cards;
    assert.equal(c.length, 5, label + ': salen las 4 imágenes y el Merge');
    assert.deepEqual(c.map(x => x.edge), ['edge-img-a', 'edge-img-b', 'edge-img-c', 'edge-img-d', 'edge-merge-1'], label + ': orden inicial como antes (imágenes y luego Merge)');
    for (const x of c) assert.ok(x.width <= 172 && x.media.height <= 135, label + ': cada imagen es pequeña ' + JSON.stringify(x));
    assert.ok(Math.abs(c[0].top - c[1].top) < 2 && Math.abs(c[1].top - c[2].top) < 2, label + ': las 3 primeras van una al lado de la otra');
    assert.ok(c[0].right <= c[1].left + 1 && c[1].right <= c[2].left + 1, label + ': de izquierda a derecha');
    assert.ok(c[3].top >= c[0].bottom - 1 && Math.abs(c[3].left - c[0].left) < 2 && Math.abs(c[3].top - c[4].top) < 2, label + ': la cuarta y la quinta bajan a la fila siguiente');
    assert.ok(c[2].right <= m.contentRight + 1, label + ': las 3 caben a lo ancho de la hoja ' + JSON.stringify({ right: c[2].right, content: m.contentRight }));
    assert.ok(m.group.height <= c[0].height + c[3].height + 14, label + ': el grupo no deja espacio vacío ' + JSON.stringify(m.group));
    assert.deepEqual(m.visibleCaptions, [], label + ': sin letreros de Merge ni de nombre debajo de las imágenes');
    const textBefore = m.text;

    // 3. Cambiar de puesto con › desde Script.
    const firstNext = page.locator('#script .script-visual-card').first().locator('.script-visual-move-btn[data-dir="1"]');
    if (!touch) await page.locator('#script .script-visual-card').first().hover();
    else assert.equal(await firstNext.evaluate(b => getComputedStyle(b.parentElement).opacity), '1', label + ': en el teléfono las flechas se ven sin pasar el ratón');
    assert.equal(await page.locator('#script .script-visual-card').first().locator('.script-visual-move-btn[data-dir="-1"]').isVisible(), false, label + ': la primera no tiene flecha hacia atrás');
    if (touch) await firstNext.tap(); else await firstNext.click();
    await page.waitForTimeout(400);
    assert.deepEqual(await order(page), ['edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-img-d', 'edge-merge-1'], label + ': › mueve la imagen un puesto');
    // ‹ sobre el Merge lo pasa delante de la cuarta imagen.
    const mergeCard = page.locator('#script .script-visual-card[data-edge-id="edge-merge-1"]');
    if (!touch) await mergeCard.hover();
    const mergePrev = mergeCard.locator('.script-visual-move-btn[data-dir="-1"]');
    if (touch) await mergePrev.tap(); else await mergePrev.click();
    await page.waitForTimeout(400);
    assert.deepEqual(await order(page), ['edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-merge-1', 'edge-img-d'], label + ': ‹ mueve el Merge un puesto atrás');

    // 4. En la computadora también se arrastra una imagen sobre otra.
    if (drag) {
      await page.locator('#script .script-visual-card[data-edge-id="edge-img-d"]').dragTo(page.locator('#script .script-visual-card[data-edge-id="edge-img-b"]'));
      await page.waitForTimeout(400);
      assert.deepEqual(await order(page), ['edge-img-d', 'edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-merge-1'], label + ': arrastrar la cuarta sobre la primera la pone primero');
    }
    const expected = await order(page);
    m = await page.evaluate(measure);
    assert.equal(m.text, textBefore, label + ': mover imágenes no cambia el texto del guion');
    await shot('3-movidas');

    // 5. El orden queda guardado en las conexiones: Node y Script dicen lo mismo, también al volver.
    const saved = await page.evaluate(() => window.GuioneroStudio.exportState().connections.filter(c => c.toNode === 'img-page' && c.type !== 'write').sort((a, b) => a.scriptOrder - b.scriptOrder).map(c => c.id));
    assert.deepEqual(saved, expected, label + ': el orden se guarda en cada conexión');
    await page.locator('#tabNote').click();
    await page.waitForTimeout(300);
    await page.locator('#tabScript').click();
    await page.waitForTimeout(600);
    assert.deepEqual(await order(page), expected, label + ': al volver de Node siguen en el mismo orden');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    await page.locator('#tabScript').click();
    await page.waitForFunction(() => document.querySelectorAll('#script .script-visual-card').length === 5, null, { timeout: 10000 });
    assert.deepEqual(await order(page), expected, label + ': al volver a abrir Guionero siguen en el mismo orden');

    // 6. Con la hoja en modo nocturno también salen pequeñas.
    await page.evaluate(() => document.getElementById('themeBtn').click());
    await page.waitForFunction(() => document.body.dataset.theme === 'dark');
    await page.waitForTimeout(300);
    m = await page.evaluate(measure);
    for (const x of m.cards) assert.ok(x.width <= 172 && x.media.height <= 135, label + ' (nocturno): cada imagen es pequeña');
    await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
    await shot('4-nocturno');
    await page.evaluate(() => document.getElementById('themeBtn').click());

    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS Imágenes en Script ' + label);
  } catch (error) {
    await shot('error');
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  let failed = false;
  try {
    for (const [type, opts, label, flags] of [
      [chromium, { viewport: { width: 1440, height: 900 } }, 'Escritorio Chromium', { touch: false, drag: true }],
      [webkit, { viewport: { width: 1280, height: 860 } }, 'Escritorio WebKit', { touch: false, drag: false }],
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { touch: true, drag: false }],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE', { touch: true, drag: false }]
    ]) {
      try { await run(type, opts, label, flags); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message.split('\n').slice(0, 14).join('\n')); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
