'use strict';
/* Buscar y reemplazar, versiones anteriores y lo que cuenta como hablado (escritorio, Android e iPhone). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const S = require('../guionero-buscar.js');
const A = require('../guionero-writing-aids.js');

// ---------- reglas de texto ----------
assert.deepEqual(S.find('José y JOSE, Josefa', 'jose', true), [[0, 4], [7, 11]], 'sin mayúsculas ni tildes, palabra entera');
assert.equal(S.find('José y JOSE, Josefa', 'jose', false).length, 3);
assert.deepEqual(S.find('La semana de Ana', 'ana', true), [[13, 16]], 'Ana no está en semana');
assert.equal(S.matchCase('MARTA', 'Lucía'), 'LUCÍA');
assert.equal(S.matchCase('Marta', 'lucía'), 'Lucía');
assert.equal(S.matchCase('marta', 'lucía'), 'lucía');
const words = n => Array(n).fill('voz').join(' '), b = (...list) => list.map(([type, text]) => ({ type, text }));
assert.equal(A.estimateDuration(b(['ACTION', words(20)], ['SCENE', 'INT. CASA - DÍA'], ['ACTION', 'Entra.'], ['CHARACTER', 'ANA'], ['DIALOGUE', words(3)])).words, 23, 'hablar a cámara y luego un sketch: cuentan los dos');
assert.equal(A.estimateDuration(b(['SCENE', 'COCINA - DÍA'], ['ACTION', words(20)], ['CHARACTER', 'ANA'], ['DIALOGUE', words(3)], ['SCENE', 'PASILLO'], ['ACTION', words(20)])).words, 3, 'en un guion de cine las acciones no se dicen');
assert.deepEqual(A.looseBeforeDialogue(b(['ACTION', words(20)], ['ACTION', 'B-ROLL: calle'], ['DIALOGUE', words(3)])), [0]);
assert.deepEqual(A.looseBeforeDialogue(b(['ACTION', 'Marta entra.'], ['CHARACTER', 'MARTA'], ['DIALOGUE', 'Hola.'])), [], 'una acción corta no se ofrece');
console.log('PASS reglas de texto');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});
const PORT = 4233;
const SCRIPT = 'INT. COCINA - DÍA\n\nMarta entra con la caja de la semana de Martamaría.\n\nMARTA\n¿Hola?\n\nJEFF\nHola, Marta. Pasa, Marta.\n\nMARTA\n(asustada)\n¿Qué hay adentro?\n';
const lines = page => page.evaluate(() => [...document.querySelectorAll('#script > .script-line')].map(el => el.dataset.type + ': ' + el.textContent.replace(/\u00a0/g, ' ')));

async function run(browserType, options, label) {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'es-DO', ...options }), page = await context.newPage(), errors = [], touch = !!options.hasTouch;
    page.on('pageerror', e => errors.push(e.message));
    const press = target => { const l = typeof target === 'string' ? page.locator(target) : target; return touch ? l.tap() : l.click(); };
    const panel = async (tab, open = true) => {
      if (touch && await page.locator('#sidebar').evaluate(el => el.classList.contains('open')) !== open) { await press('#mobileMenuBtn'); await page.waitForTimeout(350); }
      if (tab && await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, tab)) await press('[data-gp-tab="' + tab + '"]'); // En computadora, tocar la sección abierta la pliega.
    };
    const shot = name => process.env.CAPTURAS ? page.screenshot({ path: process.env.CAPTURAS + '/bv-' + label.replace(/\W+/g, '-') + '-' + name + '.png' }) : null;
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroPanel && window.GuioneroBuscar && window.GuioneroVersiones && window.GuioneroStudioBooting !== true);
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
    await press('#script > .script-line');
    await page.evaluate(text => { const d = new DataTransfer(); d.setData('text/plain', text); document.querySelector('#script .script-line').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, SCRIPT);
    await page.waitForFunction(() => document.querySelectorAll('#script > .script-line').length >= 9);
    const original = await lines(page);

    // Cambiar el nombre de un personaje, desde Personajes.
    await panel('personajes');
    await press('.nav-character[data-name="MARTA"] .nav-item');
    await press('.nav-character[data-name="MARTA"] .nav-rename');
    await page.locator('#guioneroBuscar').waitFor({ state: 'visible' });
    assert.equal(await page.inputValue('#gbFind'), 'MARTA', label);
    assert.equal(await page.locator('#gbCount').textContent(), '1 de 5', label + ': cuenta las palabras enteras');
    assert.ok(await page.locator('#guioneroBuscar').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && el.scrollWidth <= el.clientWidth + 1 && [...el.querySelectorAll('button,input')].every(x => { const q = x.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth; }); }), label + ': la barra cabe');
    await press('#gbNext');
    assert.equal(await page.locator('#gbCount').textContent(), '2 de 5', label);
    await page.fill('#gbReplace', 'Lucía');
    await shot('buscar');
    await press('#gbAll');
    const renamed = original.map(l => l.replace(/\bMARTA\b/g, 'LUCÍA').replace(/\bMarta\b/g, 'Lucía'));
    assert.deepEqual(await lines(page), renamed, label + ': cambia todas y respeta cómo estaban escritas');
    assert.ok((await lines(page))[1].includes('Martamaría'), label + ': no toca otras palabras');
    assert.equal(await page.locator('#gbCount').textContent(), '5 cambios', label);
    await page.evaluate(() => window.GuioneroScriptUndo.undo());
    assert.deepEqual(await lines(page), original, label + ': se deshace de una vez');

    // De una en una, y cerrar.
    await page.fill('#gbFind', 'hola'); await page.fill('#gbReplace', 'buenas');
    await press('#gbOne');
    assert.deepEqual((await lines(page)).filter(l => /buenas|hola/i.test(l)), ['DIALOGUE: ¿Buenas?', 'DIALOGUE: Hola, Marta. Pasa, Marta.'], label + ': solo la primera');
    assert.equal(await page.locator('#gbCount').textContent(), '1 de 1', label);
    await page.fill('#gbFind', 'martam');
    assert.match(await page.locator('#gbCount').textContent(), /otras palabras: 1$/, label + ': dice que está dentro de otra palabra');
    await press('#gbClose');
    assert.equal(await page.locator('#guioneroBuscar').isVisible(), false, label);
    if (!touch) { await page.keyboard.press('Control+f'); assert.ok(await page.locator('#gbFind').isVisible(), label + ': Ctrl+F'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#guioneroBuscar').isVisible(), false); }

    // Versiones: antes de «Cambiar todo» quedó una. Volver a ella y deshacer.
    const now = await lines(page);
    await panel('herramientas');
    await press('#guioneroVersionesBtn');
    const rows = page.locator('.gv-row');
    await rows.first().waitFor();
    assert.match(await rows.first().textContent(), /Hoy, .*Antes de reemplazar «MARTA»/, label);
    await shot('versiones');
    await press(rows.first());
    assert.match(await page.locator('.gv-page').innerText(), /Pasa, Marta/, label + ': se lee antes de volver');
    await shot('version');
    await press('.gv-use');
    await page.locator('.gv-dialog').waitFor({ state: 'detached' });
    assert.deepEqual(await lines(page), original, label + ': vuelve a la versión');
    await page.evaluate(() => window.GuioneroScriptUndo.undo());
    assert.deepEqual(await lines(page), now, label + ': y se puede deshacer');
    await page.evaluate(() => window.GuioneroScriptUndo.redo());
    await panel('herramientas'); await press('#guioneroVersionesBtn'); await rows.first().waitFor();
    assert.match(await rows.first().textContent(), /Antes de volver/, label + ': lo que había también quedó guardado');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.gv-dialog').count(), 0, label);

    // Borrar mucho de golpe guarda antes lo que había, y sigue ahí al recargar.
    await page.evaluate(t => window.GuioneroScriptUndo.apply([{ t: 'ACTION', h: t }, { t: 'ACTION', h: 'fin' }]), 'palabra '.repeat(80).trim());
    await page.waitForTimeout(300);
    await page.evaluate(() => window.GuioneroScriptUndo.apply([{ t: 'ACTION', h: 'casi nada' }]));
    await page.waitForFunction(async () => (await window.GuioneroVersiones.list()).some(v => v.reason === 'cut' && v.words === 81));
    await page.evaluate(() => window.GuioneroSaveProject());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroVersiones && window.GuioneroStudio && window.GuioneroStudioBooting !== true);
    await page.waitForFunction(async () => (await window.GuioneroVersiones.list()).some(v => v.reason === 'cut'));
    const kept = await page.evaluate(() => { const day = 86400000, all = Array.from({ length: 100 }, (_, i) => ({ id: i, at: Date.now() - i * day / 4 })); const gone = new Set(window.GuioneroVersiones._extra(all)); return all.filter(v => !gone.has(v.id)).length; });
    assert.ok(kept >= 35 && kept <= 60, label + ': no crece sin fin (' + kept + ')');

    // Lo que se escribe suelto y luego un diálogo: se ofrece contarlo.
    await page.waitForFunction(() => !document.getElementById('guioneroSplash'));
    await panel('', false);
    await page.evaluate(() => window.GuioneroScriptUndo.apply([{ t: 'ACTION', h: 'Hola a todos, hoy les enseño cómo hago mis videos paso a paso desde mi casa.' }, { t: 'ACTION', h: 'Vamos a empezar.' }, { t: 'CHARACTER', h: 'JEFF' }, { t: 'DIALOGUE', h: 'Yo ayudo.' }]));
    const offer = page.locator('.script-duration-loose');
    await offer.waitFor({ state: 'visible' });
    assert.equal(await page.locator('#scriptDuration').getAttribute('data-words'), '2', label);
    await shot('suelto');
    await press(offer);
    await page.waitForFunction(() => document.getElementById('scriptDuration').dataset.words === '21');
    assert.equal(await offer.isVisible(), false, label);
    assert.deepEqual((await lines(page)).slice(0, 2).map(l => l.split(':')[0]), ['DIALOGUE', 'DIALOGUE'], label);
    assert.deepEqual(errors, [], label + ': errores');
    console.log('PASS buscar, versiones y duración ' + label);
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const phone = name => { const { defaultBrowserType, ...rest } = devices[name]; return rest; };
  try {
    await run(chromium, { viewport: { width: 1280, height: 800 } }, 'Escritorio');
    await run(chromium, { ...phone('Pixel 7'), viewport: { width: 360, height: 740 } }, 'Android 360');
    await run(webkit, phone('iPhone 13'), 'iPhone 13');
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
