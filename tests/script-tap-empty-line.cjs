'use strict';

/* Tocar una línea vacía (borrada) del guion no debe mandar al final de la página (2026-12-26).
 *
 * Enma, en iPhone: en la hoja 1 había una línea que borró, arriba del título. Al tocar ese
 * espacio, la pantalla saltaba al final del guion (hoja 8), con el teclado abierto y la última
 * línea marcada. Lo esperado: el cursor y la pantalla se quedan en la línea tocada.
 *
 * La prueba arma un guion largo con una línea vacía al principio y otra en medio de la hoja 1,
 * escribe primero en la última línea (como quien venía escribiendo al final), sube hasta arriba
 * y toca la línea vacía. Comprueba que la pantalla no salta y que el cursor y la línea marcada
 * son la línea tocada. El WebKit de las pruebas pone el cursor dentro de la línea vacía, pero
 * Safari en el iPhone no: lo deja entre líneas o en otra línea. La prueba imita también eso.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const PORT = 4191;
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

function scriptBlocks() {
  const blocks = [
    { type:'ACTION', text:'' },                       // la línea borrada, arriba del título
    { type:'INTRO', text:'BUSCAR TRABAJO: LA EXPERIENCIA' },
    { type:'INTRO', text:'INTRO' },
    { type:'ACTION', text:'' },                       // otra línea borrada, en medio de la hoja 1
    { type:'SCENE', text:'INT.' }
  ];
  for (let i = 1; i <= 34; i++) {
    blocks.push({ type:'CHARACTER', text:'ENMA' });
    blocks.push({ type:'DIALOGUE', text:'Parte ' + i + ' del monólogo: lo encuentras viejo, lo intentas actualizar y lo vas adornando.' });
  }
  return blocks;
}

async function boot(page, label) {
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!document.getElementById('script') && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'tap-empty-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  model.pages = [{ id, created:Date.now(), enabled:true, blocks:scriptBlocks() }];
  model.pageIds = [id];
  model.connections = [{ id:'tap-empty-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = [];
  model.utilityNodes = [];
  model.backgrounds = [];
  model.orphanConnections = [];
  model.positions = { [id]:{ x:80, y:100 }, viewer:{ x:520, y:100 } };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(() => {
    const script = document.getElementById('script');
    return script && script.querySelectorAll(':scope > .script-line').length > 60 && script.isContentEditable &&
      document.getElementById('paneScript')?.classList.contains('active');
  }, null, { timeout:10000 });
  await page.waitForTimeout(600);
}

// Dónde está el cursor y qué línea está marcada, contando la posición «entre líneas» que deja
// Safari (el cursor en #script mismo, no dentro de una línea).
function caretState() {
  const script = document.getElementById('script');
  const workspace = document.getElementById('workspace');
  const lines = [...script.children].filter(el => el.classList.contains('script-line'));
  const sel = getSelection();
  let anchor = sel?.rangeCount ? sel.anchorNode : null;
  const anchorName = anchor ? (anchor.nodeType === 1 ? (anchor.id || anchor.tagName) : '#text') : null;
  const anchorOffset = sel?.rangeCount ? sel.anchorOffset : null;
  if (anchor === script) anchor = script.childNodes[sel.anchorOffset] || script.childNodes[sel.anchorOffset - 1] || null;
  let block = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
  while (block && block !== script && block.parentElement !== script) block = block.parentElement;
  return {
    scrollTop: Math.round(workspace.scrollTop),
    focused: document.activeElement?.id || document.activeElement?.tagName || '',
    caretLine: block && block.parentElement === script ? lines.indexOf(block) : -1,
    activeLines: lines.map((el, i) => el.dataset.active === 'true' ? i : -1).filter(i => i >= 0),
    anchorName, anchorOffset,
    lineCount: lines.length
  };
}

async function lineBox(page, index) {
  return page.evaluate(i => {
    const line = [...document.getElementById('script').children].filter(el => el.classList.contains('script-line'))[i];
    const r = line.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + Math.max(4, r.height / 2), height: r.height, top: r.top };
  }, index);
}

async function scrollToTop(page) {
  await page.evaluate(() => {
    document.activeElement?.blur();
    getSelection().removeAllRanges();
    const workspace = document.getElementById('workspace');
    workspace.style.scrollBehavior = 'auto';
    workspace.scrollTop = 0;
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(350);
}

async function tapAt(page, point, touch) {
  if (touch) await page.touchscreen.tap(point.x, point.y);
  else await page.mouse.click(point.x, point.y);
  await page.waitForTimeout(700);
}

async function run(browserType, device, label, touch) {
  const browser = await browserType.launch({ headless:true });
  const context = await browser.newContext(device ? { ...device } : { viewport:{ width:1366, height:860 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await boot(page, label);

    const lastIndex = (await page.evaluate(caretState)).lineCount - 1;
    // Se escribe al final, como quien venía trabajando en la última línea.
    const workAtEnd = async () => {
      await page.evaluate(() => {
        const workspace = document.getElementById('workspace');
        workspace.style.scrollBehavior = 'auto';
        workspace.scrollTop = workspace.scrollHeight;
      });
      await page.waitForTimeout(300);
      await tapAt(page, await lineBox(page, lastIndex), touch);
      await page.keyboard.press('End');
      await page.waitForTimeout(200);
      const atEnd = await page.evaluate(caretState);
      assert.equal(atEnd.caretLine, lastIndex, label + ': el cursor debe estar en la última línea al empezar: ' + JSON.stringify(atEnd));
    };
    await workAtEnd();
    await page.keyboard.type(' Fin');

    // Cómo deja Safari el cursor en el iPhone al tocar una línea vacía. El WebKit de las pruebas
    // lo pone dentro de la línea, así que se imita lo que hace Safari:
    //   native: lo que haga el navegador de la prueba.
    //   between: el cursor queda en #script, entre líneas (no dentro de ninguna).
    //   last: el cursor queda al final de la última línea y la hoja baja hasta allí.
    const modes = ['native', 'between', 'last'];
    for (const [index, name] of [[0, 'línea borrada arriba del título'], [3, 'línea borrada en medio de la hoja 1']]) {
      for (const mode of modes) {
        await workAtEnd();
        await scrollToTop(page);
        const before = await page.evaluate(caretState);
        const box = await lineBox(page, index);
        assert.ok(box.height >= 10, label + ': la ' + name + ' debe ocupar espacio en la hoja: ' + JSON.stringify(box));
        await page.evaluate(({ mode, index }) => {
          if (mode === 'native') return;
          const script = document.getElementById('script');
          const lines = [...script.children].filter(el => el.classList.contains('script-line'));
          const put = () => {
            const sel = getSelection(), range = document.createRange();
            if (mode === 'between') { range.setStart(script, [...script.childNodes].indexOf(lines[index])); range.collapse(true); }
            else { range.selectNodeContents(lines[lines.length - 1]); range.collapse(false); }
            sel.removeAllRanges(); sel.addRange(range);
          };
          const onFocus = event => {
            if (event.target !== script) return;
            put();
            if (mode === 'last') { const ws = document.getElementById('workspace'); ws.scrollTop = ws.scrollHeight; }
          };
          const onClick = () => { put(); setTimeout(() => { document.removeEventListener('focusin', onFocus, true); window.removeEventListener('click', onClick, true); }, 0); };
          document.addEventListener('focusin', onFocus, true);
          window.addEventListener('click', onClick, true);
        }, { mode, index });
        await tapAt(page, box, touch);
        const after = await page.evaluate(caretState);
        const info = label + ' (' + name + ', ' + mode + '): ' + JSON.stringify({ before, after, box });
        console.log('INFO ' + info);
        assert.ok(Math.abs(after.scrollTop - before.scrollTop) < 120, 'tocar la ' + name + ' no debe mover la pantalla al final: ' + info);
        assert.equal(after.caretLine, index, 'el cursor debe quedar en la ' + name + ': ' + info);
        assert.deepEqual(after.activeLines, [index], 'la línea marcada debe ser la ' + name + ': ' + info);

        // Lo que se escribe va a esa línea, no al final.
        await page.keyboard.type('Nueva');
        await page.waitForTimeout(350);
        const typed = await page.evaluate(i => {
          const lines = [...document.getElementById('script').children].filter(el => el.classList.contains('script-line'));
          return { text: lines[i].textContent, last: lines[lines.length - 1].textContent, scrollTop: Math.round(document.getElementById('workspace').scrollTop) };
        }, index);
        assert.equal(typed.text, 'Nueva', info + ' · lo escrito debe ir a la ' + name + ': ' + JSON.stringify(typed));
        assert.ok(!typed.last.includes('Nueva'), info + ' · lo escrito no debe ir a la última línea: ' + JSON.stringify(typed));
        assert.ok(Math.abs(typed.scrollTop - before.scrollTop) < 160, info + ' · al escribir la pantalla no debe saltar: ' + JSON.stringify(typed));
        // Se borra otra vez para dejarla vacía, como estaba.
        for (let k = 0; k < 5; k++) await page.keyboard.press('Backspace');
        await page.waitForTimeout(200);
      }
    }

    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label);
  } finally {
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  let failed = false;
  const cases = [
    [webkit, devices['iPhone 13'], 'iPhone 13', true],
    [webkit, devices['iPhone SE'], 'iPhone SE', true],
    [chromium, devices['Pixel 7'], 'Android Pixel 7', true],
    [chromium, null, 'Desktop Chromium', false],
    [webkit, null, 'Desktop WebKit', false]
  ];
  for (const [type, device, label, touch] of cases) {
    try { await run(type, device, label, touch); }
    catch (error) { failed = true; console.error('FAIL ' + label + '\n' + (error?.stack || error)); }
  }
  server.close();
  if (failed) process.exit(1);
})();
