'use strict';

// Pegar en Script un guion copiado de Claude, ChatGPT u otra IA: cada parte va a su tipo de línea
// (escena, acción, personaje, parentética, diálogo, transición). Pegar texto normal sigue igual.
// Cubre escritorio (Chromium), Android (Pixel 7, Chromium), iPhone (WebKit) y el editor de página de Node.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const PORT = 4181;
const root = path.resolve(__dirname, '..');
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

const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', 'script-paste', name), 'utf8');
const CLAUDE = fixture('claude-markdown-es.md');
const CHATGPT = fixture('chatgpt-markdown-es.md');
const CLAUDE_TYPES = ['ACTION','INTRO','SCENE','ACTION','ACTION','CHARACTER','DIALOGUE','CHARACTER','DIALOGUE','ACTION',
  'CHARACTER','DIALOGUE','CHARACTER','PARENTHETICAL','DIALOGUE','TRANSITION','SCENE','ACTION','TRANSITION','ACTION'];

// Lo que pone el navegador al copiar texto seleccionado en un chat: texto sin negritas y HTML con <strong>.
const RENDERED_PLAIN = 'Sofía\n¿Eres tú?\n\nTomás\nSiempre he sido yo.\n\nSofía\nTe extrañé.';
const RENDERED_HTML = '<div class="font-claude-message"><p><strong>Sofía</strong><br>¿Eres tú?</p>' +
  '<p><strong>Tomás</strong><br>Siempre he sido <em>yo</em>.</p><p><strong>Sofía</strong><br>Te extrañé.</p></div>';

const sampleBlocks = [
  { type:'SCENE', text:'INT. CASA - NOCHE', html:'INT. CASA - NOCHE' },
  { type:'ACTION', text:'Ella abre la puerta', html:'Ella abre la <strong>puerta</strong>' },
  { type:'ACTION', text:'', html:'' }
];

async function boot(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroScriptPaste && !!document.getElementById('script') &&
    window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const id = 'paste-ai-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  await page.evaluate(({ id, blocks }) => {
    const model = window.GuioneroStudio.exportState();
    model.pages = [{ id, created:Date.now(), enabled:true, blocks }];
    model.pageIds = [id];
    model.connections = [{ id:'paste-ai-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
    model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
    model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
    model.viewerManuallyDisconnected = false;
    window.GuioneroStudio.importState(model, { notifyCloud:false });
    document.getElementById('tabScript').click();
  }, { id, blocks:sampleBlocks.map(b => ({ ...b })) });
  await page.waitForFunction(count => document.querySelectorAll('#script > .script-line').length === count &&
    document.getElementById('paneScript')?.classList.contains('active'), sampleBlocks.length);
  return { context, page, errors, label, id };
}

// Pone el cursor por desplazamiento de texto en una línea y lanza un pegado como Ctrl+V
// con los formatos del portapapeles (texto plano y, si se da, HTML).
async function pasteAt(page, rootSelector, lineIndex, offset, data) {
  await page.evaluate(({ rootSelector, lineIndex, offset, data }) => {
    const root = document.querySelector(rootSelector);
    const line = root.querySelectorAll(':scope > .script-line')[lineIndex];
    const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let node, remaining = offset, spot = null, last = null;
    while ((node = walker.nextNode())) { last = node; if (remaining <= node.nodeValue.length) { spot = [node, remaining]; break; } remaining -= node.nodeValue.length; }
    if (!spot) spot = last ? [last, last.nodeValue.length] : [line, 0];
    root.focus();
    const range = document.createRange(); range.setStart(...spot); range.collapse(true);
    const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range);
    const event = new Event('paste', { bubbles:true, cancelable:true });
    Object.defineProperty(event, 'clipboardData', { value:{ getData:type => data[type] || '', types:Object.keys(data) } });
    root.dispatchEvent(event);
  }, { rootSelector, lineIndex, offset, data });
}

const lines = (page, rootSelector) => page.evaluate(sel => [...document.querySelectorAll(sel + ' > .script-line')]
  .map(el => ({ type:el.dataset.type, text:(el.textContent || '').replace(/\u00a0/g, ' '), html:el.innerHTML })), rootSelector);

async function mainScript(browser, options, label) {
  const session = await boot(browser, options, label);
  const { page } = session;
  try {
    // 1. Guion de Claude (Markdown del botón copiar) en la línea vacía del final.
    await pasteAt(page, '#script', 2, 0, { 'text/plain':CLAUDE });
    let all = await lines(page, '#script');
    assert.equal(all.length, 2 + CLAUDE_TYPES.length, label + ': cada parte del guion debe ser una línea');
    assert.deepEqual(all.slice(2).map(l => l.type), CLAUDE_TYPES, label + ': cada línea pegada debe tener su tipo');
    assert.equal(all[4].text, 'INT. CAFETERÍA EL RINCÓN – NOCHE', label + ': encabezado de escena sin asteriscos');
    assert.equal(all[6].text, 'Empapado.', label + ': lo que se ve del personaje va en una acción antes de su nombre');
    assert.equal(all[7].text, 'MARCOS', label + ': personaje limpio');
    assert.equal(all[8].text, '¿Todavía está abierto?', label + ': diálogo');
    assert.match(all[13].html, /<em>exactamente<\/em>/, label + ': la cursiva dentro del diálogo se conserva');
    assert.ok(all.every(l => !/\*\*|^#/.test(l.text)), label + ': no quedan marcas de Markdown');
    assert.equal(all[1].text, 'Ella abre la puerta', label + ': las líneas que ya estaban no cambian');
    assert.match(all[1].html, /<(strong|b)>puerta<\/(strong|b)>/, label + ': su negrita se conserva');
    const toast = await page.locator('#toast').textContent();
    assert.match(toast || '', /Guion ordenado/, label + ': se avisa que el guion se ordenó');

    // 2. Pegar en medio de una línea: lo de antes se queda y lo de después va detrás del guion.
    await pasteAt(page, '#script', 1, 4, { 'text/plain':CHATGPT });
    all = await lines(page, '#script');
    assert.equal(all[1].text, 'Ella', label + ': el texto antes del cursor se queda en su línea');
    assert.equal(all[2].type, 'INTRO', label + ': el título va en Intro');
    assert.equal(all[2].text, 'La entrevista', label + ': el título sin comillas ni asteriscos');
    assert.deepEqual(all.slice(3, 9).map(l => l.type + ':' + l.text), [
      'SCENE:ESCENA 1 – INT. OFICINA – DÍA',
      'ACTION:Una oficina moderna. ANA, 28, revisa unos papeles. Entra CARLOS.',
      'CHARACTER:CARLOS',
      'DIALOGUE:Buenos días, vengo por la entrevista.',
      'ACTION:Sin levantar la vista.',
      'CHARACTER:ANA'
    ], label + ': formato NOMBRE: diálogo de ChatGPT');
    const tailIndex = 2 + 20;
    assert.equal(all[tailIndex - 1].type + ':' + all[tailIndex - 1].text, 'TRANSITION:FIN', label + ': la transición final');
    assert.equal(all[tailIndex].text.trim(), 'abre la puerta', label + ': el resto de la línea va detrás de lo pegado');
    assert.equal(all[tailIndex].type, 'ACTION', label + ': el resto conserva su tipo');
    assert.match(all[tailIndex].html, /<(strong|b)>puerta<\/(strong|b)>/, label + ': el resto conserva su negrita');

    // 3. Texto seleccionado en el chat: los nombres solo vienen en negrita en el HTML.
    const before = all.length;
    await pasteAt(page, '#script', all.length - 1, 999, { 'text/plain':RENDERED_PLAIN, 'text/html':RENDERED_HTML });
    all = await lines(page, '#script');
    assert.deepEqual(all.slice(before).map(l => l.type + ':' + l.text), [
      'CHARACTER:Sofía', 'DIALOGUE:¿Eres tú?', 'CHARACTER:Tomás', 'DIALOGUE:Siempre he sido yo.', 'CHARACTER:Sofía', 'DIALOGUE:Te extrañé.'
    ], label + ': el HTML del chat también se ordena');

    // 3b. Guion de YouTube con presentador e indicaciones entre corchetes (el caso real de Enma en iPhone).
    let start = all.length;
    await pasteAt(page, '#script', all.length - 1, 999, { 'text/plain':'\n' + fixture('claude-youtube-es.txt') });
    all = await lines(page, '#script');
    const yt = all.slice(start).filter(l => l.text.trim());
    assert.deepEqual(yt.slice(1, 10).map(l => l.type + ':' + l.text), [
      'INTRO:Buscar trabajo: la experiencia', 'INTRO:INTRO', 'ACTION:A cámara.', 'CHARACTER:ENMA', 'DIALOGUE:¡Hooola, soy Enma!',
      'ACTION:Levantas un vaso.', 'CHARACTER:ENMA', 'PARENTHETICAL:(serio)', 'DIALOGUE:Te apuesto este vaso a que alguna vez en tu vida tomaste sol.'
    ], label + ': el guion de YouTube se ordena; en el paréntesis solo queda cómo se siente');
    assert.equal(yt.at(-1).type + ':' + yt.at(-1).text, 'ACTION:Zoom dramático. Efecto de trueno.', label + ': la indicación de edición queda como acción');

    // 4. Unas pocas líneas normales se pegan como siempre.
    const count = all.length;
    await pasteAt(page, '#script', all.length - 1, 999, { 'text/plain':'\nANA\nHola' });
    all = await lines(page, '#script');
    assert.equal(all.length, count + 2, label + ': tres líneas normales añaden dos líneas');
    assert.deepEqual(all.slice(-2).map(l => l.type + ':' + l.text), ['ACTION:ANA', 'ACTION:Hola'],
      label + ': lo que no parece un guion no se reordena');

    // 5. Copiar y pegar dentro de Guionero conserva los tipos.
    const internal = '<p class="script-line" data-type="SCENE">EXT. PLAYA - DÍA</p><p class="script-line" data-type="CHARACTER">Luna</p>' +
      '<p class="script-line" data-type="DIALOGUE">Mira el <strong>mar</strong>.</p>';
    await pasteAt(page, '#script', all.length - 1, 999, { 'text/plain':'EXT. PLAYA - DÍA\nLuna\nMira el mar.', 'text/html':internal });
    all = await lines(page, '#script');
    assert.deepEqual(all.slice(-3).map(l => l.type + ':' + l.text), ['SCENE:EXT. PLAYA - DÍA', 'CHARACTER:Luna', 'DIALOGUE:Mira el mar.'],
      label + ': líneas copiadas del propio Guionero conservan su tipo');

    // 6. Se guarda en el proyecto con sus tipos.
    const saved = await page.evaluate(() => window.GuioneroStudio.exportState());
    const blocks = (saved.pages || []).flatMap(p => p.blocks || []);
    const marcos = blocks.find(b => b.text === 'MARCOS');
    assert.equal(marcos?.type, 'CHARACTER', label + ': el personaje se guarda como personaje');
    assert.ok(blocks.some(b => b.type === 'SCENE' && b.text === 'EXT. CALLE – NOCHE'), label + ': la escena se guarda como escena');
    assert.ok(blocks.some(b => b.type === 'PARENTHETICAL' && b.text === '(sonriendo)'), label + ': la acotación se guarda');
    const sceneNav = await page.evaluate(() => document.body.innerText.includes('CAFETERÍA EL RINCÓN'));
    assert.ok(sceneNav, label + ': la escena aparece en la página');
    assert.deepEqual(session.errors, [], label + ': no debe haber errores JavaScript');
    console.log('PASS Script paste AI screenplay ' + label);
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
    await pasteAt(page, '.node-page-editor', 2, 0, { 'text/plain':CHATGPT });
    const all = await lines(page, '.node-page-editor');
    assert.deepEqual(all.slice(2, 9).map(l => l.type + ':' + l.text), [
      'INTRO:La entrevista',
      'SCENE:ESCENA 1 – INT. OFICINA – DÍA',
      'ACTION:Una oficina moderna. ANA, 28, revisa unos papeles. Entra CARLOS.',
      'CHARACTER:CARLOS',
      'DIALOGUE:Buenos días, vengo por la entrevista.',
      'ACTION:Sin levantar la vista.',
      'CHARACTER:ANA'
    ], label + ': el guion pegado se ordena en el editor de página');
    const saved = await page.evaluate(() => window.GuioneroStudio.exportState());
    const blocks = saved.pages?.[0]?.blocks || [];
    assert.equal(blocks.find(b => b.text === 'CARLOS')?.type, 'CHARACTER', label + ': se guarda en la página con su tipo');
    assert.equal(blocks[1]?.text, 'Ella abre la puerta', label + ': las líneas anteriores no cambian');
    assert.deepEqual(session.errors, [], label + ': no debe haber errores JavaScript');
    console.log('PASS Node page editor paste AI screenplay');
  } finally {
    await session.context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  const safari = await webkit.launch({ headless:true });
  try {
    await mainScript(chrome, { viewport:{width:1440,height:960}, deviceScaleFactor:1 }, 'Desktop Chromium');
    await mainScript(chrome, devices['Pixel 7'], 'Android Pixel 7 emulation');
    await mainScript(safari, devices['iPhone 13'], 'iPhone 13 WebKit');
    await nodePageEditor(chrome);
  } finally {
    await chrome.close();
    await safari.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
