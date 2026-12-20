'use strict';
// Escritura en teléfonos: teclado en pantalla, menús del editor, cabecera y campos de texto.
// El teclado se simula con un visualViewport controlable, porque Chrome para Android y Safari
// en iPhone reducen solo el área visible (innerHeight no cambia) cuando aparece el teclado.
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

async function run(browserType, device, label) {
  const browser = await browserType.launch({ headless: true });
  const context = await browser.newContext({ ...device });
  await context.addInitScript(installFakeVisualViewport);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:4177/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__guioneroMobileTouchDevice === true && !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    await page.waitForSelector('#guioneroMobileScriptToolbar', { state: 'visible', timeout: 10000 });

    // Cabecera y campos.
    const shell = await page.evaluate(() => {
      const menu = document.getElementById('mobileMenuBtn').getBoundingClientRect();
      const fonts = ['#mainTitle', '#navSearch', '#sidebarTitle'].map(sel => {
        const el = document.querySelector(sel);
        return el ? [sel, parseFloat(getComputedStyle(el).fontSize)] : [sel, 16];
      });
      const actions = document.getElementById('guioneroMobileScriptActions');
      return {
        menuWidth: menu.width, menuHeight: menu.height, fonts,
        actionsHasBoth: !!actions?.querySelector('#androidScriptFormatDetails') && !!actions?.querySelector('#androidScriptFocusButton'),
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
      };
    });
    assert.ok(shell.menuWidth >= 42 && shell.menuHeight >= 42, label + ': el botón ☰ debe medir al menos 42 px: ' + JSON.stringify(shell));
    for (const [sel, size] of shell.fonts) assert.ok(size >= 16, label + ': ' + sel + ' necesita 16 px para que iPhone no amplíe la página (' + size + ')');
    assert.ok(shell.actionsHasBoth, label + ': Formato y Enfocar deben compartir fila');
    assert.ok(shell.overflowX <= 2, label + ': la página no debe desbordar a lo ancho');

    // Escribir un documento largo y abrir el teclado.
    await page.locator('#script .script-line').first().tap();
    await page.keyboard.press('End');
    await page.keyboard.type('INT. CASA - NOCHE');
    await page.keyboard.press('Enter');
    for (let i = 0; i < 25; i++) {
      await page.keyboard.type('Acción ' + i + ' con suficiente texto para ocupar más de una línea en el teléfono.');
      await page.keyboard.press('Enter');
      await page.keyboard.press('Escape').catch(() => {});
    }
    const keyboardHeight = Math.round(device.viewport.height * 0.42);
    await page.evaluate(px => window.__guioneroTestKeyboard(px), keyboardHeight);
    await page.waitForTimeout(250);
    await page.keyboard.type('Texto escrito con el teclado abierto');
    await page.waitForTimeout(250);
    // El área del guion baja con desplazamiento suave (scroll-behavior:smooth); en una máquina lenta la
    // animación puede durar más de 250 ms. Esperar a que termine (hasta 3 s) antes de medir el cursor.
    await page.waitForFunction(() => {
      const sel = getSelection();
      if (!sel.rangeCount) return false;
      const range = sel.getRangeAt(0).cloneRange(); range.collapse(false);
      const caret = range.getClientRects()[0] || range.getBoundingClientRect();
      return caret.bottom <= visualViewport.offsetTop + visualViewport.height - 8;
    }, null, { timeout:3000, polling:100 }).catch(() => {});
    const typing = await page.evaluate(() => {
      const sel = getSelection();
      const range = sel.getRangeAt(0).cloneRange(); range.collapse(false);
      const caret = range.getClientRects()[0] || range.getBoundingClientRect();
      const app = document.querySelector('.app').getBoundingClientRect();
      const topbar = document.querySelector('.topbar');
      const bar = document.getElementById('guioneroMobileScriptToolbar').getBoundingClientRect();
      return {
        visibleBottom: visualViewport.offsetTop + visualViewport.height,
        caretBottom: caret.bottom, appBottom: app.bottom,
        topbarHidden: getComputedStyle(topbar).display === 'none',
        barTop: bar.top, barHeight: bar.height,
        classes: document.body.className
      };
    });
    assert.match(typing.classes, /guionero-keyboard-open/, label + ': debe detectarse el teclado');
    assert.ok(typing.appBottom <= typing.visibleBottom + 1, label + ': la app debe terminar encima del teclado: ' + JSON.stringify(typing));
    assert.ok(typing.caretBottom <= typing.visibleBottom - 8, label + ': el cursor no debe quedar debajo del teclado: ' + JSON.stringify(typing));
    assert.ok(typing.topbarHidden, label + ': la cabecera se oculta mientras se escribe con el teclado abierto');
    assert.ok(typing.barTop >= 0 && typing.barHeight >= 44, label + ': la barra de tipos de línea sigue visible y tocable');

    // Intro en una línea vacía abre el menú de tipos: debe verse por encima del teclado.
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape').catch(() => {});
    await page.keyboard.press('Enter');
    await page.waitForSelector('#picker.visible', { timeout: 5000 });
    const picker = await page.evaluate(() => {
      const r = document.getElementById('picker').getBoundingClientRect();
      const bar = document.getElementById('guioneroMobileScriptToolbar').getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + 30);
      return { top: r.top, bottom: r.bottom, visibleBottom: visualViewport.offsetTop + visualViewport.height, barBottom: bar.bottom, onTop: !!hit?.closest?.('#picker') };
    });
    assert.ok(picker.bottom <= picker.visibleBottom + 1, label + ': el menú «¿Qué vas a escribir?» quedaba tapado por el teclado: ' + JSON.stringify(picker));
    assert.ok(picker.top >= 0 && picker.onTop, label + ': el menú debe verse completo y por encima de la barra: ' + JSON.stringify(picker));
    await page.locator('#picker [data-pick="ACTION"]').tap();

    // Al cerrar el teclado todo vuelve a su sitio.
    await page.evaluate(() => { window.__guioneroTestKeyboard(0); document.activeElement?.blur(); });
    await page.waitForTimeout(350);
    const closed = await page.evaluate(() => ({
      classes: document.body.className,
      topbar: getComputedStyle(document.querySelector('.topbar')).display,
      tabs: getComputedStyle(document.querySelector('.studio-tabs')).display,
      appHeight: document.querySelector('.app').getBoundingClientRect().height,
      innerHeight
    }));
    assert.doesNotMatch(closed.classes, /guionero-keyboard-open/, label + ': el modo teclado debe terminar');
    assert.notEqual(closed.topbar, 'none');
    assert.notEqual(closed.tabs, 'none');
    assert.ok(Math.abs(closed.appHeight - closed.innerHeight) <= 2, label + ': la app recupera el alto completo');

    // El menú lateral queda por encima de la barra de formato.
    await page.locator('#mobileMenuBtn').tap();
    await page.waitForTimeout(300);
    const drawer = await page.evaluate(() => {
      const bar = document.getElementById('guioneroMobileScriptToolbar').getBoundingClientRect();
      const hit = document.elementFromPoint(Math.min(bar.left + 60, 200), bar.top + bar.height / 2);
      return { inDrawer: !!hit?.closest?.('#sidebar') };
    });
    assert.ok(drawer.inDrawer, label + ': la barra de formato aparecía por encima del menú lateral');
    // El botón ☰ sigue encima del menú abierto y lo cierra.
    await page.locator('#mobileMenuBtn').tap({ timeout: 5000 });
    await page.waitForTimeout(300);
    assert.equal(await page.locator('#sidebar').evaluate(el => el.classList.contains('open')), false, label + ': el botón ☰ no cerraba el menú lateral');

    // Paint: la galería abre el lienzo y los botones flotantes caben en la pantalla y se pueden tocar.
    await page.locator('#tabPaint').tap();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await page.locator('#pfBoardList .pf-board-open').first().tap();
    await page.locator('#pfDraw').waitFor({ state: 'visible' });
    const floating = await page.evaluate(() => ['pfBack', 'pfUndo', 'pfShare', 'pfMore', 'pfLibrary', 'pfDraw', 'pfText', 'pfAttach', 'pfNewBoard'].map(id => {
      const r = document.getElementById(id).getBoundingClientRect();
      return { id, left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height, vw: window.innerWidth, vh: window.innerHeight };
    }));
    for (const item of floating) {
      assert.ok(item.left >= 0 && item.right <= item.vw + 1 && item.top >= 0 && item.bottom <= item.vh + 1, label + ': botón de Paint fuera de la pantalla: ' + JSON.stringify(item));
      assert.ok(item.w >= 40 && item.h >= 40, label + ': botón de Paint demasiado pequeño: ' + JSON.stringify(item));
    }
    await page.locator('#pfBack').tap();
    await page.locator('#pfGallery').waitFor({ state: 'visible' });
    await page.locator('#tabScript').tap();

    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label);
  } finally {
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(4177, '127.0.0.1', resolve));
  try {
    await run(chromium, devices['Pixel 7'], 'Android Pixel 7');
    await run(chromium, { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }, 'Android 360 px');
    await run(webkit, devices['iPhone 13'], 'iPhone 13');
    await run(webkit, devices['iPhone SE'], 'iPhone SE');
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
