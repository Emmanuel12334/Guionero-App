'use strict';
// Varios nodos a la vez en computadora: elegirlos arrastrando desde un sitio vacío, moverlos, copiarlos y eliminarlos juntos.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..'), shots = path.join(root, 'test-results', 'varios-nodos'), PORT = 4240;
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' })).newPage(), errors = [], asked = []; let answer = true;
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { asked.push(d.message()); if (answer) d.accept(); else d.dismiss(); });
  const shot = n => page.screenshot({ path: path.join(shots, n + '.png') });
  const boot = async () => { await page.waitForFunction(() => !!window.GuioneroStudio && !window.GuioneroProjectLibraryAPI.isBusy() && !document.getElementById('guioneroSplash')); await page.waitForTimeout(500); };
  const text = () => page.evaluate(() => [...document.querySelectorAll('#script .script-line')].map(l => l.textContent).filter(t => t.trim()).join(' '));
  const chosen = () => page.evaluate(() => [...document.querySelectorAll('.note-node.selected,.note-background.selected')].map(n => n.dataset.nodeId).sort());
  const at = () => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); const round = p => p && { x: Math.round(p.x), y: Math.round(p.y) }; return Object.fromEntries([...s.pages, ...s.images, ...s.backgrounds, { id: 'viewer' }].map(n => [n.id, round(s.positions[n.id])])); });
  const count = () => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return [s.pages.length, s.images.length, s.backgrounds.length, s.connections.length]; });
  const box = id => page.locator('[data-node-id="' + id + '"]:is(.note-node,.note-background)').boundingBox();
  const drag = async (x0, y0, x1, y1, key) => { if (key) await page.keyboard.down(key); await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 }); await page.mouse.move(x1, y1, { steps: 4 }); await page.mouse.up(); if (key) await page.keyboard.up(key); await page.waitForTimeout(120); };
  const around = async (...ids) => { const b = await Promise.all(ids.map(box)), l = Math.min(...b.map(q => q.x)) - 12, t = Math.min(...b.map(q => q.y)) - 12, r = Math.max(...b.map(q => q.x + q.width)) + 8, d = Math.max(...b.map(q => q.y + q.height)) + 8; return [l, t, r, d]; };
  const shifts = (a, b, ids) => ids.map(id => [Math.round(b[id].x - a[id].x), Math.round(b[id].y - a[id].y)].join());
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await boot();
    await page.evaluate(() => {
      const s = window.GuioneroStudio.exportState(), c = document.createElement('canvas'); c.width = 80; c.height = 60; const data = c.toDataURL();
      const P = (id, t) => ({ id, blocks: [{ type: 'ACTION', text: t }], created: 1, enabled: true }), W = (id, a, b) => ({ id, type: 'write', fromNode: a, fromPort: 'write-out', toNode: b, toPort: 'write-in' });
      s.pages = [P('p1', 'Uno'), P('p2', 'Dos'), P('p3', 'Tres'), P('p4', 'Cuatro')]; s.pageIds = s.pages.map(p => p.id); delete s.scriptSequenceId; s.positions = {}; delete s.nodeOrder; s.backgrounds = [];
      s.images = ['i1', 'i2'].map(id => ({ id, name: id, data, enabled: true })); s.connections = [W('a', 'p1', 'p2'), W('b', 'p2', 'p3'), W('c', 'p3', 'p4'), W('d', 'p4', 'viewer'), ...[['i1', 'p1'], ['i2', 'p2']].map(([a, b]) => ({ id: 'v' + a, type: 'visual', fromNode: a, fromPort: 'visual-out', toNode: b, toPort: 'visual-in' }))];
      window.GuioneroStudio.importState(s);
    });
    await page.click('#tabNote'); await page.waitForTimeout(700); assert.equal(await text(), 'Uno Dos Tres Cuatro');

    // Desde un sitio vacío sale el recuadro; con soltar quedan elegidos los que toca, y nada más cambia.
    const start = await at(), [l, t, r, d] = await around('p1', 'i1');
    await page.mouse.move(l, t); await page.mouse.down(); await page.mouse.move(r, d, { steps: 6 }); await page.waitForTimeout(80); assert.equal(await page.locator('.node-marquee').count(), 1); await shot('recuadro');
    await page.mouse.up(); await page.waitForTimeout(100); assert.equal(await page.locator('.node-marquee').count(), 0);
    assert.deepEqual(await chosen(), ['i1', 'p1']); assert.deepEqual(await at(), start, 'elegir no mueve nada');
    // Se arrastra uno y van juntos; el resto se queda. Siguen elegidos al soltar.
    const p1 = await box('p1'); await drag(p1.x + 60, p1.y + 12, p1.x + 100, p1.y + 72); let now = await at();
    const [move] = shifts(start, now, ['p1']); assert.notEqual(move, '0,0'); assert.deepEqual(shifts(start, now, ['i1', 'p2', 'p3', 'p4', 'i2', 'viewer']), [move, '0,0', '0,0', '0,0', '0,0', '0,0']);
    assert.deepEqual(await chosen(), ['i1', 'p1'], 'siguen elegidos'); assert.equal(await text(), 'Uno Dos Tres Cuatro');
    // Mayús+clic suma y quita; un clic deja solo ese; un clic en lo vacío no deja ninguno; Escape cancela el recuadro.
    const p3 = await box('p3'), p4 = await box('p4');
    await page.keyboard.down('Shift'); await page.mouse.click(p3.x + 60, p3.y + 12); await page.keyboard.up('Shift'); assert.deepEqual(await chosen(), ['i1', 'p1', 'p3']);
    await page.keyboard.down('Shift'); await page.mouse.click(p3.x + 60, p3.y + 12); await page.keyboard.up('Shift'); assert.deepEqual(await chosen(), ['i1', 'p1']);
    await page.mouse.click(p3.x + 60, p3.y + 12); assert.deepEqual(await chosen(), ['p3']);
    const free = await page.evaluate(() => { const w = document.getElementById('noteCanvasWrap').getBoundingClientRect(); for (let y = w.bottom - 20; y > w.top; y -= 20) for (let x = w.right - 20; x > w.left; x -= 20) if (document.elementFromPoint(x, y)?.id === 'noteCanvasWrap') return { x, y }; });
    await page.mouse.click(free.x, free.y); assert.deepEqual(await chosen(), []);
    await page.mouse.move(free.x, free.y); await page.mouse.down(); await page.mouse.move(p3.x, p3.y, { steps: 5 }); await page.waitForTimeout(80); await page.keyboard.press('Escape'); await page.mouse.up(); assert.deepEqual(await chosen(), []); assert.equal(await page.locator('.node-marquee').count(), 0);

    // Supr: una sola pregunta. Si se dice que no, no pasa nada; si sí, las de alrededor quedan unidas, y Ctrl+Z lo devuelve igual.
    await drag(...await around('p2', 'p3')); assert.ok((await chosen()).includes('p2') && (await chosen()).includes('p3')); const picked = await chosen(), had = await count(), where = await at(); asked.length = 0;
    answer = false; await page.keyboard.press('Delete'); await page.waitForTimeout(200); assert.equal(asked.length, 1); assert.match(asked[0], /2 páginas/); assert.deepEqual(await count(), had); assert.deepEqual(await chosen(), picked);
    answer = true; await page.keyboard.press('Delete'); await page.waitForTimeout(500); assert.equal(asked.length, 2, 'una pregunta para todos'); assert.equal(await text(), 'Uno Cuatro', 'el guion sigue unido'); assert.equal(await page.locator('#strayPagesNotice').isVisible(), false);
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500); assert.equal(await text(), 'Uno Dos Tres Cuatro'); assert.deepEqual(await count(), had); assert.deepEqual(await chosen(), picked); assert.deepEqual(await at(), where, 'cada uno en su sitio');
    // Todas las páginas: queda una en blanco donde escribir, y también vuelve.
    await drag(...await around('p1', 'p2', 'p3', 'p4', 'i1', 'i2', 'viewer')); assert.equal((await chosen()).length, 7); await page.keyboard.press('Delete'); await page.waitForTimeout(500); assert.deepEqual([await text(), (await count()).join()], ['', '1,0,0,1'], 'el Viewer se queda');
    await page.keyboard.press('Control+z'); await page.waitForTimeout(500); assert.equal(await text(), 'Uno Dos Tres Cuatro'); assert.deepEqual(await count(), had);

    // Copiar y duplicar varios: salen al lado, sin conexiones, y quedan elegidos para moverlos.
    await drag(...await around('i1', 'i2')); const two = (await chosen()).filter(x => x !== 'viewer').length; assert.ok(two >= 2);
    await page.keyboard.press('Shift+D'); await page.waitForTimeout(300); let n = await count(); assert.equal(n[0] + n[1], had[0] + had[1] + two); assert.equal(n[3], had[3]); assert.equal((await chosen()).length, two);
    asked.length = 0; await page.keyboard.press('Delete'); await page.waitForTimeout(400); assert.deepEqual(await count(), had);
    // Un Background que queda entero dentro del recuadro se mueve con lo suyo, junto con los demás.
    await page.evaluate(() => { const s = window.GuioneroStudio.exportState(), a = s.positions.p3; s.backgrounds = [{ id: 'bg', title: 'Fondo', x: a.x - 20, y: a.y - 45, w: 300, h: 230, enabled: true }]; s.positions.bg = { x: a.x - 20, y: a.y - 45 }; window.GuioneroStudio.importState(s); }); await page.waitForTimeout(500);
    await page.click('#noteFit'); await page.waitForTimeout(500); await drag(...await around('bg')); assert.ok((await chosen()).includes('bg') && (await chosen()).includes('p3'));
    const b4 = await at(), hb = await box('bg'); await drag(hb.x + 40, hb.y + 8, hb.x + 70, hb.y + 38); now = await at(); const [m2] = shifts(b4, now, ['bg']); assert.notEqual(m2, '0,0'); assert.deepEqual(shifts(b4, now, ['p3']), [m2], 'una sola vez, no doble');
    // Se guarda.
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow()); await page.reload(); await boot(); assert.equal(await text(), 'Uno Dos Tres Cuatro'); assert.deepEqual((await at()).bg, now.bg);
    assert.deepEqual(errors, []); console.log('PASS varios nodos a la vez');
  } catch (e) { await shot('error').catch(() => {}); process.exitCode = 1; console.error('FAIL', String(e.stack || e).split('\n').slice(0, 14).join('\n')); } finally { await browser.close(); server.close(); }
})();
