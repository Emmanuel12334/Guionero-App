'use strict';
// Lista de proyectos guardados: el recuadro cubre todo el nombre y la fecha, la × pregunta y borra uno,
// y las casillas marcan varios (de una en una o arrastrando) para borrarlos juntos.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4203;
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type':mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' }); res.end(data); });
});
const LONG = 'Prueba de un título muy largo que no cabe en una sola línea (versión de este dispositivo)';

async function boot(page) {
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroProjectLibraryAPI && !!document.querySelector('.guionero-project-trigger'));
  await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
}
const ids = page => page.evaluate(() => window.GuioneroProjectLibraryAPI.projectIds().sort());
const marked = page => page.evaluate(() => [...document.querySelectorAll('.guionero-project-row')].map((r, i) => r.querySelector('.guionero-project-check').getAttribute('aria-checked') === 'true' ? i : -1).filter(i => i >= 0));

async function run(browserType, options, label, phone) {
  const browser = await browserType.launch();
  const context = await browser.newContext(options), page = await context.newPage(), errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const press = locator => phone ? locator.tap() : locator.click();
  // Tras los eventos de arrastre simulados, el navegador de la prueba a veces no convierte en clic el toque siguiente.
  const pressFor = async (locator, expected) => { await press(locator); await expected.waitFor({ state:'visible', timeout:1500 }).catch(() => press(locator)); await expected.waitFor({ state:'visible' }); };
  const openList = async () => {
    if (phone && !(await page.evaluate(() => document.getElementById('sidebar').classList.contains('open')))) { await page.locator('#mobileMenuBtn').tap(); await page.waitForTimeout(500); }
    if (await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, 'proyecto')) await press(page.locator('[data-gp-tab="proyecto"]')); // En computadora, tocar la sección abierta la pliega.
    if (await page.locator('.guionero-project-menu').isHidden()) await press(page.locator('.guionero-project-trigger'));
    await page.locator('.guionero-project-list').waitFor({ state:'visible' });
  };
  try {
    await boot(page);
    await page.fill('#mainTitle', 'Guion abierto');
    await page.evaluate(() => window.GuioneroSaveProject());
    await page.evaluate(async LONG => {
      const api = window.GuioneroProjectLibraryAPI, base = api.snapshot();
      for (let i = 0; i < 16; i++) await api.saveCloudRecord({ ...base, id:'viejo-' + String(i).padStart(2, '0'), title:i % 3 ? 'Mi guion para YouTube' : LONG, updatedAt:1766700000000 - i * 1000 });
    }, LONG);
    const activeId = await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId());
    await openList();
    assert.equal(await page.locator('.guionero-project-current').textContent(), 'Proyectos', label + ': el botón dice «Proyectos», no el nombre del guion');
    assert.equal(await page.locator('.guionero-project-row').count(), 17, label + ': salen todos');
    assert.ok((await page.locator('.guionero-project-row .guionero-project-date').allTextContents()).every(x => /\d/.test(x)), label + ': cada uno con su fecha');

    // El recuadro de cada fila contiene su nombre y su fecha, y ninguna pisa a la siguiente.
    const boxes = await page.evaluate(() => [...document.querySelectorAll('.guionero-project-row')].map(r => { const b = r.getBoundingClientRect(), o = r.querySelector('.guionero-project-option').getBoundingClientRect(), n = r.querySelector('.guionero-project-name').getBoundingClientRect(), d = r.querySelector('.guionero-project-date').getBoundingClientRect(); return { top:b.top, bottom:b.bottom, oTop:o.top, oBottom:o.bottom, nTop:n.top, dBottom:d.bottom, lines:Math.round(n.height / 17) }; }));
    assert.ok(boxes.some(b => b.lines >= 2), label + ': hay nombres de varias líneas en la prueba');
    boxes.forEach((b, i) => {
      assert.ok(b.nTop >= b.oTop && b.dBottom <= b.oBottom + .5 && b.dBottom <= b.bottom + .5, label + ': el recuadro cubre todo el texto ' + JSON.stringify(b));
      if (i) assert.ok(b.top >= boxes[i - 1].bottom, label + ': las filas no se pisan');
    });
    const fit = await page.evaluate(() => { const m = document.querySelector('.guionero-project-menu').getBoundingClientRect(), l = document.querySelector('.guionero-project-list'), x = document.querySelector('.guionero-project-remove').getBoundingClientRect(); return { left:m.left, right:m.right, top:m.top, bottom:m.bottom, w:innerWidth, h:innerHeight, xRight:x.right, scrolls:l.scrollHeight > l.clientHeight, sideways:l.scrollWidth > l.clientWidth }; });
    assert.ok(fit.left >= 0 && fit.right <= fit.w && fit.top >= 0 && fit.bottom <= fit.h && fit.xRight <= fit.right && fit.scrolls && !fit.sideways, label + ': la lista cabe en la pantalla ' + JSON.stringify(fit));
    if (process.env.SHOTS) await page.screenshot({ path:process.env.SHOTS + '/lista-' + label.replace(/\W+/g, '-') + '-1.png' });

    // La × pregunta: «No» no borra; «Sí» borra solo ese y la lista sigue abierta.
    const row = id => page.locator('.guionero-project-row[data-value="' + id + '"]');
    await press(row('viejo-01').locator('.guionero-project-remove'));
    const dialog = page.locator('.guionero-project-dialog');
    assert.match(await dialog.textContent(), /¿Quieres eliminar «Mi guion para YouTube»\?.*No se puede deshacer/, label + ': pregunta antes de borrar');
    if (process.env.SHOTS) await page.screenshot({ path:process.env.SHOTS + '/lista-' + label.replace(/\W+/g, '-') + '-2.png' });
    await press(dialog.getByRole('button', { name:'No', exact:true }));
    assert.equal((await ids(page)).length, 17, label + ': «No» no borra nada');
    await press(row('viejo-01').locator('.guionero-project-remove'));
    await press(dialog.getByRole('button', { name:'Sí, eliminar' }));
    await page.waitForFunction(() => !window.GuioneroProjectLibraryAPI.projectIds().includes('viejo-01'));
    await page.waitForFunction(() => document.querySelectorAll('.guionero-project-row').length === 16);
    assert.equal(await page.locator('.guionero-project-menu').isVisible(), true, label + ': la lista sigue abierta para borrar otro');

    // Casillas: un toque marca una y otro la quita.
    const checks = page.locator('.guionero-project-check'), del = page.locator('.guionero-project-delete-marked');
    assert.equal(await del.isDisabled(), true, label + ': sin marcas no se puede eliminar');
    await press(checks.nth(1)); assert.deepEqual(await marked(page), [1], label + ': un toque marca una');
    await press(checks.nth(1)); assert.deepEqual(await marked(page), [], label + ': otro toque la quita');

    // Apretar y bajar sin soltar marca todas las que hay hasta ahí. Volver a subir las quita.
    const at = async i => { const b = await checks.nth(i).boundingBox(); return { x:b.x + b.width / 2, y:b.y + b.height / 2 }; };
    // En pantallas bajas se ven menos filas: se baja hasta la última que no toca el borde.
    const far = await page.evaluate(() => { const b = document.querySelector('.guionero-project-list').getBoundingClientRect().bottom - 38; return Math.min(4, [...document.querySelectorAll('.guionero-project-check')].filter(c => { const r = c.getBoundingClientRect(); return r.top + r.height / 2 < b; }).length - 1); });
    assert.ok(far >= 2, label + ': se ven al menos tres proyectos sin desplazar');
    const until = n => Array.from({ length:n }, (_, i) => i + 1);
    const from = await at(1), mid = await at(far), back = await at(far - 1);
    if (phone && browserType === chromium) {
      const cdp = await context.newCDPSession(page), touch = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints:p ? [p] : [] });
      await touch('touchStart', from); for (let k = 1; k <= 6; k++) await touch('touchMove', { x:from.x, y:from.y + (mid.y - from.y) * k / 6 });
      assert.deepEqual(await marked(page), until(far), label + ': arrastrar con el dedo marca hasta ahí');
      await touch('touchMove', back); await touch('touchEnd');
    } else if (phone) { // WebKit de Playwright no simula arrastres con el dedo: se envían los mismos eventos.
      const send = (type, p) => page.evaluate(([type, p]) => { const target = type === 'pointerdown' ? document.elementFromPoint(p.x, p.y) : window; target.dispatchEvent(new PointerEvent(type, { bubbles:true, cancelable:true, pointerId:7, pointerType:'touch', isPrimary:true, clientX:p.x, clientY:p.y })); }, [type, p]);
      await send('pointerdown', from); await send('pointermove', mid);
      assert.deepEqual(await marked(page), until(far), label + ': arrastrar con el dedo marca hasta ahí');
      await send('pointermove', back); await send('pointerup', back);
    } else {
      await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(mid.x, mid.y, { steps:6 });
      assert.deepEqual(await marked(page), until(far), label + ': arrastrar marca hasta ahí');
      await page.mouse.move(back.x, back.y, { steps:3 }); await page.mouse.up();
    }
    assert.deepEqual(await marked(page), until(far - 1), label + ': al subir se quita la que sobra');
    assert.equal(await page.locator('.guionero-project-menu-heading').textContent(), far === 2 ? '1 marcado' : (far - 1) + ' marcados');
    if (process.env.SHOTS) await page.screenshot({ path:process.env.SHOTS + '/lista-' + label.replace(/\W+/g, '-') + '-3.png' });

    // Con el puntero en el borde de abajo la lista baja sola y sigue marcando.
    if (!phone) {
      const start = await at(far), box = await page.locator('.guionero-project-list').boundingBox();
      await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(start.x, box.y + box.height - 2, { steps:5 });
      await page.waitForFunction(() => { const l = document.querySelector('.guionero-project-list'); return l.scrollTop + l.clientHeight >= l.scrollHeight - 1; });
      await page.mouse.up();
      assert.equal((await marked(page)).length, 15, label + ': marca también las que estaban más abajo');
      await page.locator('.guionero-project-list').evaluate(l => { l.scrollTop = 0; });
      const top = await at(far); await page.mouse.move(top.x, top.y); await page.mouse.down(); await page.mouse.move(top.x, box.y + box.height - 2, { steps:5 });
      await page.waitForFunction(() => { const l = document.querySelector('.guionero-project-list'); return l.scrollTop + l.clientHeight >= l.scrollHeight - 1; });
      await page.mouse.up();
      assert.deepEqual(await marked(page), until(far - 1), label + ': empezar en una marcada quita las marcas');
    }

    // Eliminar borra los marcados, y nada más.
    const before = await ids(page), gone = await page.evaluate(() => [...document.querySelectorAll('.guionero-project-row.marked')].map(r => r.dataset.value));
    await pressFor(del, dialog);
    assert.match(await dialog.textContent(), far === 2 ? /¿Quieres eliminar «/ : new RegExp('¿Quieres eliminar ' + (far - 1) + ' proyectos\\?'), label + ': dice cuántos');
    await press(dialog.getByRole('button', { name:'Sí, eliminar' }));
    await page.waitForFunction(n => window.GuioneroProjectLibraryAPI.projectIds().length === n, 17 - far);
    assert.deepEqual(await ids(page), before.filter(id => !gone.includes(id)), label + ': borra solo los marcados');
    assert.equal(await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId()), activeId, label + ': el guion abierto no cambia');

    // Teclado: la barra espaciadora marca.
    if (!phone) { await openList(); await checks.nth(2).focus(); await page.keyboard.press('Space'); assert.deepEqual(await marked(page), [2], label + ': la barra espaciadora marca'); await page.keyboard.press('Space'); }

    // Borrar el que está abierto abre otro de los que quedan.
    await openList();
    const newest = (await ids(page)).filter(id => /^viejo/.test(id))[0];
    await press(row(activeId).locator('.guionero-project-remove'));
    assert.match(await dialog.textContent(), /Es el guion que tienes abierto/, label + ': avisa si es el que está abierto');
    await press(dialog.getByRole('button', { name:'Sí, eliminar' }));
    await page.waitForFunction(id => !window.GuioneroProjectLibraryAPI.projectIds().includes(id), activeId);
    assert.equal(await page.evaluate(() => window.GuioneroProjectLibraryAPI.activeId()), newest, label + ': se abre el más reciente de los que quedan');

    // Borrarlos todos deja uno en blanco para escribir, y al volver a abrir no reaparece ninguno.
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.deleteProjects(window.GuioneroProjectLibraryAPI.projectIds()));
    assert.equal((await ids(page)).length, 1, label + ': queda un guion en blanco');
    await boot(page);
    const left = await ids(page);
    assert.ok(left.length === 1 && !/^viejo/.test(left[0]) && left[0] !== activeId, label + ': los borrados no vuelven ' + left);
    assert.equal(await page.inputValue('#mainTitle'), 'Mi guion');
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': lista de proyectos, ×, casillas y arrastre');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    await run(chromium, { viewport:{ width:1366, height:768 } }, 'Escritorio 1366', false);
    await run(chromium, { viewport:{ width:1000, height:620 } }, 'Escritorio 1000', false);
    await run(chromium, { ...devices['Pixel 7'] }, 'Android Pixel 7', true);
    await run(webkit, { ...devices['iPhone 13'] }, 'iPhone 13', true);
    await run(webkit, { ...devices['iPhone SE'] }, 'iPhone SE', true);
  } finally { server.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
