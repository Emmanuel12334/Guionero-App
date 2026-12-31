'use strict';
// Panel lateral: todo el panel baja de forma normal y las escenas y los personajes se ven
// completos debajo de la búsqueda, sin una cajita aparte con flechas pequeñas.
// Corre en escritorio (Chromium, pantalla de portátil), Android (Pixel 7) e iPhone (WebKit).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  });
});
const PORT = 4183;

const SCENES = 14;
const CHARACTERS = ['ENMA', 'LUIS', 'MARTA', 'DON PEPE', 'LA VECINA', 'EL PERRO'];

function buildBlocks() {
  const blocks = [];
  for (let i = 1; i <= SCENES; i++) {
    blocks.push({ type:'SCENE', text:'INT. LUGAR ' + i + ' - NOCHE' });
    blocks.push({ type:'ACTION', text:'Pasa algo en el lugar ' + i + '.' });
    const name = CHARACTERS[(i - 1) % CHARACTERS.length];
    blocks.push({ type:'CHARACTER', text:name });
    blocks.push({ type:'DIALOGUE', text:'Hola, esto es la escena ' + i + '.' });
  }
  return blocks;
}

async function boot(page, label) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'sidebar-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  model.pages = [{ id, created:Date.now(), enabled:true, blocks:buildBlocks() }];
  model.pageIds = [id];
  model.connections = [{ id:'sidebar-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#sceneNav .nav-item').length === n && document.getElementById('paneScript')?.classList.contains('active'), SCENES, { timeout:10000 });
  return errors;
}

// El panel tiene una tira de secciones a la izquierda y al lado la sección abierta, que baja entera.
const ALL = {
  proyecto:['#sidebarTitle','#newScriptBtn','.guionero-project-trigger','#projectImportBtn','#projectSaveBtn','#projectSaveAsBtn','#googleDriveBtn','#scriptSaveIndicator','#sidebarSaveFooter'],
  escenas:['#navSearch','#sceneNav .nav-item'],
  personajes:['#navSearch','#characterNav .nav-item'],
  herramientas:['#guioneroBuscarBtn','#guioneroVersionesBtn','#guioneroStructureBtn','#editorCopyBtn'],
  cuenta:['#guioneroSettingsBtn']
};
function measure(selectors) {
  const main = document.getElementById('gpMain'), sidebar = document.getElementById('sidebar');
  const box = main.getBoundingClientRect(), rail = document.querySelector('.gp-rail').getBoundingClientRect(), sb = sidebar.getBoundingClientRect();
  const visibleAndOnTop = el => {
    const r = el.getBoundingClientRect();
    if (r.height < 10 || r.width < 10 || r.top < box.top - 1 || r.bottom > box.bottom + 1 || r.left < box.left - 1 || r.right > box.right + 1) return false;
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  };
  const seen = {};
  for (const sel of selectors) {
    seen[sel] = [...document.querySelectorAll(sel)].filter(el => el.offsetParent).map(el => { el.scrollIntoView({ block:'center' }); return visibleAndOnTop(el); });
  }
  return {
    section: sidebar.dataset.gp, seen, overflowY: getComputedStyle(main).overflowY,
    sideways: main.scrollWidth - main.clientWidth, railInside: rail.left >= sb.left - 1 && rail.bottom <= sb.bottom + 1 && box.left >= rail.right - 1,
    tabs: [...document.querySelectorAll('[data-gp-tab]')].map(t => { const r = t.getBoundingClientRect(), s = t.querySelector('span').getBoundingClientRect(); return { name:t.dataset.gpTab, selected:t.getAttribute('aria-selected'), w:r.width, h:r.height, fits:s.width <= r.width + 1 && r.bottom <= rail.bottom + 1, icon:getComputedStyle(t, '::before').maskImage || getComputedStyle(t, '::before').webkitMaskImage }; }),
    icons: [...main.querySelectorAll('.outline-button,.primary-button')].filter(b => b.offsetParent).map(b => ({ id:b.id, icon:getComputedStyle(b, '::before').maskImage || getComputedStyle(b, '::before').webkitMaskImage })),
    pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
}

async function checkSections(page, label, touch) {
  const press = locator => touch ? locator.tap() : locator.click();
  // En la computadora el nombre del guion va arriba del panel, en todas las secciones.
  const SECTIONS = touch ? ALL : { ...ALL, proyecto:ALL.proyecto.slice(1) };
  if (!touch) assert.equal(await page.locator('#gpMain #mainTitle').isVisible(), true, label + ': el nombre del guion está arriba del panel');
  for (const [name, selectors] of Object.entries(SECTIONS)) {
    if (await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, name)) await press(page.locator('[data-gp-tab="' + name + '"]')); // En computadora, tocar la sección abierta la pliega.
    const m = await page.evaluate(measure, selectors), info = label + ' · ' + name + ': ' + JSON.stringify(m);
    assert.equal(m.section, name, info);
    for (const sel of selectors) assert.ok(m.seen[sel].length && m.seen[sel].every(Boolean), 'debe verse ' + sel + ' ' + info);
    for (const [other, list] of Object.entries(SECTIONS)) if (other !== name) for (const sel of list) if (!selectors.includes(sel)) assert.equal(await page.locator(sel).first().isVisible(), false, sel + ' es de la sección ' + other + ' ' + info);
    assert.equal(m.overflowY, 'auto', 'la sección debe poder bajar ' + info);
    assert.ok(m.sideways <= 1 && m.pageOverflowX <= 2 && m.railInside, 'nada se sale a lo ancho ' + info);
    for (const t of m.tabs) { assert.ok(t.fits && t.h >= 44 && /svg/.test(t.icon), 'la sección ' + t.name + ' tiene icono y nombre completos ' + info); assert.equal(t.selected, String(t.name === name), info); }
    for (const i of m.icons) assert.match(i.icon, /svg/, i.id + ' debe tener su icono ' + info);
    if (name === 'escenas') assert.equal(m.seen['#sceneNav .nav-item'].length, SCENES, 'deben listarse todas las escenas ' + info);
    if (name === 'personajes') assert.equal(m.seen['#characterNav .nav-item'].length, CHARACTERS.length, 'deben listarse todos los personajes ' + info);
  }
}

// Cada personaje se abre y se cierra; dentro salen las hojas donde está, una vez cada una y las mismas que se ven en el papel.
async function checkCharacterPages(page, label, press) {
  await press(page.locator('[data-gp-tab="personajes"]'));
  const enma = page.locator('.nav-character[data-name="ENMA"]'), luis = page.locator('.nav-character[data-name="LUIS"]');
  const pagesIn = item => item.locator('.nav-page').evaluateAll(list => list.map(b => b.textContent.trim()));
  assert.equal(await page.locator('.nav-page').count(), 0, label + ': al principio están cerrados');
  await press(enma.locator('.nav-item'));
  const expected = await page.evaluate(() => {
    const y = el => el.getBoundingClientRect().top, numbers = [...document.querySelectorAll('.script-page-number')], out = new Set();
    for (const l of document.querySelectorAll('#script .script-line[data-type="CHARACTER"]')) if (l.textContent.trim() === 'ENMA') out.add(Math.max(1, numbers.filter(n => y(n) <= y(l)).length));
    return [...out].map(n => 'ENMA Página ' + n);
  });
  assert.ok(expected.length > 1, label + ': el guion de prueba tiene a ENMA en varias hojas');
  assert.deepEqual(await pagesIn(enma), expected, label + ': las hojas de ENMA');
  await press(luis.locator('.nav-item'));
  assert.ok((await pagesIn(luis)).length >= 1 && (await pagesIn(enma)).length, label + ': se pueden tener varios abiertos');
  await press(luis.locator('.nav-item'));
  assert.equal(await luis.locator('.nav-pages').isVisible(), false, label + ': otro toque lo cierra');
  const fits = await page.evaluate(() => { const m = document.getElementById('gpMain'); return m.scrollWidth - m.clientWidth <= 1 && [...document.querySelectorAll('.nav-page')].every(b => b.scrollWidth <= b.clientWidth + 1); });
  assert.ok(fits, label + ': las hojas caben a lo ancho');
  if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + '/' + label.replace(/\W+/g, '-') + '.png' });
  // Una hoja lleva a la línea del personaje en esa hoja.
  await press(enma.locator('.nav-page').last());
  await page.waitForFunction(n => {
    const lines = [...document.querySelectorAll('#script .script-line[data-type="CHARACTER"]')].filter(l => l.textContent.trim() === 'ENMA');
    return lines.some(l => { const r = l.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && window.GuioneroScriptPages.pagesOf([l])[0] === n; });
  }, Number(expected.at(-1).match(/\d+$/)[0]), { timeout:5000 });
}

async function runDesktop(width, height) {
  const label = 'Escritorio ' + width + 'x' + height;
  const browser = await chromium.launch({ headless:true });
  const page = await browser.newPage({ viewport:{ width, height } });
  try {
    const errors = await boot(page, label);
    await checkSections(page, label, false);
    // En Node y en Paint el panel sigue teniendo lo mismo.
    await page.locator('#tabNote').click();
    await page.locator('[data-gp-tab="proyecto"]').click();
    assert.ok(await page.locator('#projectSaveBtn').isVisible(), label + ': también en Node');
    await page.locator('#tabScript').click();

    await checkCharacterPages(page, label, l => l.click());
    // También desde Node: vuelve al guion.
    await page.locator('#tabNote').click();
    await page.locator('.nav-character[data-name="ENMA"] .nav-page').first().click();
    await page.waitForFunction(() => document.getElementById('paneScript').classList.contains('active') && [...document.querySelectorAll('#script .script-line[data-type="CHARACTER"]')].some(l => { const r = l.getBoundingClientRect(); return l.textContent.trim() === 'ENMA' && r.top >= 0 && r.bottom <= innerHeight; }), null, { timeout:5000 });

    // Las escenas bajan con la rueda del ratón.
    await page.locator('[data-gp-tab="escenas"]').click();
    const box = await page.locator('#gpMain').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 200);
    for (let i = 0; i < 20; i++) await page.mouse.wheel(0, 200);
    await page.waitForFunction(() => { const s = document.getElementById('gpMain'); return s.scrollTop > 0 && s.scrollTop >= s.scrollHeight - s.clientHeight - 2; }, null, { timeout:5000 });
    // Hacer clic en la última escena lleva al guion.
    await page.locator('#sceneNav .nav-item').last().click();
    await page.waitForFunction(() => { const s = [...document.querySelectorAll('#script .script-line[data-type="SCENE"]')].pop(); const r = s.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, null, { timeout:5000 });

    // La búsqueda filtra, y al cambiar de sección empieza limpia.
    await page.locator('[data-gp-tab="personajes"]').click();
    await page.locator('#navSearch').fill('pepe');
    await page.waitForFunction(() => document.querySelectorAll('#characterNav .nav-item').length === 1, null, { timeout:5000 });
    await page.locator('[data-gp-tab="escenas"]').click();
    assert.equal(await page.locator('#sceneNav .nav-item').count(), SCENES, label + ': la búsqueda de personajes no esconde escenas');
    // Con el teclado: flechas para pasar de una sección a otra.
    await page.locator('[data-gp-tab="escenas"]').focus();
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => window.GuioneroPanel.current()), 'personajes', label + ': las flechas cambian de sección');
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': cada cosa en su sección, con icono, y las listas bajan enteras');
  } finally { await browser.close(); }
}

async function runPhone(browserType, device, label) {
  const browser = await browserType.launch({ headless:true });
  const context = await browser.newContext({ ...device });
  const page = await context.newPage();
  try {
    const errors = await boot(page, label);
    await page.waitForFunction(() => window.__guioneroMobileTouchDevice === true, null, { timeout:10000 });
    const bar = await page.locator('#guioneroMobileScriptToolbar [data-script-type]').evaluateAll(list => list.map(b => { const i = b.querySelector('.mobile-tool-icon'), r = i.getBoundingClientRect(), l = b.querySelector('.mobile-tool-label').getBoundingClientRect(); return { type:b.dataset.scriptType, w:r.width, above:r.bottom <= l.top + 1, icon:getComputedStyle(i).maskImage || getComputedStyle(i).webkitMaskImage }; }));
    assert.equal(new Set(bar.map(b => b.icon)).size, 7, label + ': cada tipo de línea tiene su propio icono');
    for (const b of bar) assert.ok(b.w >= 18 && b.above && /svg/.test(b.icon), label + ': icono arriba y nombre abajo ' + JSON.stringify(b));
    const open = async () => {
      await page.locator('#mobileMenuBtn').tap();
      await page.waitForFunction(() => { const s = document.getElementById('sidebar'); return s.classList.contains('open') && s.getBoundingClientRect().left > -2; }, null, { timeout:5000 });
      await page.waitForTimeout(300);
    };
    await open();
    await checkSections(page, label, true);

    // La lista de guiones guardados cabe dentro del menú.
    await page.locator('[data-gp-tab="proyecto"]').tap();
    await page.locator('.guionero-project-trigger').tap();
    const menu = await page.evaluate(() => { const r = document.querySelector('.guionero-project-menu').getBoundingClientRect(), s = document.getElementById('sidebar').getBoundingClientRect(); return { left:r.left, right:r.right, bottom:r.bottom, side:s.right, height:innerHeight }; });
    assert.ok(menu.left >= 0 && menu.right <= menu.side + 1 && menu.bottom <= menu.height + 1, label + ': la lista de guiones cabe en el menú ' + JSON.stringify(menu));
    await page.locator('.guionero-project-trigger').tap();

    // Tocar una hoja de un personaje lleva a su línea y cierra el menú.
    await checkCharacterPages(page, label, l => l.tap());
    await page.waitForFunction(() => !document.getElementById('sidebar').classList.contains('open'), null, { timeout:5000 });
    await open();
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': iconos de la barra y panel por secciones');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  let failed = false;
  const runs = [
    () => runDesktop(1366, 768),
    () => runDesktop(1000, 620),
    () => runPhone(chromium, devices['Pixel 7'], 'Android Pixel 7'),
    () => runPhone(webkit, devices['iPhone 13'], 'iPhone 13'),
    () => runPhone(webkit, devices['iPhone SE'], 'iPhone SE')
  ];
  for (const run of runs) {
    try { await run(); } catch (error) { failed = true; console.error('FAIL', error && error.message || error); }
  }
  server.close();
  process.exit(failed ? 1 : 0);
})();
