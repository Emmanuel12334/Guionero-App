'use strict';

// Pegar texto en una línea con formato (negrita, sombreado) debe conservar ese formato.
// Cubre el editor Script principal y el editor de página del inspector de Node.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, devices } = require('playwright');

const PORT = 4178;
const root = path.resolve(__dirname, '..');
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const relative = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (!file.startsWith(root + path.sep) && file !== path.join(root, 'index.html')) {
    res.writeHead(403).end('Forbidden');
    return;
  }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  });
});

const SHADE = '<span class="script-shade" data-script-shade="#ffe58a" data-export="false">sombra</span>';
const sampleBlocks = [
  { type:'SCENE', text:'INT. CASA - NOCHE', html:'INT. CASA - NOCHE' },
  { type:'ACTION', text:'Ella abre la puerta', html:'Ella abre la <strong>puerta</strong>' },
  { type:'ACTION', text:'Ella abre la puerta', html:'Ella abre la <strong>puerta</strong>' },
  { type:'ACTION', text:'sombra final', html:SHADE + ' final' },
  { type:'ACTION', text:'Ella abre la puerta roja', html:'Ella abre la <strong>puerta</strong> roja' },
  { type:'ACTION', text:'Ella abre la puerta', html:'Ella abre la <strong>puerta</strong>' },
  { type:'ACTION', text:'', html:'' }
];

async function boot(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!document.getElementById('script') &&
    window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'paste-format-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  model.pages = [{ id, created:Date.now(), enabled:true, blocks:sampleBlocks.map(block => ({ ...block })) }];
  model.pageIds = [id];
  model.connections = [{ id:'paste-format-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = [];
  model.utilityNodes = [];
  model.backgrounds = [];
  model.orphanConnections = [];
  model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(count => document.querySelectorAll('#script .script-line').length === count &&
    document.getElementById('paneScript')?.classList.contains('active'), sampleBlocks.length);
  return { context, page, errors, label, id };
}

// Coloca el cursor (o una selección) por desplazamiento de texto dentro de una línea y
// lanza un evento de pegado con texto plano, como hace el navegador con Ctrl+V.
async function pasteAt(page, rootSelector, lineIndex, start, end, text) {
  await page.evaluate(({ rootSelector, lineIndex, start, end, text }) => {
    const root = document.querySelector(rootSelector);
    const line = root.querySelectorAll(':scope > .script-line')[lineIndex];
    const locate = offset => {
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let node, remaining = offset, last = null;
      while ((node = walker.nextNode())) {
        last = node;
        if (remaining <= node.nodeValue.length) return [node, remaining];
        remaining -= node.nodeValue.length;
      }
      return last ? [last, last.nodeValue.length] : [line, 0];
    };
    root.focus();
    const range = document.createRange();
    range.setStart(...locate(start));
    range.setEnd(...locate(end));
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    const data = new DataTransfer();
    data.setData('text/plain', text);
    root.dispatchEvent(new ClipboardEvent('paste', { clipboardData:data, bubbles:true, cancelable:true }));
  }, { rootSelector, lineIndex, start, end, text });
}

async function lineState(page, rootSelector, lineIndex) {
  return page.evaluate(({ rootSelector, lineIndex }) => {
    const line = document.querySelectorAll(rootSelector + ' > .script-line')[lineIndex];
    const boldText = [...line.querySelectorAll('strong,b')].map(el => el.textContent).join('|');
    const shadeText = [...line.querySelectorAll('.script-shade')].map(el => el.textContent).join('|');
    return { text:line.textContent, boldText, shadeText, type:line.dataset.type };
  }, { rootSelector, lineIndex });
}

async function mainScript(browser, options, label) {
  const session = await boot(browser, options, label);
  const { page } = session;
  try {
    // 1. Pegar al principio de una línea con una palabra en negrita.
    await pasteAt(page, '#script', 1, 0, 0, 'Luego ');
    let state = await lineState(page, '#script', 1);
    assert.equal(state.text, 'Luego Ella abre la puerta', label + ': el texto pegado debe insertarse al principio');
    assert.equal(state.boldText, 'puerta', label + ': la negrita de la línea debe conservarse al pegar');

    // 2. Pegar dentro de la palabra en negrita: el texto pegado toma su formato.
    await pasteAt(page, '#script', 2, 16, 16, 'XX');
    state = await lineState(page, '#script', 2);
    assert.equal(state.text, 'Ella abre la pueXXrta', label + ': el texto pegado debe ir en la posición del cursor');
    assert.equal(state.boldText.replace(/\|/g, ''), 'pueXXrta', label + ': lo pegado dentro de una negrita queda en negrita');

    // 3. Pegar al final de una línea con sombreado.
    await pasteAt(page, '#script', 3, 12, 12, ' y más');
    state = await lineState(page, '#script', 3);
    assert.equal(state.text, 'sombra final y más', label + ': el texto pegado debe ir al final');
    assert.equal(state.shadeText, 'sombra', label + ': el sombreado de la línea debe conservarse al pegar');

    // 4. Pegar varias líneas en medio de una línea con negrita.
    await pasteAt(page, '#script', 4, 5, 5, 'uno\ndos ');
    const first = await lineState(page, '#script', 4);
    const second = await lineState(page, '#script', 5);
    assert.equal(first.text, 'Ella uno', label + ': la primera parte queda en la línea original');
    assert.equal(second.text, 'dos abre la puerta roja', label + ': el resto de la línea pasa a la nueva línea');
    assert.equal(second.boldText, 'puerta', label + ': la negrita del resto de la línea se conserva');
    assert.equal(await page.locator('#script .script-line').count(), sampleBlocks.length + 1,
      label + ': pegar dos líneas añade exactamente una línea');

    // 5. Reemplazar una selección: el resto de la línea conserva la negrita.
    await pasteAt(page, '#script', 6, 5, 9, 'cierra');
    state = await lineState(page, '#script', 6);
    assert.equal(state.text, 'Ella cierra la puerta', label + ': la selección se reemplaza por el texto pegado');
    assert.equal(state.boldText, 'puerta', label + ': reemplazar una selección no debe borrar la negrita');

    // 6. El formato también se guarda en el proyecto.
    const saved = await page.evaluate(() => window.GuioneroStudio.exportState());
    const blocks = saved.pages?.[0]?.blocks || [];
    assert.match(blocks[1]?.html || '', /<(strong|b)>puerta<\/(strong|b)>/, label + ': la negrita debe guardarse en el proyecto');
    assert.match(blocks[3]?.html || '', /script-shade/, label + ': el sombreado debe guardarse en el proyecto');
    assert.equal(blocks[1]?.text, 'Luego Ella abre la puerta', label + ': el texto guardado debe incluir lo pegado');
    assert.deepEqual(session.errors, [], label + ': no debe haber errores JavaScript');
    console.log('PASS Script paste keeps formatting ' + label);
  } finally {
    await session.context.close();
  }
}

async function nodePageEditor(browser) {
  const label = 'Node page editor';
  const session = await boot(browser, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, label);
  const { page, id } = session;
  try {
    await page.locator('#tabNote').click();
    const node = page.locator(`[data-node-id="${id}"]`).first();
    await node.waitFor({ state:'visible', timeout:10000 });
    await node.dispatchEvent('dblclick');
    const editor = page.locator('.node-page-editor');
    await editor.waitFor({ state:'visible', timeout:10000 });

    await pasteAt(page, '.node-page-editor', 4, 5, 5, 'uno\ndos ');
    const first = await lineState(page, '.node-page-editor', 4);
    const second = await lineState(page, '.node-page-editor', 5);
    assert.equal(first.text, 'Ella uno', label + ': la primera parte queda en la línea original');
    assert.equal(second.text, 'dos abre la puerta roja', label + ': el resto de la línea pasa a la nueva línea');
    assert.equal(second.boldText, 'puerta', label + ': la negrita del resto de la línea se conserva');

    await pasteAt(page, '.node-page-editor', 1, 0, 0, 'Antes\n');
    const top = await lineState(page, '.node-page-editor', 1);
    const moved = await lineState(page, '.node-page-editor', 2);
    assert.equal(top.text, 'Antes', label + ': la primera línea pegada');
    assert.equal(moved.text, 'Ella abre la puerta', label + ': la línea original baja completa');
    assert.equal(moved.boldText, 'puerta', label + ': la línea que baja conserva su negrita');

    const saved = await page.evaluate(() => window.GuioneroStudio.exportState());
    const blocks = saved.pages?.[0]?.blocks || [];
    assert.equal(blocks[2]?.text, 'Ella abre la puerta', label + ': el texto se guarda en la página');
    assert.match(blocks[2]?.html || '', /<(strong|b)>puerta<\/(strong|b)>/, label + ': la negrita se guarda en la página');
    assert.deepEqual(session.errors, [], label + ': no debe haber errores JavaScript');
    console.log('PASS Node page editor paste keeps formatting');
  } finally {
    await session.context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  try {
    await mainScript(chrome, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, 'Desktop Chromium');
    await mainScript(chrome, devices['Pixel 7'], 'Android Pixel 7 emulation');
    await nodePageEditor(chrome);
  } finally {
    await chrome.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
