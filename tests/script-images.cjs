'use strict';
/* Imágenes en Script (2026-12-21), en escritorio (Chromium y WebKit), Android 360 e iPhone SE:
   - Una imagen sale como un recuadro pequeño, sin un cuadro grande ni espacio vacío alrededor.
   - Varias imágenes de una página van una al lado de la otra, 3 a lo ancho, y las demás bajan.
   - Las letras de antes y de después quedan cerca: la imagen no deja un hueco grande.
   - Se cambian de puesto desde Script con ‹ y › (y arrastrando en la computadora), el orden se
     guarda en la conexión, así Node y Script muestran lo mismo, y sigue igual al volver a abrir.
   - El texto del guion no cambia al moverlas.
   - En el teléfono no se encogen: van las que caben a lo ancho, del mismo tamaño, y las demás bajan.
   - Con el botón «Mover» (o las flechas del teclado) se llevan a otra línea o a otra página;
     la imagen pasa a esa página también en Node. Lo que se cambia en Node se ve en Script.
   - Doble clic (o doble toque) abre la imagen en grande.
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
async function openApp(page, count, withMerge, blocks = BLOCKS, anchor = 4) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL_ROOT, { waitUntil: 'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
  await page.evaluate(({ blocks, ids, colors, count, withMerge, anchor }) => {
    const png = (color, w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.fillStyle = color; x.fillRect(w * .2, h * .2, w * .6, h * .6); return c.toDataURL('image/png'); };
    const m = window.GuioneroStudio.exportState();
    m.pages = [{ id: 'img-page', created: Date.now(), enabled: true, blocks, visualAfterBlockIndex: anchor }];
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
  }, { blocks, ids: IMAGES, colors: COLORS, count, withMerge, anchor });
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-visual-card').length === n && [...document.querySelectorAll('#script .script-visual-card img')].every(im => im.complete && im.naturalWidth > 0), count + (withMerge ? 2 : 0), { timeout: 10000 });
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

async function run(type, opts, label, { touch, drag, dragKind }) {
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

    // 2. Cuatro imágenes y un Merge con dos de ellas: salen una por una, 3 a lo ancho y el resto debajo.
    errors = errors.concat(await openApp(page, 4, true));
    m = await page.evaluate(measure);
    await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
    await shot('2-varias');
    const c = m.cards;
    assert.equal(c.length, 6, label + ': salen las 4 imágenes y las 2 del Merge, cada una por separado');
    assert.deepEqual(c.map(x => x.edge), ['edge-img-a', 'edge-img-b', 'edge-img-c', 'edge-img-d', 'edge-m-1', 'edge-m-2'], label + ': orden inicial como antes (imágenes y luego Merge)');
    for (const x of c) assert.ok(x.width <= 172 && x.media.height <= 135, label + ': cada imagen es pequeña ' + JSON.stringify(x));
    for (const x of c) assert.ok(x.right <= m.contentRight + 1 && x.left >= m.contentLeft - 1, label + ': cada imagen queda dentro de la hoja ' + JSON.stringify(x));
    if (!touch) {
      assert.ok(Math.abs(c[0].top - c[1].top) < 2 && Math.abs(c[1].top - c[2].top) < 2, label + ': las 3 primeras van una al lado de la otra');
      assert.ok(c[0].right <= c[1].left + 1 && c[1].right <= c[2].left + 1, label + ': de izquierda a derecha');
      assert.ok(c[3].top >= c[0].bottom - 1 && Math.abs(c[3].left - c[0].left) < 2 && Math.abs(c[3].top - c[4].top) < 2, label + ': la cuarta y la quinta bajan a la fila siguiente');
      assert.ok(m.group.height <= c[0].height + c[3].height + 14, label + ': el grupo no deja espacio vacío ' + JSON.stringify(m.group));
    } else {
      // En el teléfono no se encogen: todas del mismo tamaño que una sola, y bajan las que no caben.
      for (const x of c) assert.ok(Math.abs(x.width - one.width) < 1.5 && x.width >= 140, label + ': en el teléfono cada imagen conserva su tamaño ' + JSON.stringify({ x: x.width, one: one.width }));
      for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) {
        const a = c[i], b = c[j];
        assert.ok(a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1, label + ': las imágenes no se tapan');
      }
    }
    assert.deepEqual(m.visibleCaptions, [], label + ': sin letreros de Merge ni de nombre debajo de las imágenes');
    const textBefore = m.text;

    // 3. Cambiar de puesto con › desde Script.
    const firstNext = page.locator('#script .script-visual-card').first().locator('.script-visual-move-btn[data-dir="1"]');
    const arrows = () => firstNext.evaluate(b => getComputedStyle(b.parentElement).opacity);
    const pick = async card => { if (touch) await card.tap(); else await card.click(); await page.waitForTimeout(250); };
    assert.equal(await arrows(), '0', label + ': los botones no tapan las imágenes');
    await pick(page.locator('#script .script-visual-card').first());
    for (let i = 0; i < 30 && await arrows() !== '1'; i++) await page.waitForTimeout(100); // Aparecen poco a poco.
    assert.equal(await arrows(), '1', label + ': al tocar la imagen salen sus botones (elegida: ' + await page.evaluate(() => document.querySelectorAll('#script .script-visual-card.is-picked').length) + ')');
    assert.equal(await page.locator('#script .script-visual-card').first().locator('.script-visual-move-btn[data-dir="-1"]').isVisible(), false, label + ': la primera no tiene flecha hacia atrás');
    if (touch) await firstNext.tap(); else await firstNext.click();
    await page.waitForTimeout(400);
    assert.deepEqual(await order(page), ['edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-img-d', 'edge-m-1', 'edge-m-2'], label + ': › mueve la imagen un puesto');
    // ‹ sobre una imagen del Merge la pasa delante de la cuarta imagen.
    const mergeCard = page.locator('#script .script-visual-card[data-edge-id="edge-m-1"]');
    await pick(mergeCard);
    const mergePrev = mergeCard.locator('.script-visual-move-btn[data-dir="-1"]');
    if (touch) await mergePrev.tap(); else await mergePrev.click();
    await page.waitForTimeout(400);
    assert.deepEqual(await order(page), ['edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-m-1', 'edge-img-d', 'edge-m-2'], label + ': ‹ mueve esa imagen un puesto atrás');

    // 4. En la computadora también se arrastra una imagen sobre otra.
    if (drag) {
      await page.locator('#script .script-visual-card[data-edge-id="edge-img-d"]').dragTo(page.locator('#script .script-visual-card[data-edge-id="edge-img-b"]'));
      await page.waitForTimeout(400);
      assert.deepEqual(await order(page), ['edge-img-d', 'edge-img-b', 'edge-img-a', 'edge-img-c', 'edge-m-1', 'edge-m-2'], label + ': arrastrar la cuarta sobre la primera la pone primero');
    }
    const expected = await order(page);
    m = await page.evaluate(measure);
    assert.equal(m.text, textBefore, label + ': mover imágenes no cambia el texto del guion');
    await shot('3-movidas');

    // 5. El orden queda guardado en las conexiones: Node y Script dicen lo mismo, también al volver.
    const saved = await page.evaluate(() => window.GuioneroStudio.exportState().connections.filter(c => c.type === 'visual').sort((a, b) => a.scriptOrder - b.scriptOrder).map(c => c.id));
    assert.deepEqual(saved, expected, label + ': el orden se guarda en cada conexión');
    await page.locator('#tabNote').click();
    await page.waitForTimeout(300);
    await page.locator('#tabScript').click();
    await page.waitForTimeout(600);
    assert.deepEqual(await order(page), expected, label + ': al volver de Node siguen en el mismo orden');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    await page.locator('#tabScript').click();
    await page.waitForFunction(() => document.querySelectorAll('#script .script-visual-card').length === 6, null, { timeout: 10000 });
    assert.deepEqual(await order(page), expected, label + ': al volver a abrir Guionero siguen en el mismo orden');

    // 6. Doble clic (o doble toque) abre la imagen en grande; × la cierra.
    {
      const card = page.locator('#script .script-visual-card[data-kind="image"]').first();
      const small = await card.boundingBox();
      await card.scrollIntoViewIfNeeded();
      await page.evaluate(() => { window.__tapLog = []; for (const t of ['pointerdown', 'pointerup', 'click', 'touchend', 'dblclick']) document.addEventListener(t, e => window.__tapLog.push(t + ':' + (e.pointerType || '') + ':' + (e.target.className || e.target.tagName) + ':' + e.defaultPrevented), true); });
      const cb = await card.boundingBox();
      const px = cb.x + cb.width / 2, py = cb.y + cb.height * 0.42;
      if (touch) { await page.touchscreen.tap(px, py); await page.waitForTimeout(110); await page.touchscreen.tap(px, py); }
      else await page.mouse.dblclick(px, py);
      await page.waitForSelector('#scriptVisualViewer img', { timeout: 3000 }).catch(async () => { throw new Error(label + ': doble clic o doble toque debe abrir la imagen en grande ' + JSON.stringify(await page.evaluate(() => window.__tapLog))); });
      const big = await page.evaluate(() => { const im = document.querySelector('#scriptVisualViewer img'); const r = im.getBoundingClientRect(); return { natural: im.naturalWidth, w: r.width, h: r.height, vw: innerWidth }; });
      assert.ok(big.natural > 0 && (big.w > small.width * 1.6 || big.w > big.vw * .8), label + ': la imagen se ve en grande ' + JSON.stringify({ big, small }));
      await shot('5-grande');
      // Dentro de la imagen grande uno se mueve y hace zoom como en Paint; tocar fuera no la cierra.
      const rect = () => page.evaluate(() => { const r = document.querySelector('#scriptVisualViewer .script-visual-viewer-media').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
      await page.waitForTimeout(500);
      const r0 = await rect();
      const stage = await page.locator('#scriptVisualViewer .script-visual-viewer-stage').boundingBox();
      const from = { x: r0.x + r0.w / 2, y: r0.y + r0.h / 2 }, to = { x: from.x - 50, y: from.y + 35 };
      if (dragKind === 'cdp') {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, ...from }] });
        for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
      } else { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up(); }
      const r1 = await rect();
      assert.ok(Math.abs(r1.x - r0.x + 50) < 6 && Math.abs(r1.y - r0.y - 35) < 6, label + ': arrastrar mueve la imagen grande ' + JSON.stringify({ r0, r1 }));
      const plus = page.locator('#scriptVisualViewer [aria-label="Acercar"]');
      if (touch) await plus.tap(); else await plus.click();
      const r2 = await rect();
      assert.ok(r2.w > r1.w * 1.4, label + ': + acerca la imagen ' + JSON.stringify({ r1, r2 }));
      if (dragKind === 'cdp') {
        // Pellizcar con dos dedos acerca la imagen.
        const c = { x: stage.x + stage.width / 2, y: stage.y + stage.height / 2 };
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: c.x - 30, y: c.y }, { id: 2, x: c.x + 30, y: c.y }] });
        for (let i = 1; i <= 8; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: c.x - 30 - i * 8, y: c.y }, { id: 2, x: c.x + 30 + i * 8, y: c.y }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
        const r3 = await rect();
        assert.ok(r3.w > r2.w * 1.5, label + ': pellizcar acerca la imagen ' + JSON.stringify({ r2, r3 }));
      } else if (touch) {
        // WebKit de teléfono no tiene rueda en Playwright: + otra vez.
        await plus.tap();
        const r3 = await rect();
        assert.ok(r3.w > r2.w * 1.4, label + ': + acerca otra vez ' + JSON.stringify({ r2, r3 }));
      } else {
        await page.mouse.move(stage.x + stage.width / 2, stage.y + stage.height / 2);
        await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control');
        await page.waitForTimeout(100);
        const r3 = await rect();
        assert.ok(r3.w > r2.w * 1.5, label + ': Ctrl + rueda acerca la imagen ' + JSON.stringify({ r2, r3 }));
      }
      // Un toque en el fondo oscuro ya no la cierra: solo la ×.
      const corner = { x: stage.x + 12, y: stage.y + stage.height / 2 };
      if (touch) await page.touchscreen.tap(corner.x, corner.y); else await page.mouse.click(corner.x, corner.y);
      await page.waitForTimeout(250);
      assert.equal(await page.locator('#scriptVisualViewer').count(), 1, label + ': tocar fuera de la imagen no la cierra');
      await shot('5b-grande-con-zoom');
      const close = page.locator('#scriptVisualViewer .script-visual-viewer-close');
      if (touch) await close.tap(); else await close.click();
      await page.waitForTimeout(200);
      assert.equal(await page.locator('#scriptVisualViewer').count(), 0, label + ': × cierra la imagen grande');
    }

    // 7. Mover las imágenes a otra línea y a otra página con el botón «Mover».
    {
      const LONG = [{ type: 'SCENE', text: 'INT. CUARTO - NOCHE' }];
      for (let i = 1; i <= 70; i++) LONG.push({ type: 'ACTION', text: 'Acción ' + i + ' del guion para llenar varias hojas.' });
      errors = errors.concat(await openApp(page, 2, false, LONG, 2));
      await page.waitForFunction(() => window.GuioneroStudio.exportState().pages.length >= 2, null, { timeout: 8000 }).catch(() => {});
      await page.waitForTimeout(500);
      const info = () => page.evaluate(() => {
        const g = document.querySelector('#script .script-visual-reference');
        let prev = g.previousElementSibling; while (prev && !prev.classList.contains('script-line')) prev = prev.previousElementSibling;
        let next = g.nextElementSibling; while (next && !next.classList.contains('script-line')) next = next.nextElementSibling;
        const s = window.GuioneroStudio.exportState();
        return { pageId: g.dataset.pageId, prevText: prev ? prev.textContent : null, prevPage: prev ? prev.dataset.pageId : null, nextPage: next ? next.dataset.pageId : null, edges: s.connections.filter(c => c.type === 'visual' && c.toPort === 'visual-in').map(c => c.toNode), pages: s.pages.map(p => p.id), groups: document.querySelectorAll('#script .script-visual-reference').length,
          text: [...document.querySelectorAll('#script .script-line')].map(el => el.textContent).filter(t => t.trim()).join('\n') };
      });
      let st = await info();
      assert.ok(st.pages.length >= 2, label + ': el guion largo tiene varias páginas ' + JSON.stringify(st.pages));
      const firstPage = st.pageId, textBeforeMove = st.text;
      assert.equal(st.prevText, 'Acción 1 del guion para llenar varias hojas.', label + ': la imagen empieza después de la acción 1');
      const handle = page.locator('#script .script-visual-reference .script-visual-handle');
      // En el teléfono, los botones del grupo salen al tocar una imagen; cada una tiene su mano siempre a la vista.
      if (touch) { assert.equal(await page.locator('#script .script-visual-hand').first().isVisible(), true); await page.locator('#script .script-visual-card').last().tap(); await handle.waitFor({ state: 'visible' }); }
      // Teclado: flecha abajo la baja una línea.
      await handle.focus();
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(500);
      st = await info();
      assert.equal(st.prevText, 'Acción 2 del guion para llenar varias hojas.', label + ': flecha abajo baja la imagen una línea');
      // Arrastre: mantener presionado «Mover» y soltar en la segunda página.
      await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
      await page.waitForTimeout(150);
      if (!touch) { await page.locator('#script .script-visual-reference .script-visual-card').first().hover(); await page.waitForTimeout(200); assert.equal(await handle.evaluate(b => getComputedStyle(b).pointerEvents), 'auto', label + ': al pasar el cursor por la imagen aparece «Mover»'); }
      if (touch && !await handle.isVisible()) { await page.waitForTimeout(600); await page.locator('#script .script-visual-card').last().tap(); }
      const hb = await handle.boundingBox();
      assert.ok(hb && hb.width > 20, label + ': el botón «Mover» se ve ' + JSON.stringify(hb));
      const start = { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 };
      const scrollToTarget = () => page.evaluate(pg => {
        const all = [...document.querySelectorAll('#script .script-line')];
        const other = all.find(el => el.dataset.pageId && el.dataset.pageId !== pg).dataset.pageId;
        const lines = all.filter(el => el.dataset.pageId === other && el.textContent.trim());
        const t = lines[Math.min(10, lines.length - 1)]; const ws = document.getElementById('workspace'); const r = t.getBoundingClientRect(), wr = ws.getBoundingClientRect();
        ws.scrollTo({ top: ws.scrollTop + r.top - wr.top - wr.height / 2, behavior: 'instant' });
        const r2 = t.getBoundingClientRect(); return { y: r2.top + 2, x: r2.left + 20, text: t.textContent };
      }, firstPage);
      let target;
      if (dragKind === 'cdp') {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: start.x, y: start.y }] });
        for (let i = 1; i <= 4; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: start.x, y: start.y + i * 6 }] });
        target = await scrollToTarget();
        for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: 1, x: start.x, y: start.y + (target.y - start.y) * i / 6 }] });
        await page.waitForTimeout(80);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
      } else {
        await page.mouse.move(start.x, start.y); await page.waitForTimeout(200); await page.mouse.down();
        await page.mouse.move(start.x, start.y + 30, { steps: 4 });
        target = await scrollToTarget();
        await page.mouse.move(start.x, target.y, { steps: 8 });
        await page.waitForTimeout(80);
        await page.mouse.up();
      }
      await page.waitForTimeout(900);
      st = await info();
      assert.equal(st.groups, 1, label + ': sigue habiendo un solo grupo de imágenes');
      assert.notEqual(st.pageId, firstPage, label + ': la imagen pasó a otra página ' + JSON.stringify({ st, target }));
      assert.ok(st.pageId === st.prevPage || st.pageId === st.nextPage, label + ': la imagen está en la página de las líneas donde se soltó ' + JSON.stringify({ page: st.pageId, prev: st.prevPage, next: st.nextPage }));
      assert.ok(st.edges.length === 2 && st.edges.every(id => id === st.pageId), label + ': en Node la imagen está conectada a la página nueva ' + JSON.stringify(st.edges));
      assert.equal(st.text, textBeforeMove, label + ': mover la imagen no cambia el texto');
      await page.locator('#tabNote').click();
      await page.waitForTimeout(400);
      const foot = await page.evaluate(id => document.querySelector(`.note-node[data-node-id="${id}"] .node-foot`)?.textContent || '', st.pageId);
      await page.locator('#tabScript').click();
      await page.waitForTimeout(600);
      assert.match(foot, /2 ref\. visual/, label + ': el nodo de la página nueva en Node cuenta las imágenes ' + foot);
      await page.locator('#script .script-visual-reference').scrollIntoViewIfNeeded();
      await shot('6-otra-pagina');
      // Lo que se cambia en Node se ve en Script: conectar las imágenes a la primera página otra vez.
      await page.evaluate(pg => { const s = window.GuioneroStudio.exportState(); s.connections.forEach(c => { if (c.type === 'visual' && c.toPort === 'visual-in') c.toNode = pg; }); const p1 = s.pages.find(p => p.id === pg); if (p1) p1.visualAfterBlockIndex = 2; window.GuioneroStudio.importState(s, { notifyCloud: false }); }, firstPage);
      await page.locator('#tabScript').click();
      await page.waitForTimeout(700);
      st = await info();
      assert.equal(st.pageId, firstPage, label + ': al conectarlas en Node a la página 1, Script las muestra en la página 1');
    }

    // 8. Con la hoja en modo nocturno también salen pequeñas.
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
      [chromium, { viewport: { width: 1440, height: 900 } }, 'Escritorio Chromium', { touch: false, drag: true, dragKind: 'mouse' }],
      [webkit, { viewport: { width: 1280, height: 860 } }, 'Escritorio WebKit', { touch: false, drag: false, dragKind: 'mouse' }],
      [chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360', { touch: true, drag: false, dragKind: 'cdp' }],
      [webkit, { ...devices['iPhone SE'] }, 'iPhone SE', { touch: true, drag: false, dragKind: 'mouse' }]
    ]) {
      try { await run(type, opts, label, flags); } catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message.split('\n').slice(0, 14).join('\n')); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
