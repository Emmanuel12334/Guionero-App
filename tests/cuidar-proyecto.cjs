'use strict';
// Misión de cuidar el proyecto: actualizar o recargar no pierde nada, aunque no se haya guardado y aunque el guion lleve imágenes pesadas.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(process.env.GUIONERO_ROOT || path.join(__dirname, '..')), PORT = 4199;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
const booted = async page => { await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !window.GuioneroProjectLibraryAPI.isBusy() && !document.getElementById('guioneroSplash'), null, { timeout: 30000 }); await page.waitForTimeout(400); };
// Imágenes que no se comprimen: con tres el guion ya no cabe en el almacén rápido del navegador (5 MB).
const heavy = (page, count) => page.evaluate(async n => {
  const s = window.GuioneroStudio.exportState(), pageId = s.pages[0].id;
  s.pages[0].blocks = [{ type: 'SCENE', text: 'INT. CUARTO - NOCHE' }, { type: 'ACTION', text: 'Lo que ya estaba escrito.' }];
  for (let i = 0; i < n; i++) {
    const c = document.createElement('canvas'); c.width = c.height = 900; const x = c.getContext('2d'), d = x.createImageData(900, 900);
    for (let o = 0; o < d.data.length; o += 65536) crypto.getRandomValues(d.data.subarray(o, o + 65536)); for (let k = 3; k < d.data.length; k += 4) d.data[k] = 255;
    x.putImageData(d, 0, 0); s.images.push({ id: 'pesada' + i, name: 'Pesada ' + i, data: c.toDataURL('image/png'), enabled: true });
    s.connections.push({ id: 'edge-pesada' + i, type: 'visual', fromNode: 'pesada' + i, fromPort: 'visual-out', toNode: pageId, toPort: 'visual-in' });
  }
  window.GuioneroStudio.importState(s); await window.GuioneroProjectLibraryAPI.saveNow();
}, count);
const state = page => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { text: [...document.querySelectorAll('#script .script-line')].map(l => l.textContent), pages: s.pages.flatMap(p => p.blocks.map(b => b.text)), images: s.images.map(i => [i.id, (i.data || '').length > 1e5]), shown: [...document.querySelectorAll('#script .script-visual-card img')].filter(i => i.naturalWidth > 0).length, stored: window.GuioneroProjectLibraryAPI.storedProject(window.GuioneroProjectLibraryAPI.activeId())?.localState.blocks.map(b => b.text) || [], dirty: window.GuioneroProjectLibraryAPI.isDirty() }; });
const write = async (page, touch, lines) => {
  const last = page.locator('#script .script-line').last(); await last.scrollIntoViewIfNeeded(); if (touch) await last.tap(); else await last.click();
  await page.evaluate(() => { const l = [...document.querySelectorAll('#script .script-line')].pop(), r = document.createRange(); r.selectNodeContents(l); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
  for (const text of lines) await page.keyboard.type(' ' + text, { delay: 4 });
};
async function run(type, device, label, images, how) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, serviceWorkers: 'block' }), page = await context.newPage(), errors = [], touch = !!device.hasTouch, name = label + ', ' + images + ' imágenes, ' + how;
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await booted(page);
    if (images) { await heavy(page, images); await page.waitForTimeout(1500); }
    for (let round = 1; round <= 3; round++) {
      const lines = ['Primera ' + round + '.', 'Segunda ' + round + '.', 'Tercera línea de la vuelta ' + round + '.'];
      await write(page, touch, lines);
      // Sin esperar nada: se actualiza en el mismo momento en que se deja de escribir.
      if (how === 'F5') { const nav = page.waitForEvent('framenavigated', { timeout: 20000 }); await page.keyboard.press('F5'); await nav; }
      else await page.reload();
      await booted(page);
      const s = await state(page), all = s.text.join('\n');
      for (const l of lines) assert.ok(all.includes(l), name + ', vuelta ' + round + ': se perdió «' + l + '» ' + JSON.stringify(s.text));
      assert.deepEqual(s.pages.filter(Boolean), s.text.filter(Boolean), name + ': Node y Script dicen lo mismo');
      assert.ok(s.images.length === images && s.images.every(i => i[1]), name + ': las imágenes siguen ahí ' + JSON.stringify(s.images));
      if (images) await page.waitForFunction(n => [...document.querySelectorAll('#script .script-visual-card img')].filter(i => i.naturalWidth > 0).length === n, images, { timeout: 10000 });
      // Y queda guardado en los proyectos, sin que nadie toque «Guardar ahora».
      await page.waitForFunction(l => window.GuioneroProjectLibraryAPI.storedProject(window.GuioneroProjectLibraryAPI.activeId())?.localState.blocks.map(b => b.text).join('\n').includes(l), lines[2], { timeout: 8000 }).catch(() => { throw new Error(name + ': al volver no se guardó en los proyectos'); });
    }
    // Mientras se escribe también se guarda solo, al rato de parar.
    await write(page, touch, ['Esto se guarda solo.']);
    await page.waitForFunction(() => !window.GuioneroProjectLibraryAPI.isDirty() && window.GuioneroProjectLibraryAPI.storedProject(window.GuioneroProjectLibraryAPI.activeId()).localState.blocks.some(b => b.text.includes('Esto se guarda solo.')), null, { timeout: 25000 }).catch(() => { throw new Error(name + ': no se guardó solo'); });
    assert.deepEqual(errors, []);
    console.log('PASS ' + name);
  } finally { await browser.close(); }
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const pc = { viewport: { width: 1366, height: 620 } }; let failed = false;
  for (const args of [[chromium, pc, 'Computadora', 0, 'recargar'], [chromium, pc, 'Computadora', 3, 'recargar'], [chromium, pc, 'Computadora', 3, 'F5'], [chromium, devices['Pixel 7'], 'Android', 3, 'recargar'], [webkit, devices['iPhone 13'], 'iPhone', 3, 'recargar']])
    try { await run(...args); } catch (e) { failed = true; console.error('FAIL', e.message.slice(0, 900)); }
  server.close(); process.exit(failed ? 1 : 0);
})();
