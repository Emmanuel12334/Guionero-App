'use strict';
// Node nunca se abre vacío: si la vista guardada apunta a donde no hay nodos (por ejemplo, la que se dejó en la computadora), se vuelve a ellos.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(process.env.GUIONERO_ROOT || path.join(__dirname, '..')), PORT = 4242;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname), file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
const booted = async page => { await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !window.GuioneroProjectLibraryAPI.isBusy() && !document.getElementById('guioneroSplash'), null, { timeout: 30000 }); await page.waitForTimeout(500); };
const tab = async (page, id) => { await page.evaluate(id => document.getElementById(id).click(), id); await page.waitForTimeout(700); };
const look = page => page.evaluate(() => {
  const w = document.getElementById('noteCanvasWrap').getBoundingClientRect(), bar = document.getElementById('noteToolbarToggle'), top = bar?.offsetParent ? Math.max(w.top, bar.getBoundingClientRect().bottom) : w.top, all = [...document.querySelectorAll('#noteNodes .note-node')], s = window.GuioneroStudio.exportState();
  return { nodes: all.length, expected: s.pages.length + s.images.length + 1, seen: all.filter(e => { const r = e.getBoundingClientRect(); return r.right > w.left + 30 && r.left < w.right - 30 && r.bottom > top + 30 && r.top < w.bottom - 30; }).length, view: document.getElementById('noteWorld').style.transform };
});
// El guion como lo dejó la computadora: con sus nodos ordenados y la vista en otra parte.
const project = (page, camera, spoil) => page.evaluate(async ({ camera, spoil }) => {
  const s = window.GuioneroStudio.exportState(), blocks = []; for (let i = 0; i < 24; i++) blocks.push({ type: 'SCENE', text: 'INT. CUARTO ' + i }, { type: 'ACTION', text: 'Ana mira la ventana y piensa con calma.' }, { type: 'CHARACTER', text: 'ANA' }, { type: 'DIALOGUE', text: 'Hoy hablamos de la paciencia.' });
  s.pages[0].blocks = blocks; window.GuioneroStudio.importState(s); await new Promise(r => setTimeout(r, 1000)); document.getElementById('tabNote').click(); await new Promise(r => setTimeout(r, 700)); document.getElementById('tabScript').click();
  const full = window.GuioneroStudio.exportState(); full.camera = camera; if (spoil) full.positions[full.pages[0].id] = { x: null, y: null };
  window.GuioneroStudio.importState(full); await window.GuioneroProjectLibraryAPI.saveNow();
}, { camera, spoil });
async function run(type, device, label) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, serviceWorkers: 'block' }), page = await context.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const good = async what => { const v = await look(page); assert.equal(v.nodes, v.expected, label + ', ' + what + ': están todos los nodos'); assert.ok(v.seen > 0, label + ', ' + what + ': no se ve ninguno ' + JSON.stringify(v)); return v; };
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await booted(page);
    for (const [what, camera, spoil] of [['vista de la computadora', { zoom: .65, pan: { x: -2400, y: -900 } }], ['muy a la derecha', { zoom: 1, pan: { x: 9000, y: 50 } }], ['vista dañada', { zoom: null, pan: { x: null, y: null } }, true]]) {
      await project(page, camera, spoil); await tab(page, 'tabNote'); await good(what);
      await page.reload(); await booted(page); await tab(page, 'tabNote'); await good(what + ', al volver a abrir'); await tab(page, 'tabScript');
    }
    // Una vista donde sí se ve algo se respeta.
    await page.evaluate(() => { const s = window.GuioneroStudio.exportState(), p = s.positions[s.pages[0].id]; s.camera = { zoom: .9, pan: { x: 90 - p.x * .9, y: 190 - p.y * .9 } }; window.__kept = s.camera; window.GuioneroStudio.importState(s); });
    await tab(page, 'tabNote'); const v = await good('vista buena'), kept = await page.evaluate(() => window.__kept); assert.ok(v.view.includes('scale(0.9)') && Math.abs(parseFloat(v.view.slice(10)) - kept.pan.x) < 1, label + ': la vista no se mueve ' + v.view);
    // Con Node abierto llega el guion cambiado desde otro dispositivo.
    await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); for (const id of Object.keys(s.positions)) { s.positions[id].x += 6000; s.positions[id].y += 4000; } window.GuioneroStudio.importState(s, { live: true, notifyCloud: false }); }); await page.waitForTimeout(600); await good('con los nodos movidos desde fuera');
    assert.deepEqual(errors, []); console.log('PASS Node a la vista · ' + label);
  } finally { await browser.close(); }
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r)); let failed = false;
  for (const args of [[webkit, devices['iPhone 13'], 'iPhone'], [chromium, devices['Pixel 7'], 'Android'], [chromium, { viewport: { width: 1366, height: 700 } }, 'computadora']])
    try { await run(...args); } catch (e) { failed = true; console.error('FAIL', e.message.slice(0, 900)); }
  server.close(); process.exit(failed ? 1 : 0);
})();
