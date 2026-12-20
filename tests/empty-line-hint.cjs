'use strict';

// Las líneas vacías dentro de un guion se ven en blanco. La ayuda gris
// («Describe lo que vemos y escuchamos…») solo aparece cuando el guion tiene una única línea vacía.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4183;
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  });
});

async function loadScript(page, label, blocks) {
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'empty-hint-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + blocks.length;
  model.pages = [{ id, created:Date.now(), enabled:true, blocks }];
  model.pageIds = [id];
  model.connections = [{ id:'empty-hint-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => {
    const script = document.getElementById('script');
    return script && script.querySelectorAll('.script-line').length >= n && document.getElementById('paneScript')?.classList.contains('active');
  }, blocks.length, { timeout:10000 });
}

// Lee el texto que pinta ::before en cada línea vacía del editor indicado.
function hints(page, selector) {
  return page.evaluate(sel => [...document.querySelectorAll(sel + ' > .script-line')]
    .filter(el => !el.textContent.trim())
    .map(el => getComputedStyle(el, '::before').content || ''), selector);
}
// Cualquier texto pintado cuenta como ayuda visible (el texto cambia según el tipo de línea).
const shows = content => !!content && !['none', 'normal', '""', "''"].includes(content);

async function run(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!document.getElementById('script') && window.GuioneroStudioBooting !== true, null, { timeout:20000 });

    // 1) Guion nuevo y vacío: una sola línea, con la ayuda.
    await loadScript(page, label, [{ type:'ACTION', text:'' }]);
    let list = await hints(page, '#script');
    assert.equal(list.length, 1, label + ': el guion nuevo tiene una línea vacía');
    assert.ok(shows(list[0]), label + ': el guion nuevo muestra la ayuda (' + list[0] + ')');

    // 2) Guion con texto y varias líneas vacías seguidas: todas en blanco.
    await loadScript(page, label, [
      { type:'ACTION', text:'r.' }, { type:'ACTION', text:'' }, { type:'ACTION', text:'' }, { type:'ACTION', text:'' },
      { type:'ACTION', text:'rirkke.' }, { type:'DIALOGUE', text:'' }, { type:'CHARACTER', text:'' }
    ]);
    await page.evaluate(() => { // una línea vacía que el teclado dejó con <br>
      const line = document.createElement('p'); line.className = 'script-line'; line.dataset.type = 'ACTION';
      line.dataset.placeholder = 'Describe lo que vemos y escuchamos…'; line.appendChild(document.createElement('br'));
      document.getElementById('script').appendChild(line);
    });
    list = await hints(page, '#script');
    assert.ok(list.length >= 6, label + ': hay líneas vacías para revisar (' + list.length + ')');
    list.forEach((content, i) => assert.ok(!shows(content), label + ': la línea vacía ' + (i + 1) + ' se ve en blanco (' + content + ')'));

    // 3) El editor de página de Node sigue la misma regla.
    const node = await page.evaluate(() => {
      const box = document.createElement('div'); box.className = 'node-page-editor';
      const make = text => { const p = document.createElement('p'); p.className = 'script-line'; p.dataset.placeholder = 'Describe lo que vemos y escuchamos…'; p.textContent = text; return p; };
      box.append(make('Hola'), make(''), make(''));
      const solo = document.createElement('div'); solo.className = 'node-page-editor'; solo.append(make(''));
      document.body.append(box, solo);
      const out = { many:[...box.children].slice(1).map(el => getComputedStyle(el, '::before').content), solo:getComputedStyle(solo.firstChild, '::before').content };
      box.remove(); solo.remove();
      return out;
    });
    node.many.forEach(content => assert.ok(!shows(content), label + ': línea vacía de Node en blanco (' + content + ')'));
    assert.ok(shows(node.solo), label + ': la página de Node vacía muestra la ayuda (' + node.solo + ')');

    assert.deepEqual(errors, [], label + ': sin errores de página');
    console.log('OK ' + label + ': líneas vacías en blanco; ayuda solo en el guion vacío');
  } finally {
    await context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  let safari = null;
  try {
    await run(chrome, { viewport:{width:1440,height:1000}, deviceScaleFactor:1 }, 'Computadora Chromium');
    await run(chrome, devices['Pixel 7'], 'Android Pixel 7');
    safari = await webkit.launch({ headless:true });
    await run(safari, devices['iPhone 13'], 'iPhone 13 WebKit');
  } finally {
    if (safari) await safari.close();
    await chrome.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
