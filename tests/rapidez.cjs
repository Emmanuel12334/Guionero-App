'use strict';
// La app va más rápido porque no vuelve a leer, medir ni guardar lo que no cambió. Aquí se comprueba que lo que recuerda es siempre
// lo mismo que daría leerlo todo de nuevo, y que ni un cierre de golpe pierde texto o imágenes.
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(process.env.GUIONERO_ROOT || path.join(__dirname, '..')), PORT = 4241;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
const booted = async page => { await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !window.GuioneroProjectLibraryAPI.isBusy() && !document.getElementById('guioneroSplash'), null, { timeout: 30000 }); await page.waitForTimeout(400); };
// Un guion de varias hojas con imágenes que no se comprimen.
const fill = (page, scenes, images, side) => page.evaluate(async ({ scenes, images, side }) => {
  const s = window.GuioneroStudio.exportState(), blocks = [];
  for (let i = 0; i < scenes; i++) blocks.push({ type: 'SCENE', text: 'INT. CUARTO ' + i + ' - NOCHE' }, { type: 'ACTION', text: 'Ana mira la ventana y piensa en la frase número ' + i + ', con calma.' }, { type: 'CHARACTER', text: i % 2 ? 'ANA' : 'JEFF' }, { type: 'DIALOGUE', text: 'Hoy hablamos de la paciencia, que a todos nos falta un poco. Frase ' + i + '.' });
  s.pages[0].blocks = blocks; window.GuioneroStudio.importState(s);
  await new Promise(r => setTimeout(r, 1200));
  const full = window.GuioneroStudio.exportState();
  for (let i = 0; i < images; i++) {
    const c = document.createElement('canvas'); c.width = c.height = side; const x = c.getContext('2d'), d = x.createImageData(side, side);
    for (let o = 0; o < d.data.length; o += 65536) crypto.getRandomValues(d.data.subarray(o, o + 65536)); for (let k = 3; k < d.data.length; k += 4) d.data[k] = 255;
    x.putImageData(d, 0, 0); full.images.push({ id: 'foto' + i, name: 'Foto ' + i, data: c.toDataURL('image/png'), enabled: true });
    full.connections.push({ id: 'edge-foto' + i, type: 'visual', fromNode: 'foto' + i, fromPort: 'visual-out', toNode: full.pages[i % full.pages.length].id, toPort: 'visual-in' });
  }
  window.GuioneroStudio.importState(full); await window.GuioneroProjectLibraryAPI.saveNow();
}, { scenes, images, side });
// Lo que recuerda la app contra lo que se lee ahora mismo de la página, sin ayudas.
const compare = (page, label) => page.evaluate(label => {
  const wrong = [], script = document.getElementById('script'), paper = document.getElementById('paper'), lines = [...script.children].filter(e => e.classList.contains('script-line'));
  const text = el => { if (el.childNodes.length === 1 && el.firstChild.tagName === 'BR') return ''; let out = ''; (function walk(n) { for (const c of n.childNodes) { if (c.nodeType === 3) out += c.nodeValue; else if (c.tagName === 'BR') out += '\n'; else walk(c); } })(el); return out.replace(/\u00a0/g, ' '); };
  const fast = window.GuioneroRapido, same = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) wrong.push(label + ': ' + what + ' ' + JSON.stringify(a).slice(0, 300) + ' ≠ ' + JSON.stringify(b).slice(0, 300)); };
  if (fast.lineas().length !== lines.length || fast.lineas().some((l, i) => l !== lines[i])) wrong.push(label + ': lista de líneas');
  const state = window.GuioneroStudio.exportState();
  same(state.pages.flatMap(p => p.blocks.map(b => [b.type, b.text])).filter(b => b[1]), lines.map(l => [l.dataset.type, text(l)]).filter(b => b[1]), 'texto de las páginas');
  const snap = window.GuioneroProjectLibraryAPI.snapshot();
  same(snap.localState.blocks.map(b => [b.type, b.html]), lines.map(l => [l.dataset.type, l.innerHTML]), 'proyecto guardado');
  same(snap.localState.blocks.map(b => b.text), lines.map(l => (l.innerText || l.textContent || '').replace(/\r/g, '')), 'texto del proyecto');
  const m = fast.medidas(), top = paper.getBoundingClientRect().top;
  m.blocks.forEach((el, k) => { const r = el.getBoundingClientRect(); if (Math.abs(r.top - top - m.tops[k]) > .05 || Math.abs(r.height - m.heights[k]) > .05) wrong.push(label + ': medida de la línea ' + k); });
  if (m.blocks.length !== script.querySelectorAll(':scope > .script-line, :scope > .script-visual-reference').length) wrong.push(label + ': faltan medidas');
  const order = new Map(state.pages.map(p => [p.id, p])); for (const l of lines) if (!order.has(l.dataset.pageId)) { wrong.push(label + ': línea sin página'); break; }
  const scenes = [...document.querySelectorAll('#sceneNav .nav-label')].map(e => e.textContent);
  same(scenes, lines.filter(l => l.dataset.type === 'SCENE' && text(l).trim()).map(l => text(l).trim().toLocaleUpperCase('es')), 'lista de escenas');
  // Copiar y comparar, igual que escribiendo todo y leyéndolo otra vez.
  same(fast.copiar(state), JSON.parse(JSON.stringify(state)), 'copia'); if (!fast.igual(state, JSON.parse(JSON.stringify(state)))) wrong.push(label + ': comparación');
  const odd = { a: undefined, b: [undefined, NaN, () => 1], c: new Date(0), d: null, e: { f: Infinity } }; same(fast.copiar(odd), JSON.parse(JSON.stringify(odd)), 'copia rara');
  if (fast.igual({ a: 1 }, { a: 1, b: 2 }) || fast.igual([1, 2], [2, 1]) || !fast.igual({ a: 1, b: undefined }, { a: 1 })) wrong.push('comparación de piezas');
  return wrong;
}, label);
const caret = (page, n, end = true) => page.evaluate(({ n, end }) => { const l = [...document.querySelectorAll('#script .script-line')].at(n); l.scrollIntoView({ block: 'center' }); document.getElementById('script').focus({ preventScroll: true }); const r = document.createRange(); r.selectNodeContents(l); r.collapse(!end); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }, { n, end });
const shown = page => page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return { text: [...document.querySelectorAll('#script .script-line')].map(l => l.textContent).join('\n'), images: s.images.map(i => i.id + ':' + (i.data || '').length) }; });

async function edits(type, device, label) {
  const browser = await type.launch(), context = await browser.newContext({ ...device, serviceWorkers: 'block' }), page = await context.newPage(), errors = [], wrong = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('dialog', d => d.accept());
  const check = async what => { await page.waitForTimeout(900); wrong.push(...await compare(page, what)); };
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await booted(page); await fill(page, 24, 5, 260); await check('al empezar');
    await caret(page, 41); await page.keyboard.type(' con una frase más larga que obliga a usar otro renglón dentro de la misma línea', { delay: 4 }); await check('al escribir');
    await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Enter'); await page.keyboard.type('Una línea nueva', { delay: 4 }); await check('con Enter');
    await caret(page, 10, false); await page.keyboard.press('Backspace'); await check('al unir dos líneas');
    await page.evaluate(() => { const l = [...document.querySelectorAll('#script .script-line')].filter(x => x.dataset.type === 'SCENE')[3]; l.textContent = 'EXT. PLAYA - DÍA'; document.getElementById('script').dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' })); }); await check('al cambiar una escena');
    await page.evaluate(() => window.GuioneroStudio.addScriptImages && document.querySelectorAll('#script .script-visual-reference')[1]?.remove()); await check('al quitar un grupo');
    await caret(page, 41); await page.keyboard.press('Control+b'); await page.keyboard.type('fuerte', { delay: 4 }); await check('con negrita');
    await page.evaluate(() => { window.GuioneroScriptUndo.undo(); window.GuioneroScriptUndo.undo(); }); await check('al deshacer');
    await page.evaluate(() => window.GuioneroScriptUndo.redo()); await check('al rehacer');
    await page.setViewportSize({ width: device.viewport.width - 60, height: device.viewport.height }); await check('con otro ancho');
    await page.evaluate(() => document.getElementById('tabNote').click()); await page.waitForTimeout(500);
    const nodes = await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); return [[...document.querySelectorAll('.page-node .note-node-head span:first-child')].map(e => e.textContent), s.pages.length, document.querySelectorAll('.image-node').length, s.images.length, document.querySelectorAll('#noteLinks .connection-visible').length, s.connections.length]; });
    assert.equal(nodes[0].length, nodes[1]); assert.equal(nodes[2], nodes[3]); assert.equal(nodes[4], nodes[5]); assert.equal(new Set(nodes[0]).size, nodes[1], 'cada página con su número');
    await page.evaluate(() => document.getElementById('tabScript').click()); await check('al volver de Node');
    assert.deepEqual(wrong, []); assert.deepEqual(errors, []); console.log('PASS lo recordado es lo que hay · ' + label);
  } finally { await browser.close(); }
}
// Se cae el navegador, sin aviso de cierre: vuelve todo, y mientras se escribía no se volvieron a guardar las imágenes.
async function crash(side, count, label) {
  const browser = await chromium.launch(), context = await browser.newContext({ viewport: { width: 1366, height: 700 }, serviceWorkers: 'block' }); let page = await context.newPage(); page.on('dialog', d => d.accept());
  const fall = async () => { const cdp = await context.newCDPSession(page); const gone = page.waitForEvent('crash'); cdp.send('Page.crash').catch(() => {}); await gone; await page.close(); page = await context.newPage(); page.on('dialog', d => d.accept()); await page.goto('http://127.0.0.1:' + PORT + '/'); await booted(page); };
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/'); await booted(page); await fill(page, 6, count, side); await page.waitForTimeout(2500);
    await caret(page, 5); await page.keyboard.type(' Prepara', { delay: 5 }); await page.waitForTimeout(2500);
    await page.evaluate(() => { window.__written = 0; const set = Storage.prototype.setItem, put = IDBObjectStore.prototype.put; Storage.prototype.setItem = function (k, v) { window.__written += String(v).length; return set.call(this, k, v); }; IDBObjectStore.prototype.put = function (v) { if (v?.id === 'active') window.__written += JSON.stringify(v).length; return put.apply(this, arguments); }; });
    await caret(page, 5); await page.keyboard.type(' y antes de la caída', { delay: 40 }); await page.waitForTimeout(1500);
    const before = await shown(page), weight = before.images.reduce((n, i) => n + Number(i.split(':')[1]), 0), written = await page.evaluate(() => window.__written);
    assert.ok(written < weight, label + ': se volvieron a guardar las imágenes al escribir (' + written + ' de ' + weight + ')');
    await page.waitForTimeout(500); await fall(); assert.deepEqual(await shown(page), before, label + ': después de la caída');
    // Una imagen menos, texto nuevo y otra caída.
    await page.evaluate(() => { const s = window.GuioneroStudio.exportState(); s.images.pop(); s.connections = s.connections.filter(c => c.type !== 'visual' || s.images.some(i => i.id === c.fromNode)); window.GuioneroStudio.importState(s); }); await page.waitForTimeout(2500);
    await caret(page, 5); await page.keyboard.type(' otra vez', { delay: 5 }); await page.waitForTimeout(1500);
    const second = await shown(page); assert.equal(second.images.length, count - 1); await fall(); assert.deepEqual(await shown(page), second, label + ': segunda caída');
    console.log('PASS caída del navegador · ' + label);
  } finally { await browser.close(); }
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r)); let failed = false;
  for (const job of [() => edits(chromium, { viewport: { width: 1366, height: 700 } }, 'computadora'), () => edits(webkit, devices['iPhone 13'], 'iPhone'), () => crash(420, 3, 'imágenes medianas'), () => crash(900, 3, 'imágenes pesadas')])
    try { await job(); } catch (e) { failed = true; console.error('FAIL', e.message.slice(0, 1500)); }
  server.close(); process.exit(failed ? 1 : 0);
})();
