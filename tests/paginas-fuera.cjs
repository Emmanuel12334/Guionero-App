'use strict';
// Ninguna página del guion desaparece en silencio: si se quedó sin su conexión, Script lo dice y la devuelve a su sitio; y quitar una
// conexión que saca texto del guion pregunta antes, en computadora y en teléfono.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(__dirname, '..'), shots = path.join(root, 'test-results', 'paginas-fuera'), PORT = 4203;
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
async function run(type, device, label) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, serviceWorkers: 'block' }), page = await context.newPage(), errors = [], asked = []; let answer = false;
  const press = s => device.hasTouch ? page.tap(s) : page.click(s), shot = n => page.screenshot({ path: path.join(shots, label.replace(/\W+/g, '-') + '-' + n + '.png') });
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => { asked.push(d.message()); if (answer) d.accept(); else d.dismiss(); });
  const boot = async () => { await page.waitForFunction(() => !!window.GuioneroStudio && !window.GuioneroProjectLibraryAPI.isBusy() && !document.getElementById('guioneroSplash')); await page.waitForTimeout(500); };
  const text = () => page.evaluate(() => [...document.querySelectorAll('#script .script-line')].map(l => l.textContent).filter(t => t.trim()).join('|'));
  const notice = () => page.locator('#strayPagesNotice').isVisible(), words = () => page.locator('#strayPagesText').textContent();
  // Como quedó de verdad: la conexión que salía de la página n ya no está.
  const cut = ns => page.evaluate(ns => { const s = window.GuioneroStudio.exportState(), chain = [], w = s.connections.filter(c => c.type === 'write'); let id = w.find(c => !w.some(x => x.toNode === c.fromNode)).fromNode; while (id && id !== 'viewer') { chain.push(id); id = w.find(c => c.fromNode === id)?.toNode; } s.connections = s.connections.filter(c => !(c.type === 'write' && ns.some(n => c.fromNode === chain[n - 1]))); window.GuioneroStudio.importState(s); }, ns).then(() => page.waitForTimeout(900));
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await boot();
    await page.evaluate(() => {
      const s = window.GuioneroStudio.exportState(), c = document.createElement('canvas'); c.width = 80; c.height = 60; const data = c.toDataURL();
      s.pages[0].blocks = [{ type: 'SCENE', text: 'INT. HABITACIÓN' }, { type: 'CHARACTER', text: 'ENMA' }, ...Array.from({ length: 110 }, (_, i) => ({ type: i % 6 ? 'DIALOGUE' : 'ACTION', text: 'Frase ' + i + ' del guion, con algo escrito para que ocupe.' }))];
      s.images = [{ id: 'im', name: 'Foto', data, enabled: true }]; s.connections.push({ id: 'e-im', type: 'visual', fromNode: 'im', fromPort: 'visual-out', toNode: s.pages[0].id, toPort: 'visual-in' }); window.GuioneroStudio.importState(s);
    }); await page.waitForTimeout(1300);
    const whole = await text(); assert.equal(await notice(), false); assert.ok(await page.evaluate(() => window.GuioneroStudio.getPages().length) >= 5);
    // Lo que pasó: sin la conexión de la página 1 a la 2, el guion empezaba por la 2.
    await cut([1]); assert.ok(!(await text()).includes('INT. HABITACIÓN')); assert.equal(await notice(), true); assert.match(await words(), /Una página .*«INT\. HABITACIÓN»/); await shot('1-aviso');
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow()); await page.reload(); await boot(); assert.equal(await notice(), true, 'sigue avisando al volver');
    await press('#strayPagesBack'); await page.waitForTimeout(900); assert.equal(await text(), whole, label + ': vuelve entero y en su orden'); assert.equal(await notice(), false);
    assert.equal(await page.locator('#script .script-visual-card').count(), 1, 'con su imagen');
    // Varios tramos sueltos a la vez, de la mitad del guion.
    await cut([2, 3]); assert.equal(await notice(), true); assert.match(await words(), /^3 páginas/); await press('#strayPagesBack'); await page.waitForTimeout(900); assert.equal(await text(), whole, label + ': tres páginas en dos tramos');
    // Quitar una conexión que saca texto pregunta, y si se dice que no, no cambia nada.
    await press('#tabNote'); await page.waitForTimeout(900);
    const line = () => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); for (const [i, l] of [...document.querySelectorAll('.connection-hit')].entries()) { if (s.connections[i].type !== 'write') continue; const m = l.getScreenCTM(); for (let k = 1; k < 60; k++) { const q = l.getPointAtLength(l.getTotalLength() * k / 60), x = q.x * m.a + m.e, y = q.y * m.d + m.f; if (document.elementFromPoint(x, y) === l) return { x, y }; } } return null; });
    const at = await line(); assert.ok(at); const hit = async () => { if (device.hasTouch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y); await page.waitForTimeout(500); };
    await hit(); assert.equal(asked.length, 1); assert.match(asked[0], /dejará?n? de salir en tu guion/); assert.equal(await text(), whole, 'dijo que no');
    answer = true; await hit(); assert.equal(asked.length, 2); assert.notEqual(await text(), whole);
    await press('#tabScript'); await page.waitForTimeout(700); assert.equal(await notice(), false, 'si fue a propósito, no insiste');
    if (!device.hasTouch) { await press('#tabNote'); await page.waitForTimeout(300); await page.locator('#noteCanvasWrap').focus(); await page.keyboard.press('Control+z'); await page.waitForTimeout(500); await press('#tabScript'); await page.waitForTimeout(700); assert.equal(await text(), whole, 'Ctrl+Z la devuelve'); await cut([1]); }
    else await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); s.pages.forEach(p => delete p.leftOut); window.GuioneroStudio.importState(s); });
    // «Dejar fuera» también vale, y se recuerda. Una copia hecha a mano nunca avisa.
    await page.waitForTimeout(500); assert.equal(await notice(), true); await press('#strayPagesLeave'); await page.waitForTimeout(300); assert.equal(await notice(), false);
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow()); await page.reload(); await boot(); assert.equal(await notice(), false);
    assert.deepEqual(errors, []); console.log('PASS Páginas fuera del guion en ' + label);
  } catch (e) { await shot('error').catch(() => {}); console.error('FAIL ' + label + ': ' + (e.stack || e)); process.exitCode = 1; } finally { await browser.close(); }
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  await run(chromium, { viewport: { width: 1366, height: 620 } }, 'computadora');
  await run(chromium, devices['Pixel 7'], 'Android'); await run(webkit, devices['iPhone 13'], 'iPhone');
  server.close(); process.exit(process.exitCode || 0);
})();
