'use strict';
// El reparto de la pantalla en computadora (guionero-distribucion.js) y la bienvenida de quien entra por primera vez (guionero-bienvenida.js).
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert/strict');
const { chromium, webkit, devices } = require('playwright');
const root = path.resolve(__dirname, '..'), shots = path.join(root, 'test-results', 'distribucion'), PORT = 4198;
fs.mkdirSync(shots, { recursive: true });
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); });
});
const ready = async page => { await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' }); await booted(page); };
const booted = async page => { await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroBienvenida && window.GuioneroStudioBooting !== true && !window.GuioneroProjectLibraryAPI.isBusy()); await page.waitForTimeout(500); };
const fill = page => page.evaluate(() => {
  const s = window.GuioneroStudio.exportState();
  s.pages[0].blocks = [{ type: 'SCENE', text: 'INT. CUARTO - NOCHE' }, ...Array.from({ length: 60 }, (_, i) => ({ type: 'ACTION', text: 'Línea ' + (i + 1) + ' del guion.' }))];
  window.GuioneroStudio.importState(s);
}).then(() => page.waitForTimeout(700));
const geometry = page => page.evaluate(() => {
  const box = s => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return r && r.width ? { l: Math.round(r.left), r: Math.round(r.right), t: Math.round(r.top), b: Math.round(r.bottom) } : null; };
  const cut = [...document.querySelectorAll('.topbar button, .script-rail button:not(.shade-swatch)')].filter(b => b.offsetParent).filter(b => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.left < 0 || r.right > innerWidth || !hit || !(b === hit || b.contains(hit)); }).map(b => b.id || b.textContent);
  return { top: box('.topbar'), menus: box('#guioneroMenubar'), tabs: box('.studio-tabs'), actions: box('.top-actions'), rail: box('#scriptRail'), page: box('#paper'), work: box('#workspace'), side: box('#sidebar'), panel: box('#gpMain'), title: box('#mainTitle'), save: box('#newScriptBtn'), foot: box('.gp-foot'), card: box('#sidebar .project-meta'), last: box('#googleDriveBtn') || box('#projectSaveAsBtn'), cut, over: document.documentElement.scrollWidth - innerWidth, h: innerHeight };
});

async function desktop(width, height) {
  const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width, height } })).newPage(), errors = [], at = width + '×' + height + ': ';
  page.on('pageerror', e => errors.push(e.message));
  try {
    await ready(page); await fill(page);
    let g = await geometry(page); const info = JSON.stringify(g);
    assert.deepEqual(g.cut, [], at + 'ningún botón se corta ni queda tapado ' + info); assert.ok(g.over <= 0, at + info);
    assert.ok(Math.abs(g.rail.l - g.page.l) <= 1 && Math.abs(g.rail.r - g.page.r) <= 1, at + 'la barra mide lo mismo que la hoja ' + info);
    assert.ok(Math.abs(g.rail.b - g.page.t) <= 1 && Math.abs(g.top.b - g.rail.t) <= 1, at + 'y está pegada entre la fila de arriba y la hoja ' + info);
    assert.ok(Math.abs((g.page.l - g.side.r) - (width - g.page.r)) <= 20, at + 'la hoja queda en el centro ' + info);
    for (const k of ['menus', 'tabs', 'actions']) assert.ok(g[k].t >= g.top.t && g[k].b <= g.top.b, at + k + ' en la fila de arriba ' + info);
    assert.ok(g.title.b < g.card.t && g.card.b <= g.save.t && g.save.t - g.card.b < 40 && g.last.b <= g.foot.t && Math.abs(g.foot.b - g.h) <= 1, at + 'panel: nombre, nuevo guion y las acciones arriba, el guardado abajo ' + info);
    assert.equal(await page.getByText('Mis guiones', { exact: true }).count(), 0, at + 'los guiones están solo en Proyectos');
    await page.screenshot({ path: path.join(shots, width + 'x' + height + '.png') });
    await page.evaluate(() => document.getElementById('workspace').scrollTo({ top: 700, behavior: 'instant' }));
    assert.deepEqual((await geometry(page)).rail, g.rail, at + 'al bajar, la barra sigue en su sitio');
    // Cerrar el panel deja más sitio; tocar una sección lo abre otra vez. Se recuerda.
    await page.click('#panelFoldBtn'); await page.waitForTimeout(200); g = await geometry(page);
    assert.ok(!g.panel && g.side.r - g.side.l === 66 && Math.abs(g.rail.l - g.page.l) <= 1, at + 'panel cerrado ' + JSON.stringify(g));
    await page.reload(); await booted(page); assert.equal((await geometry(page)).panel, null, at + 'sigue cerrado al volver');
    await page.click('[data-gp-tab="escenas"]'); assert.ok((await geometry(page)).panel, at + 'una sección lo abre');
    // La misma sección lo pliega y lo vuelve a abrir; otra sección solo cambia lo que se ve.
    const panel = async () => !!(await geometry(page)).panel;
    await page.click('[data-gp-tab="escenas"]'); assert.equal(await panel(), false, at + 'la misma sección lo pliega');
    await page.click('[data-gp-tab="escenas"]'); assert.equal(await panel(), true, at + 'y lo abre otra vez');
    await page.click('[data-gp-tab="proyecto"]'); assert.equal(await panel(), true, at + 'pasar a otra sección no lo pliega');
    await page.click('[data-gp-tab="proyecto"]'); assert.equal(await panel(), false, at + 'Proyecto se pliega con otro clic');
    await page.click('[data-gp-tab="proyecto"]'); assert.equal(await panel(), true);
    // Proyecto no lleva punto de color, salvo si algo no se pudo guardar.
    const dot = page.locator('#gpSaveDot'); for (const [state, on] of [['saved', false], ['saving', false], ['error', true]]) { await dot.evaluate((d, s) => { d.dataset.state = s; }, state); assert.equal(await dot.isVisible(), on, at + 'punto: ' + state); }
    // Exportar y Cuenta no se repiten arriba.
    assert.deepEqual(await page.locator('.topbar .top-actions button:visible').evaluateAll(b => b.map(x => x.id)), ['themeBtn'], at + 'arriba solo queda el modo claro u oscuro');
    assert.deepEqual(errors, []);
    console.log('PASS ' + at + 'el reparto de la pantalla');
  } catch (e) { await page.screenshot({ path: path.join(shots, 'error.png') }).catch(() => {}); throw e; } finally { await browser.close(); }
}

async function menus() {
  const browser = await chromium.launch(), page = await (await browser.newContext({ viewport: { width: 1366, height: 620 } })).newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const pickItem = async (menu, item) => { await page.click('[data-menu="' + menu + '"]'); await page.locator('.gd-menu button', { hasText: new RegExp('^' + item) }).click(); };
  try {
    await ready(page); await fill(page);
    // Los menús hacen lo mismo que los botones, sin perder la línea donde estabas.
    await page.evaluate(() => { const l = [...document.querySelectorAll('#script .script-line')].find(x => x.textContent === 'Línea 3 del guion.'); document.getElementById('script').focus(); getSelection().collapse(l.firstChild || l, 4); });
    const type = () => page.evaluate(() => [...document.querySelectorAll('#script .script-line')].find(x => x.textContent === 'Línea 3 del guion.').dataset.type);
    await pickItem('Formato', 'Diálogo'); assert.equal(await type(), 'DIALOGUE'); await pickItem('Editar', 'Deshacer'); assert.equal(await type(), 'ACTION');
    // Rehacer es Ctrl+Mayús+Z; Ctrl+Y no hace nada.
    await page.keyboard.press('Control+y'); assert.equal(await type(), 'ACTION'); await page.keyboard.press('Control+Shift+Z'); assert.equal(await type(), 'DIALOGUE'); await page.keyboard.press('Control+z'); assert.equal(await type(), 'ACTION');
    assert.equal(await page.getAttribute('#scriptRedoBtn', 'title'), 'Rehacer (Ctrl+Shift+Z)');
    // Exportar desde Archivo sigue sacando el guion.
    const [file] = await Promise.all([page.waitForEvent('download'), pickItem('Archivo', 'Exportar Fountain')]); assert.match(file.suggestedFilename(), /\.fountain$/);
    // Estructuras narrativas abre con las tarjetas, sin texto antes ni franja vacía debajo.
    await pickItem('Herramientas', 'Estructura');
    assert.deepEqual(await page.evaluate(() => [document.getElementById('guioneroStructureBody').firstElementChild.className, document.querySelectorAll('.guionero-structure-card').length > 3, document.getElementById('guioneroStructureFooter').offsetHeight]), ['guionero-structure-list', true, 0]);
    await page.locator('.guionero-structure-card').first().click(); assert.ok(await page.locator('#guioneroStructureFooter button').first().isVisible(), 'dentro de una, se puede volver'); await page.locator('#guioneroStructureModal [data-close-structure]').first().click();
    await pickItem('Ver', 'Node'); assert.equal(await page.getAttribute('#tabNote', 'aria-selected'), 'true');
    await page.click('[data-menu="Formato"]'); assert.equal(await page.locator('.gd-menu button:not(:disabled)').count(), 0, 'fuera de Script no se da formato');
    // Con el teclado: flechas y Escape.
    await page.keyboard.press('Escape'); assert.equal(await page.locator('.gd-menu').isVisible(), false);
    await page.focus('[data-menu="Archivo"]'); await page.keyboard.press('ArrowDown'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Nuevo guion');
    await page.keyboard.press('ArrowLeft'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Cómo funciona Guionero'); await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.menu), 'Ayuda');
    await pickItem('Ver', 'Script');
    // Los guiones, en Proyectos: el abierto va marcado y con un clic se cambia.
    await page.fill('#mainTitle', 'Uno'); await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow());
    await page.click('#newScriptBtn'); await page.getByRole('button', { name: 'Crear guion' }).click();
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Mi guion' && !window.GuioneroProjectLibraryAPI.isBusy()); await page.waitForTimeout(400);
    await page.click('.guionero-project-trigger');
    assert.deepEqual(await page.locator('.guionero-project-name').allTextContents().then(a => a.sort()), ['Mi guion', 'Uno']);
    assert.equal(await page.locator('.guionero-project-option[aria-current] .guionero-project-name').textContent(), 'Mi guion');
    await page.click('.guionero-project-trigger'); assert.equal(await page.locator('.guionero-project-menu').isVisible(), false, 'Proyectos se abre y se cierra con el mismo botón'); await page.click('.guionero-project-trigger');
    await page.locator('.guionero-project-option', { hasText: 'Uno' }).click(); await page.waitForTimeout(300);
    const ask = page.locator('[role="dialog"] button.primary, [role="dialog"] .primary-button').first(); if (await ask.isVisible().catch(() => false)) await ask.click();
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Uno');
    // Una ventana estrecha vuelve al menú de antes, y al ensancharla todo regresa.
    await page.setViewportSize({ width: 600, height: 700 }); await page.waitForTimeout(400);
    assert.deepEqual(await page.evaluate(() => [document.querySelector('.topbar .doc-heading') !== null, document.querySelector('.topbar').nextElementSibling.className, !!document.getElementById('guioneroMenubar'), document.getElementById('scriptRail').style.width]), [true, 'studio-tabs', false, '']);
    await page.setViewportSize({ width: 1366, height: 620 }); await page.waitForTimeout(400);
    const g = await geometry(page); assert.ok(g.menus && g.title.b < g.save.t && Math.abs(g.rail.l - g.page.l) <= 1, JSON.stringify(g));
    assert.equal(await page.inputValue('#mainTitle'), 'Uno');
    assert.deepEqual(errors, []);
    console.log('PASS menús, lista de guiones y ventana estrecha');
  } catch (e) { await page.screenshot({ path: path.join(shots, 'error.png') }).catch(() => {}); throw e; } finally { await browser.close(); }
}

async function welcome(type, device, label) {
  const browser = await type.launch(), context = await browser.newContext(device), page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const press = l => device.hasTouch ? l.tap() : l.click(), next = () => press(page.locator('.gw-next'));
  const inside = async step => { const bad = await page.evaluate(() => { const d = document.querySelector('.gw-dialog').getBoundingClientRect(), b = document.querySelector('.gw-body'); const f = [...document.querySelectorAll('.gw-dialog footer button')].filter(x => { const r = x.getBoundingClientRect(); return x.style.visibility !== 'hidden' && (r.right > d.right || r.bottom > d.bottom || r.height > 60); }); return d.left < 0 || d.right > innerWidth || d.top < 0 || d.bottom > innerHeight || b.scrollWidth > b.clientWidth || f.length > 0; }); assert.equal(bad, false, label + ': cabe en la pantalla, paso ' + step); await page.screenshot({ path: path.join(shots, 'bienvenida-' + label.replace(/\W+/g, '-') + '-' + step + '.png') }); };
  try {
    await context.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false })); // En las pruebas no sale sola.
    await page.goto('http://127.0.0.1:' + PORT + '/'); await page.waitForSelector('.gw-overlay', { timeout: 15000 });
    await inside(1); await press(page.locator('.gw-choices label', { hasText: 'Un Short o un reel' })); await next();
    await inside(2); for (const v of ['node', 'paint', 'script']) { await press(page.locator('.gw-tabs [data-view="' + v + '"]')); assert.match(await page.locator('.gw-stage b').textContent(), new RegExp(v, 'i')); } await next();
    await press(page.locator('.gw-choices label', { hasText: 'Oscuro' })); assert.equal(await page.evaluate(() => document.body.dataset.theme), 'dark', label + ': el modo se ve al elegirlo'); await inside(3); await next();
    await inside(4); assert.equal(await page.inputValue('.gw-name'), ''); await page.fill('.gw-name', 'Mi gato habla'); await next(); await page.waitForTimeout(700);
    const made = await page.evaluate(() => ({ title: document.getElementById('mainTitle').value, first: document.querySelector('#script .script-line').textContent, words: document.getElementById('scriptDuration').dataset.words }));
    assert.equal(made.title, 'Mi gato habla'); assert.match(made.first, /^\[.+: .+\]$/, label + ': la guía va entre corchetes'); assert.equal(made.words, '0', label + ': la guía no cuenta en la duración');
    // No vuelve a salir, y el repaso no toca el guion.
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow()); await page.reload(); await booted(page); await page.waitForTimeout(1500);
    assert.equal(await page.locator('.gw-overlay').count(), 0, label + ': solo sale la primera vez'); assert.equal(await page.inputValue('#mainTitle'), 'Mi gato habla');
    await page.evaluate(() => document.getElementById('guioneroTourBtn').click()); assert.equal(await page.locator('.gw-dots i').count(), 2); await next(); await next();
    assert.equal(await page.locator('.gw-overlay').count(), 0); assert.equal(await page.evaluate(() => document.querySelector('#script .script-line').textContent), made.first);
    // Quien ya tiene algo escrito no la ve, aunque no la haya visto nunca.
    await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('guionero_bienvenida')) localStorage.removeItem(k); });
    await page.reload(); await booted(page); await page.waitForTimeout(1500); assert.equal(await page.locator('.gw-overlay').count(), 0, label + ': no sale encima de un guion escrito');
    assert.deepEqual(errors, []);
    // Omitir deja el guion vacío como estaba.
    const other = await browser.newContext(device), p2 = await other.newPage(); await other.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
    await p2.goto('http://127.0.0.1:' + PORT + '/'); await p2.waitForSelector('.gw-overlay', { timeout: 15000 }); await p2.locator('.gw-skip').click();
    assert.deepEqual(await p2.evaluate(() => [document.getElementById('mainTitle').value, document.getElementById('script').textContent.trim(), document.querySelectorAll('.gw-overlay').length]), ['Mi guion', '', 0]);
    console.log('PASS ' + label + ': la bienvenida');
  } catch (e) { await page.screenshot({ path: path.join(shots, 'error.png') }).catch(() => {}); throw e; } finally { await browser.close(); }
}

(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  let failed = false;
  for (const run of [
    () => desktop(1366, 620), () => desktop(1920, 950), () => desktop(1000, 620), () => menus(),
    () => welcome(chromium, { viewport: { width: 1366, height: 620 } }, 'computadora'),
    () => welcome(chromium, devices['Pixel 7'], 'Android'), () => welcome(webkit, devices['iPhone SE'], 'iPhone SE')
  ]) { try { await run(); } catch (e) { failed = true; console.error('FAIL', e?.stack || e); } }
  server.close(); process.exit(failed ? 1 : 0);
})();
