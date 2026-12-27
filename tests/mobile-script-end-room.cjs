'use strict';
// Final del guion en teléfonos: se puede bajar hasta que la última línea queda arriba de la
// pantalla, sobre papel en blanco, pero no más (antes se veía fondo negro vacío porque el número
// de la última página estiraba la zona de desplazamiento). El teclado se simula con un
// visualViewport controlable, como en tests/mobile-writing-comfort.cjs.
// Ese papel en blanco nunca pasa del final de la hoja (2026-12-26): si la última línea está cerca
// del final, el guion se para donde termina la hoja y no asoma un trozo de otra que no existe.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});

function installFakeVisualViewport() {
  const target = new EventTarget();
  const state = { keyboard: 0 };
  const viewport = {
    get width() { return window.innerWidth; },
    get height() { return window.innerHeight - state.keyboard; },
    get offsetTop() { return 0; },
    get offsetLeft() { return 0; },
    get pageTop() { return window.scrollY; },
    get pageLeft() { return window.scrollX; },
    get scale() { return 1; },
    addEventListener: (...args) => target.addEventListener(...args),
    removeEventListener: (...args) => target.removeEventListener(...args),
    dispatchEvent: event => target.dispatchEvent(event)
  };
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => viewport });
  window.__guioneroTestKeyboard = px => { state.keyboard = px; target.dispatchEvent(new Event('resize')); };
}

// Baja hasta el final del guion y mide qué se ve.
function measureEnd() {
  const workspace = document.getElementById('workspace');
  workspace.style.scrollBehavior = 'auto';
  workspace.scrollTop = workspace.scrollHeight;
  const view = workspace.getBoundingClientRect();
  const paper = document.getElementById('paper').getBoundingClientRect();
  const lines = document.querySelectorAll('#script > .script-line');
  const last = lines[lines.length - 1].getBoundingClientRect();
  const numbers = [...document.querySelectorAll('#scriptPageNumbers .script-page-number')]
    .filter(el => getComputedStyle(el).display !== 'none')
    .map(el => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, text: el.textContent.replace('×', '').trim() }; });
  const vv = window.visualViewport;
  const paperEl = document.getElementById('paper'), paperStyle = getComputedStyle(paperEl);
  const H = parseFloat((paperStyle.backgroundSize.match(/[0-9.]+px/g) || ['0']).pop());
  const y0 = paper.top + paperEl.clientTop;
  const page = Math.floor((last.bottom - y0 - 1) / H);
  return {
    page, sheetEnd: y0 + (page + 1) * H - parseFloat(paperStyle.getPropertyValue('--guionero-page-gap')),
    paperEnd: y0 + paperEl.clientHeight,
    viewTop: view.top, viewBottom: view.bottom,
    lastTop: last.top - view.top, lastBottom: last.bottom,
    paperBottom: paper.bottom, emptyBelowPaper: view.bottom - paper.bottom,
    visibleBottom: vv ? vv.offsetTop + vv.height : window.innerHeight,
    numbers, lineCount: lines.length,
    keyboard: document.body.classList.contains('guionero-keyboard-open')
  };
}

function checkEnd(m, label) {
  const info = label + ': ' + JSON.stringify(m);
  assert.ok(m.paperEnd <= m.sheetEnd + 1, 'debajo de la última hoja no debe asomar un trozo de otra: ' + info);
  assert.equal(m.numbers.length, m.page + 1, 'solo se numeran las hojas que tienen texto: ' + info);
  const sheetFinished = Math.abs(m.paperEnd - m.sheetEnd) <= 2;
  assert.ok(m.lastTop >= 0 && (m.lastTop <= 40 || sheetFinished), 'la última línea debe quedar arriba al bajar del todo, o la hoja debe terminar: ' + info);
  assert.ok(m.emptyBelowPaper <= 70, 'al bajar del todo no debe verse fondo vacío debajo del papel: ' + info);
  for (const n of m.numbers) assert.ok(n.bottom <= m.paperBottom + 1, 'el número de página debe quedar dentro del papel: ' + info);
}

async function typeLines(page, count, start) {
  for (let i = 0; i < count; i++) {
    await page.keyboard.type('Línea ' + (start + i) + ' del guion de prueba.');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Escape').catch(() => {});
  }
}

// Guiones que acaban a distintas alturas de la hoja, como el de Enma: un diálogo al final.
async function sweep(page, label, check) {
  const seen = new Set();
  for (let count = 1; count <= 44; count++) {
    await page.evaluate(n => {
      const model = window.GuioneroStudio.exportState();
      const id = 'sheet-end', blocks = [];
      for (let i = 1; i < n; i++) blocks.push({ type: 'ACTION', text: 'Línea ' + i });
      blocks.push({ type: 'CHARACTER', text: 'ENMA' }, { type: 'DIALOGUE', text: 'Lo encuentras viejo.' });
      Object.assign(model, { pages: [{ id, created: 1, enabled: true, blocks }], pageIds: [id], images: [], utilityNodes: [], backgrounds: [], orphanConnections: [],
        connections: [{ id: 'sheet-end-viewer', type: 'write', fromNode: id, fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' }],
        positions: { [id]: { x: 80, y: 100 }, viewer: { x: 520, y: 100 } }, viewerManuallyDisconnected: false });
      window.GuioneroStudio.importState(model, { notifyCloud: false });
    }, count);
    await page.waitForFunction(n => document.querySelectorAll('#script > .script-line').length === n + 1, count, { timeout: 10000 });
    await page.waitForTimeout(160);
    const m = await page.evaluate(measureEnd);
    check(m, label + ' con ' + count + ' líneas');
    seen.add(Math.abs(m.paperEnd - m.sheetEnd) <= 2 ? 'fin de hoja' : 'última línea arriba');
  }
  return seen;
}

async function runPhone(browserType, device, label) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ ...device });
  await context.addInitScript(installFakeVisualViewport);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:4181/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__guioneroMobileTouchDevice === true && !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    await page.waitForSelector('#guioneroMobileScriptToolbar', { state: 'visible', timeout: 10000 });

    // Guion corto: antes el papel desaparecía arriba y debajo solo quedaba fondo negro.
    await page.locator('#script .script-line').first().tap();
    await page.keyboard.press('End');
    await typeLines(page, 3, 1);
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(400);
    const short = await page.evaluate(measureEnd);
    checkEnd(short, label + ' guion corto');
    assert.equal(short.numbers.length, 1, label + ': un guion corto tiene una sola página numerada: ' + JSON.stringify(short));

    // Tocar el papel en blanco del final pone el cursor al final de la última línea.
    const blank = await page.evaluate(() => {
      const paper = document.getElementById('paper').getBoundingClientRect();
      const script = document.getElementById('script').getBoundingClientRect();
      return { x: paper.left + paper.width / 3, y: Math.min(paper.bottom - 50, script.bottom + 60) };
    });
    await page.touchscreen.tap(blank.x, blank.y);
    await page.waitForTimeout(250);
    const caret = await page.evaluate(() => {
      const sel = getSelection();
      const lines = document.querySelectorAll('#script > .script-line');
      const node = sel.anchorNode?.nodeType === Node.TEXT_NODE ? sel.anchorNode.parentElement : sel.anchorNode;
      return { focused: document.activeElement?.id, inLast: !!node && lines[lines.length - 1].contains(node) };
    });
    assert.equal(caret.focused, 'script', label + ': tocar el papel en blanco debe abrir la escritura');
    assert.ok(caret.inLast, label + ': el cursor debe ir al final de la última línea');

    // Guion largo (más de una página).
    await page.keyboard.press('End');
    await typeLines(page, 40, 4);
    await page.evaluate(() => document.activeElement?.blur());
    await page.waitForTimeout(400);
    const long = await page.evaluate(measureEnd);
    checkEnd(long, label + ' guion largo');
    assert.ok(long.numbers.length >= 2, label + ': el guion largo debe numerar sus páginas: ' + JSON.stringify(long));

    // Escribiendo con el teclado abierto: el cursor no queda tapado y el final sigue igual.
    await page.locator('#script > .script-line').last().tap();
    await page.keyboard.press('End');
    await page.evaluate(px => window.__guioneroTestKeyboard(px), Math.round(device.viewport.height * 0.42));
    await page.waitForTimeout(300);
    await page.keyboard.type('Texto escrito con el teclado abierto');
    await page.waitForTimeout(300);
    const typing = await page.evaluate(() => {
      const range = getSelection().getRangeAt(0).cloneRange(); range.collapse(false);
      const box = range.getClientRects()[0] || range.getBoundingClientRect();
      return { caretBottom: box.bottom, visibleBottom: visualViewport.offsetTop + visualViewport.height, keyboard: document.body.classList.contains('guionero-keyboard-open') };
    });
    assert.ok(typing.keyboard, label + ': debe detectarse el teclado');
    assert.ok(typing.caretBottom <= typing.visibleBottom - 8, label + ': el teclado tapaba lo que se escribe: ' + JSON.stringify(typing));
    const keyboardEnd = await page.evaluate(measureEnd);
    checkEnd(keyboardEnd, label + ' con teclado');
    assert.ok(keyboardEnd.viewBottom <= keyboardEnd.visibleBottom + 1, label + ': el editor debe terminar encima del teclado: ' + JSON.stringify(keyboardEnd));

    // Al cerrar el teclado el final se ajusta otra vez a la pantalla completa.
    await page.evaluate(() => { window.__guioneroTestKeyboard(0); document.activeElement?.blur(); });
    await page.waitForTimeout(450);
    checkEnd(await page.evaluate(measureEnd), label + ' teclado cerrado');

    const seen = await sweep(page, label, checkEnd);
    assert.equal(seen.size, 2, label + ': la prueba debe pasar por los dos finales: ' + [...seen]);

    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label);
  } finally {
    await browser.close();
  }
}

async function runDesktop() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:4181/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    const desktop = await page.evaluate(() => ({
      mobile: document.body.classList.contains('guionero-mobile-device'),
      room: document.documentElement.style.getPropertyValue('--guionero-script-end-room'),
      after: getComputedStyle(document.getElementById('paper'), '::after').height
    }));
    assert.equal(desktop.mobile, false, 'Escritorio no usa el modo teléfono');
    assert.equal(desktop.room, '', 'Escritorio no añade papel al final');
    assert.ok(desktop.after === 'auto' || desktop.after === '0px', 'Escritorio no cambia el papel: ' + JSON.stringify(desktop));
    await sweep(page, 'Escritorio', (m, info) => {
      // Una sola hoja mide siempre la hoja entera; de ahí en adelante, el papel no pasa de la última.
      if (m.page) assert.ok(m.paperEnd <= m.sheetEnd + 1, 'debajo de la última hoja no debe asomar otra: ' + info + ' ' + JSON.stringify(m));
      assert.equal(m.numbers.length, m.page + 1, 'solo se numeran las hojas que tienen texto: ' + info + ' ' + JSON.stringify(m));
    });
    assert.deepEqual(errors, [], 'Escritorio: errores de JavaScript');
    console.log('PASS Escritorio sin cambios');
  } finally {
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4181, '127.0.0.1', resolve));
  try {
    await runDesktop();
    await runPhone(chromium, devices['Pixel 7'], 'Android Pixel 7');
    await runPhone(chromium, { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }, 'Android 360 px');
    await runPhone(webkit, devices['iPhone 13'], 'iPhone 13');
    await runPhone(webkit, devices['iPhone SE'], 'iPhone SE');
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
