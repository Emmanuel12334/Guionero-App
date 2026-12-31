'use strict';
/* Imágenes puestas desde Script y Paint, Node con teclado y la barra de escritura (2026-12-30):
   - Arrastrar una imagen de la computadora la deja en esa línea, unida a su página en Node y en un lienzo nuevo de Paint.
   - Una página puede tener imágenes en varios sitios, y siguen ahí al recargar.
   - Alinear a la izquierda, centro o derecha se guarda. «Mover» es solo una mano.
   - «Agregar imagen» y pegar una captura la ponen en la línea del cursor.
   - «Incrustación automática» pone el lienzo en la línea del último cambio en Script.
   - De varias imágenes juntas se lleva una sola a otra línea, a otra página o junto a otra, y Node cambia con ella.
   - Merge ya no existe: los guiones que lo tenían se abren con sus imágenes unidas directo a su página, y las ramas de escritura en orden.
   - Con una imagen elegida, Supr o Retroceso la borra de Script, de Node y de Paint (solo su lienzo), sin mover la hoja. Ctrl+Z la devuelve.
   - Node se ordena y se pone al día solo.
   - Al dibujar en el lienzo de una imagen, cambia también en Node y en Script.
   - Shift+D duplica, Supr elimina, Ctrl+Z lo devuelve, Ctrl+C y Ctrl+V copian. En el teléfono, botones al tocar el nodo.
   - Organizar pone las imágenes a la izquierda de su página, sin que nada quede encima de nada.
   - La barra de escritura no se va al bajar por el guion, y todo cabe en una portátil.
   Capturas en test-results/imagenes. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(__dirname, '..'), shots = path.join(root, 'test-results', 'imagenes'), PORT = 4197;
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAICAIAAABPmPnhAAAAFElEQVR4nGP8z4APMOGVHbHSDAwAQSwBD3mWZ/YAAAAASUVORK5CYII=', 'base64');
const state = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState(), order = [...new Set([...document.querySelectorAll('#script .script-line')].map(l => l.dataset.pageId))];
  const near = (el, dir) => { let n = el[dir]; while (n && !n.classList.contains('script-line')) n = n[dir]; return n?.textContent || ''; };
  return {
    groups: [...document.querySelectorAll('#script .script-visual-reference')].map(g => ({ page: g.dataset.pageId, align: g.dataset.align, images: g.querySelectorAll('img').length, prev: near(g, 'previousElementSibling'), next: near(g, 'nextElementSibling') })),
    edges: s.connections.filter(c => c.type === 'visual').map(c => ({ from: c.fromNode, to: c.toNode })), order,
    images: s.images.map(i => ({ id: i.id, board: i.sourceBoardId })), boards: s.boards.map(b => ({ id: b.id, objects: b.objects.length })), pages: s.pages.map(p => p.id), selected: document.querySelector('.note-node.selected')?.dataset.nodeId || null, positions: s.positions
  };
});
async function load(page) {
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroPaintFreeform);
  await page.waitForTimeout(500);
}
const fill = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState();
  s.pages[0].blocks = [{ type: 'SCENE', text: 'INT. CUARTO - NOCHE' }, ...Array.from({ length: 70 }, (_, i) => ({ type: 'ACTION', text: 'Línea ' + (i + 1) + ' del guion.' }))];
  window.GuioneroStudio.importState(s);
}).then(() => page.waitForFunction(() => window.GuioneroStudio.exportState().pages.length > 1)).then(() => page.waitForTimeout(500));
const fileEvent = (page, kind, text, half = 'bottom') => page.evaluate(({ kind, text, half, b64 }) => {
  const f = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'foto del parque.png', { type: 'image/png' }), dt = new DataTransfer(); dt.items.add(f);
  const line = [...document.querySelectorAll('#script .script-line')].find(l => l.textContent === text); line.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = line.getBoundingClientRect(), o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 30, clientY: half === 'bottom' ? r.bottom - 1 : r.top + 1 };
  if (kind === 'paste') { const ev = new Event('paste', { bubbles: true, cancelable: true }); ev.clipboardData = dt; line.dispatchEvent(ev); return; }
  line.dispatchEvent(new DragEvent('dragover', o)); const mark = !!document.querySelector('.script-visual-drop-line'); line.dispatchEvent(new DragEvent('drop', o)); return mark;
}, { kind, text, half, b64: PNG.toString('base64') });
const caretAt = (page, text) => page.evaluate(t => {
  const line = [...document.querySelectorAll('#script .script-line')].find(l => l.textContent === t); line.scrollIntoView({ block: 'center', behavior: 'instant' });
  document.getElementById('script').focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(line); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
}, text);
const wait = (page, n) => page.waitForFunction(k => document.querySelectorAll('#script .script-visual-card').length === k, n, { timeout: 8000 }).then(() => page.waitForTimeout(700));

async function desktop() {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1366, height: 620 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const shot = name => page.screenshot({ path: path.join(shots, name + '.png') }).catch(() => {});
  try {
    await load(page); await fill(page);
    // La barra de escritura.
    await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 900, behavior: 'instant' }));
    const rail = await page.evaluate(() => { const out = [...document.querySelectorAll('.script-rail button:not(.shade-swatch)')].filter(b => { const r = b.getBoundingClientRect(); return !r.width || r.top < 0 || r.bottom > innerHeight; }).map(b => b.id || b.textContent); return { out, types: [...document.querySelectorAll('.script-rail-types button')].map(b => b.innerText.trim()) }; });
    assert.deepEqual(rail.out, [], 'toda la barra se ve al bajar, sin cortarse en una portátil');
    assert.deepEqual(rail.types, ['Escena', 'Acción', 'Personaje', 'Parentética', 'Diálogo', 'Transición', 'Intro']);
    // La lista de proyectos se abre por encima de la barra.
    await page.click('.guionero-project-trigger'); await page.waitForTimeout(200);
    assert.deepEqual(await page.evaluate(() => { const m = document.querySelector('.guionero-project-menu'), r = m.getBoundingClientRect(), bad = []; for (let x = r.left + 4; x < r.right - 2; x += 15) for (let y = r.top + 4; y < r.bottom - 2; y += 15) if (!m.contains(document.elementFromPoint(x, y))) bad.push([x, y]); return bad; }), [], 'nada tapa la lista de proyectos');
    await page.keyboard.press('Escape');
    // Un cambio que llega de otro dispositivo no mueve la pantalla, tampoco si fue más arriba.
    for (const [where, top] of [['Línea 70 del guion.', 1500], ['Línea 2 del guion.', 1500], ['Línea 2 del guion.', 99999]]) { // Al final del guion era donde más se notaba.
      await page.evaluate(y => document.getElementById('workspace').scrollTo({ top: y, behavior: 'instant' }), top); await page.waitForTimeout(400);
      const jump = await page.evaluate(async text => {
        const ws = document.getElementById('workspace'), script = document.getElementById('script'), top = ws.getBoundingClientRect().top;
        const seen = [...script.children].find(l => l.getBoundingClientRect().top > top + 60), at = seen.getBoundingClientRect().top; let worst = 0, on = true;
        const look = () => { const el = seen.isConnected ? seen : [...script.children].find(l => l.textContent === seen.textContent); worst = Math.max(worst, el ? Math.abs(el.getBoundingClientRect().top - at) : 9999); if (on) requestAnimationFrame(look); }; requestAnimationFrame(look);
        const rec = window.GuioneroProjectLibraryAPI.snapshot(); let n = 0;
        for (const p of rec.studio.pages) for (const b of p.blocks) if (b.text === text) { b.text += ' Con algo más escrito desde el teléfono, bastante largo, para que ocupe otra línea.'; delete b.html; n++; }
        rec.localState.blocks = rec.studio.pages.flatMap(p => p.blocks);
        await window.GuioneroProjectLibraryAPI.applyLive(rec);
        await new Promise(r => setTimeout(r, 1200)); on = false;
        return { n, worst: Math.round(worst), shown: script.textContent.includes('Con algo más escrito desde el teléfono') };
      }, where);
      assert.ok(jump.n === 1 && jump.shown && jump.worst <= 2, 'la pantalla no da tirones: ' + JSON.stringify([where, jump]));
      await fill(page);
    }
    await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 900, behavior: 'instant' }));
    await caretAt(page, 'Línea 5 del guion.');
    await page.waitForFunction(() => document.querySelector('.script-rail [data-script-type="ACTION"]').getAttribute('aria-pressed') === 'true');
    await page.click('.script-rail [data-script-type="DIALOGUE"]');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#script .script-line')].find(l => l.textContent === 'Línea 5 del guion.').dataset.type), 'DIALOGUE', 'el botón cambia la línea del cursor');
    assert.equal(await page.getAttribute('.script-rail [data-script-type="DIALOGUE"]', 'aria-pressed'), 'true', 'y queda marcado');
    await page.click('#scriptUndoBtn');
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#script .script-line')].find(l => l.textContent === 'Línea 5 del guion.').dataset.type), 'ACTION', 'Deshacer lo devuelve');
    await page.waitForTimeout(500);

    // Arrastrar desde la computadora, a dos sitios de la misma página y a otra.
    assert.equal(await fileEvent(page, 'drop', 'Línea 5 del guion.'), true, 'se ve la raya de dónde va a quedar'); await wait(page, 1);
    await fileEvent(page, 'drop', 'Línea 12 del guion.', 'top'); await wait(page, 2);
    await fileEvent(page, 'drop', 'Línea 50 del guion.'); await wait(page, 3);
    let s = await state(page);
    const spots = s.groups.map(g => [g.prev, g.next].join(' | '));
    assert.deepEqual(spots, ['Línea 5 del guion. | Línea 6 del guion.', 'Línea 11 del guion. | Línea 12 del guion.', 'Línea 50 del guion. | Línea 51 del guion.'], 'cada imagen queda donde se soltó');
    assert.equal(s.groups[0].page, s.groups[1].page); assert.notEqual(s.groups[0].page, s.groups[2].page);
    assert.deepEqual(s.edges.map(e => e.to), s.groups.map(g => g.page), 'en Node cada una está unida a su página exacta');
    assert.ok(s.images.every(i => s.boards.find(b => b.id === i.board)?.objects === 1), 'cada una tiene su lienzo en Paint');
    // Mano y alineación.
    const first = page.locator('#script .script-visual-reference').first();
    await first.scrollIntoViewIfNeeded(); await first.hover();
    assert.equal((await first.locator('.script-visual-handle').innerText()).trim(), '', '«Mover» es solo la mano');
    // Los botones solo salen al hacer clic en la imagen, y se van al tocar o escribir en otra parte.
    const tools = () => page.evaluate(() => [...document.querySelectorAll('#script .script-visual-tools')].filter(t => getComputedStyle(t).opacity !== '0').length);
    await page.waitForTimeout(250); assert.equal(await tools(), 0, 'pasar por encima no enseña los botones');
    const pick = async g => { await g.locator('.script-visual-card').first().click(); await page.waitForTimeout(250); };
    await pick(first); assert.equal(await tools(), 1, 'un clic en la imagen los enseña');
    await page.locator('#script .script-line', { hasText: 'Línea 7 del guion.' }).click(); await page.waitForTimeout(250); assert.equal(await tools(), 0, 'tocar otra línea los quita');
    await pick(first); await page.evaluate(() => document.getElementById('script').dispatchEvent(new InputEvent('input', { bubbles: true }))); await page.waitForTimeout(250); assert.equal(await tools(), 0, 'escribir los quita');
    await pick(first);
    for (const [align, side] of [['center', 0], ['right', 1], ['left', -1]]) {
      await first.locator('[data-align-to="' + align + '"]').click();
      const gap = await first.evaluate(g => { const r = g.getBoundingClientRect(), p = document.getElementById('script'), b = p.getBoundingClientRect(), cs = getComputedStyle(p); return { l: r.left - b.left - parseFloat(cs.paddingLeft), r: b.right - parseFloat(cs.paddingRight) - r.right }; });
      assert.ok(side === 0 ? Math.abs(gap.l - gap.r) < 3 && gap.l > 40 : side > 0 ? gap.r < 3 && gap.l > 40 : gap.l < 3 && gap.r > 40, align + ': ' + JSON.stringify(gap));
    }
    await pick(page.locator('#script .script-visual-reference').nth(1)); await page.locator('#script .script-visual-reference').nth(1).locator('[data-align-to="right"]').click();
    await shot('1-script');
    // Botón y pegar, en la línea del cursor.
    await caretAt(page, 'Línea 20 del guion.');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#scriptImageBtn')]);
    await chooser.setFiles({ name: 'dibujo.png', mimeType: 'image/png', buffer: PNG }); await wait(page, 4);
    await caretAt(page, 'Línea 60 del guion.'); await fileEvent(page, 'paste', 'Línea 60 del guion.'); await wait(page, 5);
    s = await state(page);
    assert.ok(s.groups.some(g => g.prev === 'Línea 20 del guion.') && s.groups.some(g => g.prev === 'Línea 60 del guion.'), 'botón y pegar: ' + JSON.stringify(s.groups));
    // Se queda igual al recargar.
    await page.waitForTimeout(1500); await load(page); await page.waitForTimeout(800);
    const again = await state(page);
    assert.deepEqual(again.groups.map(g => [g.prev, g.align, g.images]), s.groups.map(g => [g.prev, g.align, g.images]), 'al recargar, mismos sitios y alineación');

    // Paint: incrustación automática en la última línea tocada.
    await caretAt(page, 'Línea 33 del guion.'); await page.waitForTimeout(100);
    await page.click('#tabPaint'); await page.click('#pfGalleryNew'); await page.waitForTimeout(400);
    await page.click('#pfShare'); await page.click('#pfEmbedBoard'); await page.waitForTimeout(500);
    assert.equal((await state(page)).images.length, 5, 'un lienzo vacío no se incrusta');
    await page.click('#pfDraw'); await page.waitForTimeout(300);
    const vp = await page.locator('#paintViewport').boundingBox(), cx = vp.x + vp.width / 2, cy = vp.y + vp.height / 2;
    await page.mouse.move(cx - 60, cy - 40); await page.mouse.down(); await page.mouse.move(cx + 60, cy + 40, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(300);
    await page.click('#pfDone'); await page.click('#pfShare');
    assert.ok(await page.locator('#pfSendBoard').isVisible(), '«Mandar a Node» sigue ahí');
    await page.click('#pfEmbedBoard'); await wait(page, 6);
    s = await state(page);
    const embedded = s.groups.find(g => g.prev === 'Línea 33 del guion.');
    assert.ok(embedded, 'el lienzo queda en la línea del último cambio: ' + JSON.stringify(s.groups));
    assert.equal(s.edges.at(-1).to, embedded.page, 'y unido a esa página en Node');
    assert.equal(await page.getAttribute('#tabScript', 'aria-selected'), 'true');

    // Node.
    await page.click('#tabNote'); await page.waitForTimeout(400); await page.click('#noteArrangePages'); await page.waitForTimeout(400); await shot('2-node');
    const layout = await page.evaluate(() => {
      const s = window.GuioneroStudio.exportState(), box = [...document.querySelectorAll('.note-node')].map(n => ({ id: n.dataset.nodeId, x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight }));
      const over = []; for (const a of box) for (const b of box) if (a.id < b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) over.push(a.id + ' ' + b.id);
      const by = id => box.find(b => b.id === id);
      return { over, wrong: s.connections.filter(c => c.type === 'visual').filter(c => { const a = by(c.fromNode), b = by(c.toNode); return a.x + a.w > b.x || a.y < b.y || a.y - b.y > 900; }).length, x: document.querySelectorAll('.image-node button:not(.node-port)').length };
    });
    assert.deepEqual(layout, { over: [], wrong: 0, x: 0 }, 'cada imagen a la izquierda de su página, nada encimado y sin × en los nodos');
    const node = page.locator('.image-node').first(), id = await node.getAttribute('data-node-id'), count = async () => (await state(page)).images.length;
    await node.locator('.note-node-head').click();
    await page.keyboard.press('Shift+D'); assert.equal(await count(), 7, 'Shift+D duplica');
    assert.notEqual((await state(page)).selected, id, 'y deja elegida la copia');
    await page.keyboard.press('Delete'); assert.equal(await count(), 6, 'Supr elimina');
    await node.locator('.note-node-head').click(); await page.keyboard.press('Delete'); assert.equal(await count(), 5);
    const edges = (await state(page)).edges.length;
    await page.keyboard.press('Control+z'); s = await state(page);
    assert.ok(s.images.some(i => i.id === id) && s.edges.length === edges + 1, 'Ctrl+Z devuelve el nodo con su conexión');
    await page.locator('.note-node[data-node-id="' + id + '"] .note-node-head').click();
    await page.keyboard.press('Control+c'); await page.keyboard.press('Control+v'); await page.waitForTimeout(200);
    assert.equal(await count(), 7, 'Ctrl+C y Ctrl+V copian el nodo');
    const pages = (await state(page)).pages.length;
    await page.locator('.page-node .note-node-head').first().click(); await page.keyboard.press('Shift+D');
    assert.equal((await state(page)).pages.length, pages + 1, 'también las páginas');
    await page.keyboard.press('Delete'); await page.waitForTimeout(300); assert.equal((await state(page)).pages.length, pages);
    // Rueda y arrastre: el punto bajo el cursor no se mueve, y las líneas siguen al nodo.
    const w = await page.locator('#noteCanvasWrap').boundingBox(), at = { x: w.x + 400, y: w.y + 200 };
    const world = () => page.evaluate(p => { const m = new DOMMatrix(getComputedStyle(document.getElementById('noteWorld')).transform), r = document.getElementById('noteCanvasWrap').getBoundingClientRect(); return { z: m.a, x: (p.x - r.left - m.e) / m.a, y: (p.y - r.top - m.f) / m.a }; }, at);
    await page.mouse.move(at.x, at.y); const a = await world(); for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -100); await page.waitForTimeout(700); const b = await world();
    assert.ok(b.z > a.z * 1.4 && Math.hypot(a.x - b.x, a.y - b.y) < 1.5, 'zoom hacia el cursor ' + JSON.stringify([a, b]));
    await page.click('#noteFit'); await page.waitForTimeout(200);
    const head = await page.locator('.note-node[data-node-id="' + id + '"] .note-node-head').boundingBox();
    await page.mouse.move(head.x + 10, head.y + 4); await page.mouse.down(); await page.mouse.move(head.x + 60, head.y + 50, { steps: 6 }); await page.waitForTimeout(60);
    const off = () => page.evaluate(nid => { const p = document.querySelector('.note-node[data-node-id="' + nid + '"] .node-port').getBoundingClientRect(); return Math.min(...[...document.querySelectorAll('.connection-handle')].map(h => { const r = h.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - p.left - p.width / 2, r.top + r.height / 2 - p.top - p.height / 2); })); }, id);
    assert.ok(await off() < 2, 'la línea va con el nodo mientras se arrastra'); await page.mouse.up(); await page.waitForTimeout(100); assert.ok(await off() < 2);
    const moved = (await state(page)).positions[id]; await page.waitForTimeout(1500); await load(page);
    assert.deepEqual((await state(page)).positions[id], moved, 'la posición queda guardada');
    assert.deepEqual(errors, []); console.log('PASS Imágenes, Node y barra en computadora');
  } catch (e) { await shot('error-computadora'); throw e; } finally { await browser.close(); }
}

// Siete imágenes en una página y tres en un Merge de los de antes (dos entradas y salida a la entrada amarilla).
async function merge() {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1366, height: 900 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const shot = name => page.screenshot({ path: path.join(shots, name + '.png') }).catch(() => {});
  const cards = () => page.evaluate(() => { const s = window.GuioneroStudio.exportState(), near = (el, d) => { let n = el[d]; while (n && !n.classList.contains('script-line')) n = n[d]; return n?.textContent || ''; }; return Object.fromEntries([...document.querySelectorAll('#script .script-visual-card')].map(c => { const g = c.closest('.script-visual-reference'), e = s.connections.find(x => x.id === c.dataset.edgeId); return [c.dataset.nodeId, { page: g.dataset.pageId, prev: near(g, 'previousElementSibling'), mates: g.querySelectorAll('.script-visual-card').length, at: [...c.parentElement.children].indexOf(c), to: e.toNode }]; })); });
  const drag = async (from, x, y) => { await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(from.x + 12, from.y + 12, { steps: 2 }); await page.mouse.move(x, y, { steps: 8 }); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(900); };
  const lineBox = t => page.evaluate(t => { const r = [...document.querySelectorAll('#script .script-line')].find(l => l.textContent === t).getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height * .8 }; }, t);
  const card = id => page.locator('#script .script-visual-card[data-node-id="' + id + '"]');
  const hand = async id => { await card(id).click(); const b = await card(id).locator('.script-visual-hand').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  try {
    await load(page); await fill(page);
    const [first] = await page.evaluate(src => {
      const s = window.GuioneroStudio.exportState(), flow = [...new Set([...document.querySelectorAll('#script .script-line')].map(l => l.dataset.pageId))], one = flow[0], two = flow[1];
      s.pages.find(p => p.id === one).visualAfterBlockIndex = 3; s.pages.find(p => p.id === two).visualAfterBlockIndex = 6;
      for (let i = 1; i <= 7; i++) { s.images.push({ id: 'im' + i, name: 'Foto ' + i, data: src, enabled: true }); s.connections.push({ id: 'e' + i, type: 'visual', fromNode: 'im' + i, fromPort: 'visual-out', toNode: one, toPort: 'visual-in' }); }
      s.utilityNodes.push({ id: 'mg', kind: 'merge', mode: 'visual', title: 'Merge', enabled: true, opacity: .55 });
      for (let i = 1; i <= 2; i++) { s.images.push({ id: 'mi' + i, name: 'M' + i, data: src, enabled: true }); s.connections.push({ id: 'me' + i, type: 'visual', fromNode: 'mi' + i, fromPort: 'visual-out', toNode: 'mg', toPort: 'image-in-' + i }); }
      s.connections.push({ id: 'ml', type: 'composite', fromNode: 'mg', fromPort: 'merge-out', toNode: two, toPort: 'merge-in' });
      window.GuioneroStudio.importState(s); return [one];
    }, 'data:image/png;base64,' + PNG.toString('base64'));
    await page.waitForTimeout(900);
    let c = await cards();
    const second = c.mi1.page; assert.equal(c.im4.mates, 7); assert.notEqual(second, first); assert.equal(c.mi1.mates, 2, 'el Merge de antes se abre y enseña sus imágenes por separado');
    // Una de las siete, a otra línea de la misma página.
    await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 0, behavior: 'instant' }));
    await card('im1').hover(); await shot('3-siete');
    let to = await lineBox('Línea 4 del guion.');
    await drag(await hand('im4'), to.x, to.y); c = await cards();
    assert.deepEqual([c.im4.prev, c.im4.mates, c.im1.mates, c.im1.prev], ['Línea 4 del guion.', 1, 6, 'Línea 2 del guion.'], 'sale solo esa y las otras no se mueven');
    // Otra, a la página 2: Node cambia su conexión.
    await page.setViewportSize({ width: 1366, height: 2700 }); await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 0, behavior: 'instant' })); await page.waitForTimeout(700);
    const far = await page.evaluate(two => { const l = [...document.querySelectorAll('#script .script-line')].filter(l => l.dataset.pageId === two && l.textContent)[9]; const r = l.getBoundingClientRect(); return { text: l.textContent, x: r.left + 20, y: r.top + r.height * .8, h: innerHeight }; }, second);
    assert.ok(far.y < far.h, 'la segunda página se ve para la prueba ' + JSON.stringify(far));
    await drag(await hand('im6'), far.x, far.y); c = await cards();
    assert.deepEqual([c.im6.page, c.im6.to, c.im6.prev, c.im1.mates], [second, second, far.text, 5], 'pasa a la página 2 en Script y en Node');
    // Junto a las del Merge.
    const m2 = await card('mi2').boundingBox(); await drag(await hand('im7'), m2.x + 4, m2.y + m2.height / 2); c = await cards();
    assert.deepEqual([c.im7.page, c.im7.mates, c.im7.at], [second, 3, 1], 'se mete entre las otras dos');
    // Una de las que venían del Merge: unida directo a su página, y a otra si se lleva allí.
    await drag(await hand('mi1'), far.x, far.y - 70); c = await cards();
    assert.deepEqual([c.mi1.page, c.mi1.to, c.mi1.mates], [second, second, 1], 'se mueve sola dentro de su página');
    to = await lineBox('Línea 8 del guion.'); const mb = await card('mi1').boundingBox(); await drag({ x: mb.x + mb.width / 2, y: mb.y + mb.height / 2 }, to.x, to.y); c = await cards();
    assert.deepEqual([c.mi1.page, c.mi1.to, c.mi1.prev, c.mi2.to], [first, first, 'Línea 8 del guion.', second], 'en otra página se une a ella, arrastrando la imagen');
    await page.setViewportSize({ width: 1366, height: 900 }); await page.waitForTimeout(700);
    const seen = await cards(); await page.waitForTimeout(1200); await load(page); await page.waitForTimeout(700); assert.deepEqual(await cards(), seen, 'todo sigue igual al recargar');
    // Node: ya no hay Merge, ni botones que sobraban.
    await page.click('#tabNote'); await page.waitForTimeout(600); await shot('4-node');
    assert.deepEqual(await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return [s.utilityNodes.length, s.connections.filter(c => c.type === 'composite' || c.fromNode === 'mg' || c.toNode === 'mg').length, document.querySelectorAll('#noteAddMergeChoice,#noteRebuild,#noteZoomIn,#noteZoomOut,.merge-node').length]; }), [0, 0, 0]);
    await page.click('#tabScript'); await page.waitForTimeout(900);
    assert.deepEqual(await cards(), seen, 'y en Script salen las mismas imágenes en los mismos sitios');
    // Paint: dibujar en el lienzo de una imagen la cambia en Node y en Script.
    await fileEvent(page, 'drop', 'Línea 9 del guion.'); await page.waitForTimeout(1200);
    const live = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(), im = s.images.at(-1); return { id: im.id, board: im.sourceBoardId, data: im.data }; });
    await page.click('#tabPaint'); await page.waitForTimeout(300); if (!await page.locator('#pfGallery').isVisible()) await page.click('#pfBack');
    await page.locator('.pf-board-card[data-board-id="' + live.board + '"] .pf-board-open').click(); await page.click('#pfDraw'); await page.waitForTimeout(300);
    const vp = await page.locator('#paintViewport').boundingBox(); await page.mouse.move(vp.x + vp.width / 2 - 50, vp.y + 200); await page.mouse.down(); await page.mouse.move(vp.x + vp.width / 2 + 50, vp.y + 260, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200); await page.click('#pfDone');
    await page.click('#tabScript'); await page.waitForFunction(l => window.GuioneroStudio.exportState().images.find(i => i.id === l.id).data !== l.data, live, { timeout: 8000 }); await page.waitForTimeout(300);
    assert.ok(await page.evaluate(id => document.querySelector('#script .script-visual-card[data-node-id="' + id + '"] img').src === window.GuioneroStudio.exportState().images.find(i => i.id === id).data, live.id), 'Script enseña lo dibujado');
    assert.deepEqual(errors, []); console.log('PASS Una imagen sola, Merge de antes y Paint al día');
  } catch (e) { await shot('error-merge'); throw e; } finally { await browser.close(); }
}

// Borrar imágenes desde Script, y Node que se ordena y se pone al día solo.
async function cleanup() {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1366, height: 620 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const shot = name => page.screenshot({ path: path.join(shots, name + '.png') }).catch(() => {});
  const all = () => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { images: s.images.map(i => i.id), boards: s.boards.map(b => b.id), of: Object.fromEntries(s.images.map(i => [i.id, i.sourceBoardId])), edges: s.connections.filter(c => c.type === 'visual').length, text: [...document.querySelectorAll('#script .script-line')].map(l => l.textContent).join('|').replace(/\|+$/, '') }; });
  const top = () => page.evaluate(() => Math.round(document.getElementById('workspace').scrollTop)), group = n => page.locator('#script .script-visual-reference').nth(n);
  const cardOf = id => page.locator('#script .script-visual-card[data-node-id="' + id + '"]');
  try {
    await load(page); await fill(page);
    // La misma foto dos veces: son dos imágenes, cada una con su lienzo. El cursor queda al final del guion, lejos.
    await fileEvent(page, 'drop', 'Línea 5 del guion.'); await wait(page, 1); await fileEvent(page, 'drop', 'Línea 14 del guion.'); await wait(page, 2);
    await caretAt(page, 'Línea 70 del guion.'); await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 120, behavior: 'instant' })); await page.waitForTimeout(700);
    const was = await all(), [one, two] = was.images, at = await top();
    await cardOf(one).click(); await page.keyboard.press('Delete'); await page.waitForTimeout(900);
    let now = await all();
    assert.deepEqual([now.images, now.edges, now.boards.includes(was.of[one]), now.boards.includes(was.of[two])], [[two], 1, false, true], 'se va de Script, de Node y su lienzo de Paint; la igual se queda');
    assert.equal(now.text, was.text, 'el texto del guion no cambia'); assert.equal(await top(), at, 'la hoja no se mueve');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(900); now = await all();
    assert.deepEqual([now.images, now.boards, now.edges, now.text], [was.images, was.boards, 2, was.text], 'Ctrl+Z devuelve la imagen, su lienzo y su sitio'); assert.equal((await state(page)).groups[0].prev, 'Línea 5 del guion.'); assert.equal(await top(), at);
    await page.locator('#script .script-line', { hasText: 'Línea 8 del guion.' }).click(); await cardOf(one).click(); await page.keyboard.press('Backspace'); await page.waitForTimeout(500);
    assert.deepEqual((await all()).images, [two], 'con Retroceso también'); assert.equal((await all()).text, was.text);
    await page.click('#scriptUndoBtn'); await page.waitForTimeout(500); assert.equal((await all()).images.length, 2, 'y el botón Deshacer');
    // Sin imagen elegida, Supr borra texto como siempre.
    await caretAt(page, 'Línea 8 del guion.'); await page.locator('#script .script-line', { hasText: 'Línea 8 del guion.' }).click(); await page.keyboard.press('End'); await page.keyboard.press('Backspace'); await page.waitForTimeout(300);
    assert.equal((await all()).images.length, 2); assert.ok((await all()).text.includes('Línea 8 del guion|')); await page.keyboard.type('.');
    // Un dibujo hecho a mano, puesto en el guion con «Incrustación automática», no se borra de Paint.
    await page.evaluate(id => { const s = window.GuioneroStudio.exportState(), im = s.images.find(i => i.id === id), b = s.boards.find(x => x.id === im.sourceBoardId); delete b.madeFor; b.name = 'Mi dibujo'; b.objects = []; window.GuioneroStudio.importState(s); }, two); await page.waitForTimeout(800);
    await cardOf(two).click(); await page.keyboard.press('Delete'); await page.waitForTimeout(500); now = await all();
    assert.deepEqual([now.images, now.boards.includes(was.of[two])], [[one], true], 'el dibujo de la persona se queda en Paint');
    // Al recargar sigue borrada.
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow()); await load(page); await page.waitForTimeout(700); assert.deepEqual((await all()).images, [one]);

    // Node se ordena solo: nada encimado y las páginas en filas, de izquierda a derecha.
    await page.click('#tabNote'); await page.waitForTimeout(700);
    const order = () => page.evaluate(() => { const box = [...document.querySelectorAll('.note-node')].map(n => ({ id: n.dataset.nodeId, page: n.classList.contains('page-node'), x: n.offsetLeft, y: n.offsetTop, w: n.offsetWidth, h: n.offsetHeight })), over = []; for (const a of box) for (const b of box) if (a.id < b.id && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) over.push(a.id + ' ' + b.id); const s = window.GuioneroStudio.exportState(), by = id => box.find(b => b.id === id); let bad = 0; for (const c of s.connections) { const a = by(c.fromNode), b = by(c.toNode); if (c.type === 'visual' ? a.x >= b.x : !(b.x > a.x && b.y === a.y || b.y > a.y)) bad++; } return { over, bad, pages: box.filter(b => b.page).length }; });
    let o = await order(); assert.deepEqual([o.over, o.bad], [[], 0], 'ordenado al abrir ' + JSON.stringify(o)); await shot('5-orden');
    // Una imagen alta unida desde Node empuja texto a otra hoja: las páginas se ponen al día sin tocar nada.
    const before = await page.evaluate(() => window.GuioneroStudio.exportState().pages.map(p => p.blocks.length));
    await page.evaluate(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 900; const f = new File([await new Promise(r => c.toBlob(r))], 'alta.png', { type: 'image/png' }), dt = new DataTransfer(); for (let i = 0; i < 4; i++) dt.items.add(new File([f], 'alta' + i + '.png', { type: 'image/png' })); const n = document.querySelector('.page-node'), r = n.getBoundingClientRect(); n.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 40, clientY: r.top + 40 })); });
    await page.waitForFunction(b => JSON.stringify(window.GuioneroStudio.getPages().map(p => p.blocks.length)) !== b && document.querySelectorAll('.image-node').length === 5, JSON.stringify(before), { timeout: 8000 }); await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => document.getElementById('paneScript').classList.contains('active')), false);
    o = await order(); assert.deepEqual([o.over, o.bad], [[], 0], 'y sigue ordenado con lo nuevo ' + JSON.stringify(o));
    const shown = await page.evaluate(() => { const s = window.GuioneroStudio.getPages(); return [...document.querySelectorAll('.page-node')].every(n => parseInt(n.querySelector('.node-foot').textContent, 10) === s.find(p => p.id === n.dataset.nodeId).blocks.length); }); assert.ok(shown, 'cada página enseña lo que tiene ahora');
    const same = await all(); await page.click('#tabScript'); await page.waitForTimeout(900); assert.equal((await all()).text, same.text, 'sin repetir ni perder líneas'); assert.equal((await all()).text, was.text);
    // Clic en una línea elimina la conexión, y Ctrl+Z la devuelve.
    await page.click('#tabNote'); await page.waitForTimeout(500);
    assert.deepEqual((await page.locator('.note-toolbar .outline-button:visible').allTextContents()).map(t => t.trim()), ['Ajustar vista', 'Organizar', '＋ Nodo', 'Desconectar nodo']);
    const links = () => page.evaluate(() => window.GuioneroStudio.exportState().connections.filter(c => c.type === 'visual').length), had = await links();
    const on = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); for (const [i, l] of [...document.querySelectorAll('.connection-hit')].entries()) { if (s.connections[i].type !== 'visual') continue; const m = l.getScreenCTM(); for (let k = 1; k < 40; k++) { const q = l.getPointAtLength(l.getTotalLength() * k / 40), x = q.x * m.a + m.e, y = q.y * m.d + m.f; if (document.elementFromPoint(x, y) === l) return { x, y }; } } return null; });
    await page.mouse.click(on.x, on.y); await page.waitForTimeout(300); assert.equal(await links(), had - 1); await page.keyboard.press('Control+z'); await page.waitForTimeout(300); assert.equal(await links(), had, 'Ctrl+Z devuelve la conexión');
    // Lo que se pone a mano se queda ahí, y «Organizar» lo devuelve.
    const lastId = await page.evaluate(() => window.GuioneroStudio.getPages().at(-1).id), node = page.locator('.page-node[data-node-id="' + lastId + '"]'), nb = await node.boundingBox();
    await page.mouse.move(nb.x + 30, nb.y + 6); await page.mouse.down(); await page.mouse.move(nb.x + 40, nb.y + 230, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(700);
    const pos = async () => (await state(page)).positions[lastId], hand = await pos(); await page.click('#tabScript'); await page.waitForTimeout(500); await page.click('#tabNote'); await page.waitForTimeout(500); assert.deepEqual(await pos(), hand);
    await page.click('#noteArrangePages'); await page.waitForTimeout(400); assert.notDeepEqual(await pos(), hand); assert.deepEqual((await order()).over, []);

    // Un Merge de antes que unía dos ramas de escritura: quedan una detrás de otra, en el mismo orden.
    const text = await page.evaluate(() => {
      const s = window.GuioneroStudio.exportState(), P = (id, t) => ({ id, blocks: [{ type: 'ACTION', text: t }], created: 1, enabled: true }), W = (id, a, b, port = 'write-in') => ({ id, type: 'write', fromNode: a, fromPort: 'write-out', toNode: b, toPort: port });
      s.images = []; s.pages = [P('a1', 'Uno'), P('a2', 'Dos'), P('b1', 'Tres'), P('b2', 'Cuatro'), P('c', 'Cinco')]; s.pageIds = s.pages.map(p => p.id); delete s.scriptSequenceId; s.positions = {};
      s.utilityNodes = [{ id: 'f', kind: 'merge', mode: 'flow', title: 'Merge', enabled: true }]; s.connections = [W('1', 'a1', 'a2'), W('2', 'b1', 'b2'), W('3', 'b2', 'f', 'write-in-2'), W('4', 'a2', 'f', 'write-in-1'), W('5', 'f', 'c'), W('6', 'c', 'viewer')];
      window.GuioneroStudio.importState(s); return [...document.querySelectorAll('#script .script-line')].map(l => l.textContent).filter(Boolean).join(' ');
    });
    assert.equal(text, 'Uno Dos Tres Cuatro Cinco'); await page.waitForTimeout(500); assert.deepEqual((await order()).over, []);
    assert.deepEqual(errors, []); console.log('PASS Borrar imágenes desde Script y Node ordenado solo');
  } catch (e) { await shot('error-borrar'); throw e; } finally { await browser.close(); }
}

async function phone(type, options, label) {
  const browser = await type.launch(), context = await browser.newContext(options), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const shot = name => page.screenshot({ path: path.join(shots, label.replace(/\s/g, '-') + '-' + name + '.png') }).catch(() => {});
  try {
    await load(page); await fill(page);
    assert.equal(await page.locator('.script-rail').count(), 0, 'la barra de escritura es solo de la computadora');
    await caretAt(page, 'Línea 3 del guion.');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('#guioneroMobileScriptImage').tap()]);
    await chooser.setFiles({ name: 'dibujo.png', mimeType: 'image/png', buffer: PNG }); await wait(page, 1);
    assert.equal((await state(page)).groups[0].prev, 'Línea 3 del guion.');
    const group = page.locator('#script .script-visual-reference'); await group.scrollIntoViewIfNeeded();
    assert.equal(await group.locator('.script-visual-align').first().evaluate(b => getComputedStyle(b.parentElement).opacity !== '0'), false, 'los botones de alinear no tapan la imagen');
    assert.equal(await group.locator('.script-visual-tools').evaluate(t => getComputedStyle(t).opacity), '0', 'ni la mano, hasta que se toca');
    const top = () => page.evaluate(() => document.getElementById('workspace').scrollTop), was = await top();
    await group.locator('.script-visual-card').tap(); await page.waitForTimeout(400); assert.equal(await top(), was, 'tocar la imagen no mueve la hoja');
    await group.locator('[data-align-to="center"]').tap();
    assert.equal((await state(page)).groups[0].align, 'center'); await shot('1-script');
    await page.locator('#tabNote').tap(); await page.waitForTimeout(400);
    assert.equal(await page.locator('#nodeSelectionBar').isVisible(), false);
    // Las opciones de Node se recogen al tocar fuera, y se abren otra vez desde su pestaña.
    const options = page.locator('#noteToolbarContent'), wrapBox = await page.locator('#noteCanvasWrap').boundingBox();
    for (let i = 0; i < 2; i++) { await page.locator('#noteToolbarToggle').tap(); assert.equal(await options.isVisible(), true); if (!i) await shot('3-opciones'); await page.touchscreen.tap(wrapBox.x + wrapBox.width / 2, wrapBox.y + wrapBox.height - 14); await page.waitForTimeout(150); assert.equal(await options.isVisible(), false, 'tocar el espacio libre recoge las opciones'); }
    assert.equal(await page.locator('#noteZoomIn,#noteZoomOut').count(), 0, 'se acerca y se aleja con los dedos');
    const id = (await state(page)).images[0].id;
    await page.evaluate(nid => { const n = document.querySelector('.note-node[data-node-id="' + nid + '"]'); n.click(); }, id);
    await page.locator('#nodeSelectionBar').waitFor({ state: 'visible' }); await shot('2-node');
    const inside = await page.evaluate(() => { const b = document.getElementById('nodeSelectionBar'), r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && b.contains(top); });
    assert.ok(inside, 'los botones del nodo se ven enteros y nada los tapa');
    await page.locator('#nodeBarDuplicate').tap(); assert.equal((await state(page)).images.length, 2);
    await page.locator('#nodeBarDelete').tap(); assert.equal((await state(page)).images.length, 1);
    assert.deepEqual(errors, []); console.log('PASS Imágenes y Node en ' + label);
  } catch (e) { await shot('error'); throw e; } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    for (const [name, run] of [['computadora', desktop], ['Merge', merge], ['borrar y orden', cleanup], ['Android 360', () => phone(chromium, { ...devices['Pixel 5'], viewport: { width: 360, height: 640 } }, 'Android 360')], ['iPhone SE', () => phone(webkit, { ...devices['iPhone SE'] }, 'iPhone SE')]]) {
      try { await run(); } catch (e) { process.exitCode = 1; console.error('FAIL ' + name + ':', String(e.stack || e).split('\n').slice(0, 14).join('\n')); }
    }
  } finally { await new Promise(resolve => server.close(resolve)); }
})();
