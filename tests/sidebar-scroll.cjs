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

// Mide el panel: si la lista tiene su propia caja con barra (las flechitas) y si cada fila se ve y se puede tocar.
function measure() {
  const sidebar = document.getElementById('sidebar');
  const nav = sidebar.querySelector('.nav-scroll');
  const search = document.getElementById('navSearch');
  const sb = sidebar.getBoundingClientRect();
  const visibleAndOnTop = el => {
    const r = el.getBoundingClientRect();
    if (r.height < 10 || r.top < sb.top - 1 || r.bottom > sb.bottom + 1) return false;
    const hit = document.elementFromPoint(r.left + Math.min(20, r.width / 2), r.top + r.height / 2);
    return !!hit && (hit === el || el.contains(hit));
  };
  return {
    sidebarScrolls: sidebar.scrollHeight > sidebar.clientHeight + 2,
    sidebarOverflowY: getComputedStyle(sidebar).overflowY,
    navOwnScroll: nav.scrollHeight - nav.clientHeight,
    navOverflowY: getComputedStyle(nav).overflowY,
    navHeight: nav.getBoundingClientRect().height,
    scrollTop: sidebar.scrollTop,
    maxScroll: sidebar.scrollHeight - sidebar.clientHeight,
    searchVisible: visibleAndOnTop(search),
    searchTop: search.getBoundingClientRect().top,
    sceneCount: document.querySelectorAll('#sceneNav .nav-item').length,
    characterCount: document.querySelectorAll('#characterNav .nav-item').length,
    lastSceneVisible: visibleAndOnTop([...document.querySelectorAll('#sceneNav .nav-item')].pop()),
    lastCharacterVisible: visibleAndOnTop([...document.querySelectorAll('#characterNav .nav-item')].pop()),
    footerVisible: visibleAndOnTop(sidebar.querySelector('.sidebar-footer')),
    pageOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
  };
}

function checkLayout(m, label) {
  assert.equal(m.sceneCount, SCENES, label + ': deben listarse todas las escenas ' + JSON.stringify(m));
  assert.equal(m.characterCount, CHARACTERS.length, label + ': deben listarse todos los personajes ' + JSON.stringify(m));
  assert.equal(m.navOverflowY, 'visible', label + ': la lista de escenas y personajes no debe tener su propia caja con barra ' + JSON.stringify(m));
  assert.ok(m.navOwnScroll <= 1, label + ': la lista no debe esconder filas dentro de su caja ' + JSON.stringify(m));
  assert.ok(m.navHeight > 300, label + ': la lista debe tener su alto completo, no unos pocos píxeles ' + JSON.stringify(m));
  assert.equal(m.sidebarOverflowY, 'auto', label + ': el panel entero debe poder bajar ' + JSON.stringify(m));
  assert.ok(m.sidebarScrolls, label + ': con 14 escenas el panel debe ser más alto que la pantalla y bajar ' + JSON.stringify(m));
  assert.ok(m.pageOverflowX <= 2, label + ': la página no debe desbordar a lo ancho ' + JSON.stringify(m));
}

async function runDesktop() {
  const label = 'Escritorio 1366x768';
  const browser = await chromium.launch({ headless:true });
  const page = await browser.newPage({ viewport:{ width:1366, height:768 } });
  try {
    const errors = await boot(page, label);
    let m = await page.evaluate(measure);
    checkLayout(m, label);
    assert.ok(m.searchVisible, label + ': la búsqueda debe verse arriba antes de bajar ' + JSON.stringify(m));

    // Bajar con la rueda del ratón sobre la parte de arriba del panel (como en el portátil de la foto).
    const box = await page.locator('#sidebar').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + 120);
    for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 200);
    await page.waitForFunction(() => { const s = document.getElementById('sidebar'); return s.scrollTop >= s.scrollHeight - s.clientHeight - 2; }, null, { timeout:5000 });
    m = await page.evaluate(measure);
    assert.ok(m.lastSceneVisible, label + ': la última escena debe verse completa después de bajar ' + JSON.stringify(m));
    assert.ok(m.lastCharacterVisible, label + ': el último personaje debe verse completo después de bajar ' + JSON.stringify(m));
    assert.ok(m.footerVisible, label + ': el pie del panel queda al final ' + JSON.stringify(m));

    // Hacer clic en la última escena lleva al guion.
    await page.locator('#sceneNav .nav-item').last().click();
    await page.waitForFunction(n => { const s = [...document.querySelectorAll('#script .script-line[data-type="SCENE"]')].pop(); const r = s.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, SCENES, { timeout:5000 });

    // La búsqueda sigue filtrando.
    await page.evaluate(() => { document.getElementById('sidebar').scrollTop = 0; });
    await page.locator('#navSearch').fill('pepe');
    await page.waitForFunction(() => document.querySelectorAll('#characterNav .nav-item').length === 1, null, { timeout:5000 });
    await page.locator('#navSearch').fill('');
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': el panel baja entero y se ven las 14 escenas y los 6 personajes');
  } finally { await browser.close(); }

  // Ventana más baja: las mismas comprobaciones.
  const browser2 = await chromium.launch({ headless:true });
  const page2 = await browser2.newPage({ viewport:{ width:1280, height:620 } });
  try {
    const errors = await boot(page2, 'Escritorio 1280x620');
    checkLayout(await page2.evaluate(measure), 'Escritorio 1280x620');
    await page2.evaluate(() => { const s = document.getElementById('sidebar'); s.scrollTop = s.scrollHeight; });
    const m = await page2.evaluate(measure);
    assert.ok(m.lastCharacterVisible, 'Escritorio 1280x620: el último personaje debe verse al bajar ' + JSON.stringify(m));
    assert.deepEqual(errors, [], 'Escritorio 1280x620: errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS Escritorio 1280x620: el panel baja entero');
  } finally { await browser2.close(); }
}

async function runPhone(browserType, device, label) {
  const browser = await browserType.launch({ headless:true });
  const context = await browser.newContext({ ...device });
  const page = await context.newPage();
  try {
    const errors = await boot(page, label);
    await page.waitForFunction(() => window.__guioneroMobileTouchDevice === true, null, { timeout:10000 });
    await page.locator('#mobileMenuBtn').tap();
    await page.waitForFunction(() => { const r = document.getElementById('sidebar').getBoundingClientRect(); return document.getElementById('sidebar').classList.contains('open') && r.left > -2; }, null, { timeout:5000 });
    await page.waitForTimeout(350);
    let m = await page.evaluate(measure);
    checkLayout(m, label);

    // Bajar todo el menú, como al arrastrar con el dedo.
    await page.evaluate(() => { const s = document.getElementById('sidebar'); s.scrollTop = s.scrollHeight; });
    await page.waitForTimeout(150);
    m = await page.evaluate(measure);
    assert.ok(m.scrollTop >= m.maxScroll - 2 && m.maxScroll > 0, label + ': el menú debe bajar hasta el final ' + JSON.stringify(m));
    assert.ok(m.lastSceneVisible || m.lastCharacterVisible, label + ': al final del menú se ven las listas ' + JSON.stringify(m));
    assert.ok(m.lastCharacterVisible, label + ': el último personaje debe verse completo ' + JSON.stringify(m));

    // Tocar el último personaje lleva a su línea y cierra el menú.
    await page.locator('#characterNav .nav-item').last().tap();
    await page.waitForFunction(() => !document.getElementById('sidebar').classList.contains('open'), null, { timeout:5000 });

    // Volver a abrir, subir y comprobar que la búsqueda sigue ahí.
    await page.locator('#mobileMenuBtn').tap();
    await page.waitForFunction(() => document.getElementById('sidebar').classList.contains('open'), null, { timeout:5000 });
    await page.waitForTimeout(350);
    await page.evaluate(() => { document.getElementById('sidebar').scrollTop = 0; document.getElementById('navSearch').scrollIntoView({ block:'center' }); });
    m = await page.evaluate(measure);
    assert.ok(m.searchVisible, label + ': la búsqueda debe seguir en el menú ' + JSON.stringify(m));
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': el menú baja entero y se ven escenas y personajes');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  let failed = false;
  const runs = [
    () => runDesktop(),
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
