'use strict';
// Comentarios en las líneas del guion: globito junto a la línea, panel para escribir y pulsar Enter,
// Resolver, Quitar y Responder; se guardan con el guion y vuelven a su línea.
// Corre en escritorio (Chromium), Android (Pixel 7, Chromium), iPhone 13 y iPhone SE (WebKit).
// Deja capturas en test-results/comments.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'comments');
fs.mkdirSync(shots, { recursive: true });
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
const PORT = 4187;
const BLOCKS = [
  { type:'SCENE', text:'INT. ESTUDIO - NOCHE' },
  { type:'ACTION', text:'Enma mira a la cámara.' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'DIALOGUE', text:'Esto es pura comedia o el intento de esta, que Dios te bendiga.' },
  { type:'ACTION', text:'------' },
  { type:'INTRO', text:'Outro' },
  { type:'ACTION', text:'Fin.' }
];
const OUTRO = 5;

async function boot(page, label, fresh = true) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true && !!window.GuioneroComments && !!window.GuioneroProjectLibraryAPI, null, { timeout:20000 });
  await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());
  if (fresh) {
    const model = await page.evaluate(() => window.GuioneroStudio.exportState());
    const id = 'comments-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    model.pages = [{ id, created:Date.now(), enabled:true, blocks:BLOCKS }];
    model.pageIds = [id];
    model.connections = [{ id:'comments-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
    model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
    model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
    model.viewerManuallyDisconnected = false;
    await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  }
  const tab = page.locator('#tabScript');
  if (await tab.isVisible()) await tab.click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-line').length >= n, BLOCKS.length, { timeout:10000 });
  return errors;
}
const line = (page, i) => page.locator('#script .script-line').nth(i);
async function geometry(page, i) {
  return page.evaluate(i => {
    const l = document.querySelectorAll('#script .script-line')[i];
    const lr = l.getBoundingClientRect(), pr = document.getElementById('paper').getBoundingClientRect();
    const b = [...document.querySelectorAll('.gcm-bubble')].find(x => {
      const r = x.getBoundingClientRect(); return r.top < lr.bottom && r.bottom > lr.top;
    });
    const br = b?.getBoundingClientRect();
    const panel = document.getElementById('scriptCommentPanel'), pp = panel?.getBoundingClientRect();
    return {
      bubble: br ? { left:br.left, right:br.right, top:br.top, bottom:br.bottom, width:br.width, height:br.height, filled:b.classList.contains('has-comments'), count:b.querySelector('.gcm-count').textContent } : null,
      line: { left:lr.left, right:lr.right, top:lr.top, bottom:lr.bottom },
      paper: { left:pr.left, right:pr.right },
      panel: pp ? { left:pp.left, right:pp.right, top:pp.top, bottom:pp.bottom } : null,
      viewport: { width:innerWidth, height:innerHeight },
      overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth
    };
  }, i);
}
async function press(page, locator, touch) { if (touch) await locator.tap(); else await locator.click(); }
async function typeAndEnter(page, selector, text) {
  const box = page.locator(selector);
  await box.focus();
  await page.keyboard.type(text, { delay:8 });
  await page.keyboard.press('Enter');
}
const panelComments = page => page.evaluate(() => [...document.querySelectorAll('#scriptCommentPanel .gcm-comment')].map(c => ({
  text: c.querySelector(':scope > .gcm-text').textContent,
  resolved: c.classList.contains('is-resolved'),
  replies: [...c.querySelectorAll('.gcm-reply-item .gcm-text')].map(r => r.textContent),
  author: c.querySelector('.gcm-name').textContent
})));

async function run(browserType, contextOptions, label, touch) {
  const browser = await browserType.launch({ headless:true });
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  try {
    const errors = await boot(page, label);
    const before = await page.evaluate(() => [...document.querySelectorAll('#script .script-line')].map(l => l.innerHTML));

    // 1) Al poner el cursor en «Outro», aparece el globito a su izquierda, sin tapar el texto.
    await press(page, line(page, OUTRO), touch);
    await page.waitForFunction(() => document.querySelectorAll('.gcm-bubble').length === 1, null, { timeout:5000 });
    let g = await geometry(page, OUTRO);
    assert.ok(g.bubble, label + ': debe verse el globito en la línea ' + JSON.stringify(g));
    assert.equal(g.bubble.filled, false, label + ': sin comentarios el globito está vacío');
    assert.ok(g.bubble.right <= g.line.left + 1, label + ': el globito no debe tapar el texto ' + JSON.stringify(g));
    assert.ok(g.bubble.left >= -1 && (touch || g.bubble.left >= g.paper.left - 1), label + ': el globito debe verse entero ' + JSON.stringify(g));
    assert.ok(g.bubble.left >= g.paper.left + 3 && g.line.left - g.bubble.right >= 18, label + ': el globito tiene espacio con el borde de la hoja y con el texto ' + JSON.stringify(g));
    if (touch) {
      // Se ve pequeño, pero se puede tocar un poco por fuera.
      const reach = await page.evaluate(b => [[b.left + 12, b.top - 7], [b.left + 12, b.bottom + 7], [b.left - 5, b.top + 12]].every(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.gcm-bubble')), g.bubble);
      assert.ok(g.bubble.width >= 24 && g.bubble.height >= 24 && reach, label + ': el globito debe poder tocarse con el dedo ' + JSON.stringify(g));
    }
    assert.ok(Math.abs((g.bubble.top + g.bubble.bottom) / 2 - (g.line.top + 12)) <= 8, label + ': el globito está a la altura de la línea ' + JSON.stringify(g));

    // 2) Tocar el globito abre el panel con el cuadro para escribir.
    await press(page, page.locator('.gcm-bubble'), touch);
    await page.locator('#scriptCommentPanel').waitFor({ state:'visible', timeout:5000 });
    g = await geometry(page, OUTRO);
    assert.ok(g.panel.left >= -1 && g.panel.right <= g.viewport.width + 1, label + ': el panel debe caber a lo ancho ' + JSON.stringify(g));
    assert.ok(g.overflowX <= 2, label + ': la página no debe desbordar a lo ancho ' + JSON.stringify(g));
    assert.equal(await page.locator('#scriptCommentPanel .gcm-head .gcm-input').getAttribute('placeholder'), touch ? 'Escribe un comentario…' : 'Escribe un comentario y pulsa Enter…');
    // El cuadro para escribir queda a la vista (no debajo de la barra de abajo del teléfono).
    await page.waitForTimeout(250);
    const inputBox = await page.locator('#scriptCommentPanel .gcm-head .gcm-input').boundingBox();
    assert.ok(inputBox && inputBox.y >= 0 && inputBox.y + inputBox.height <= g.viewport.height - 70, label + ': el cuadro del comentario debe verse ' + JSON.stringify(inputBox));

    // 3) Escribir y pulsar Enter agrega comentarios.
    for (const text of ['esta es la prueba', 'que tal', 'este se quita']) await typeAndEnter(page, '#scriptCommentPanel .gcm-head .gcm-input', text);
    await page.waitForFunction(() => document.querySelectorAll('#scriptCommentPanel .gcm-comment').length === 3, null, { timeout:5000 });
    assert.equal(await page.inputValue('#scriptCommentPanel .gcm-head .gcm-input'), '', label + ': el cuadro se vacía al agregar');
    let list = await panelComments(page);
    assert.deepEqual(list.map(c => c.text), ['esta es la prueba', 'que tal', 'este se quita']);
    assert.equal(list[0].author, 'Tú');
    await page.waitForFunction(() => document.querySelector('.gcm-bubble.has-comments .gcm-count')?.textContent === '3', null, { timeout:5000 });
    g = await geometry(page, OUTRO);
    assert.equal(g.bubble.filled, true, label + ': con comentarios el globito se rellena');
    await page.screenshot({ path:path.join(shots, slug + '-panel.png') });

    // 4) Responder.
    await press(page, page.locator('#scriptCommentPanel .gcm-comment').nth(0).locator('.gcm-reply'), touch);
    await typeAndEnter(page, '#scriptCommentPanel .gcm-reply-input', 'respuesta de prueba');
    await page.waitForFunction(() => document.querySelectorAll('#scriptCommentPanel .gcm-reply-item').length === 1, null, { timeout:5000 });
    list = await panelComments(page);
    assert.deepEqual(list[0].replies, ['respuesta de prueba'], label + ': la respuesta va debajo del comentario');

    // 5) Resolver: se esconde y se puede ver con «Ver resueltos».
    await press(page, page.locator('#scriptCommentPanel .gcm-comment').nth(1).getByRole('button', { name:'Resolver' }), touch);
    await page.waitForFunction(() => document.querySelectorAll('#scriptCommentPanel .gcm-comment').length === 2, null, { timeout:5000 });
    assert.equal(await page.locator('#scriptCommentPanel .gcm-toggle').textContent(), 'Ver resueltos (1)');

    // 6) Quitar pide confirmar.
    const third = page.locator('#scriptCommentPanel .gcm-comment').filter({ hasText:'este se quita' });
    await press(page, third.getByRole('button', { name:'Quitar' }), touch);
    await press(page, third.getByRole('button', { name:'Sí, quitar' }), touch);
    await page.waitForFunction(() => ![...document.querySelectorAll('#scriptCommentPanel .gcm-comment')].some(c => c.textContent.includes('este se quita')), null, { timeout:5000 });
    await press(page, page.locator('#scriptCommentPanel .gcm-toggle'), touch);
    list = await panelComments(page);
    assert.deepEqual(list.map(c => [c.text, c.resolved]), [['esta es la prueba', false], ['que tal', true]], label + ': queda uno abierto y uno resuelto');
    await page.screenshot({ path:path.join(shots, slug + '-resueltos.png') });

    // 7) Cerrar el panel: el globito sigue relleno con 1 abierto y el texto del guion no cambió.
    await press(page, page.locator('#scriptCommentPanel .gcm-close'), touch);
    await page.locator('#scriptCommentPanel').waitFor({ state:'detached', timeout:5000 });
    await page.waitForFunction(() => document.querySelector('.gcm-bubble.has-comments .gcm-count')?.textContent === '', null, { timeout:5000 });
    g = await geometry(page, OUTRO);
    assert.equal(g.bubble?.filled, true, label + ': la línea con comentario abierto conserva el globito relleno');
    assert.equal(g.bubble.count, '', label + ': con uno abierto no se muestra número');
    const after = await page.evaluate(() => [...document.querySelectorAll('#script .script-line')].map(l => l.innerHTML));
    assert.deepEqual(after, before, label + ': los comentarios no se meten en el texto del guion');
    const blocks = await page.evaluate(() => window.GuioneroProjectLibraryAPI.snapshot().localState.blocks.map(b => b.text).join('\n'));
    assert.ok(!blocks.includes('esta es la prueba'), label + ': el comentario no entra en las líneas del guion');

    // 8) Se guarda con el guion (el mismo dato que va a la cuenta de Google y a los archivos .guionero).
    const saved = await page.evaluate(() => window.GuioneroProjectLibraryAPI.snapshot().localState.comments);
    assert.equal(saved?.threads?.length, 1);
    assert.equal(saved.threads[0].anchor.text, 'Outro');
    assert.equal(saved.threads[0].comments.length, 2);

    // 9) El guion se vuelve a dibujar con dos líneas nuevas arriba: el comentario sigue en «Outro».
    await page.evaluate(() => {
      const model = window.GuioneroStudio.exportState();
      model.pages[0].blocks = [{ type:'ACTION', text:'Línea nueva uno.' }, { type:'ACTION', text:'Línea nueva dos.' }].concat(model.pages[0].blocks);
      window.GuioneroStudio.importState(model, { notifyCloud:false });
    });
    await page.waitForFunction(i => window.GuioneroComments.linesWithComments().join() === String(i), OUTRO + 2, { timeout:5000 });
    // El globito se vuelve a colocar en el siguiente cuadro de animación.
    await page.waitForFunction(i => {
      const l = document.querySelectorAll('#script .script-line')[i].getBoundingClientRect();
      return [...document.querySelectorAll('.gcm-bubble.has-comments')].some(b => { const r = b.getBoundingClientRect(); return r.top < l.bottom && r.bottom > l.top; });
    }, OUTRO + 2, { timeout:5000 });
    g = await geometry(page, OUTRO + 2);
    assert.equal(g.bubble?.filled, true, label + ': tras volver a dibujar, el globito está junto a «Outro» ' + JSON.stringify(g));

    // 10) Escribir en la línea comentada mueve el comentario con ella.
    await press(page, line(page, OUTRO + 2), touch);
    await page.keyboard.press('End');
    await page.keyboard.type(' final', { delay:10 });
    await page.waitForTimeout(300);
    const anchor = await page.evaluate(() => window.GuioneroComments.exportState().threads[0].anchor);
    assert.deepEqual(anchor, { index:OUTRO + 2, text:'Outro final' }, label + ': el comentario recuerda el texto nuevo de su línea');

    // 11) Guardar y volver a abrir: el comentario sigue ahí.
    // Se espera a que la biblioteca tenga guardado el comentario (no al indicador, que puede volver a «No guardado»
    // si el teclado del teléfono termina la palabra justo después de guardar).
    await page.waitForTimeout(400);
    await page.evaluate(() => window.GuioneroSaveProject && window.GuioneroSaveProject());
    await page.waitForFunction(() => {
      const api = window.GuioneroProjectLibraryAPI, rec = api.storedProject(api.activeId());
      return rec?.localState?.comments?.threads?.[0]?.anchor?.text === 'Outro final';
    }, null, { timeout:10000 });
    await page.reload({ waitUntil:'domcontentloaded' });
    await boot(page, label, false);
    await page.waitForFunction(() => document.querySelector('.gcm-bubble.has-comments'), null, { timeout:10000 });
    assert.deepEqual(await page.evaluate(() => window.GuioneroComments.linesWithComments()), [OUTRO + 2], label + ': tras recargar el comentario sigue en su línea');
    await press(page, page.locator('.gcm-bubble.has-comments'), touch);
    await page.locator('#scriptCommentPanel').waitFor({ state:'visible', timeout:5000 });
    list = await panelComments(page);
    assert.deepEqual(list.map(c => c.text), ['esta es la prueba'], label + ': tras recargar se ve el comentario abierto');
    assert.deepEqual(list[0].replies, ['respuesta de prueba']);
    if (touch) {
      await page.keyboard.press('Escape');
    } else {
      // En la computadora, Escape cierra el panel y devuelve el cursor a la línea.
      await page.keyboard.press('Escape');
      await page.locator('#scriptCommentPanel').waitFor({ state:'detached', timeout:5000 });
      const inScript = await page.evaluate(() => document.activeElement?.id === 'script');
      assert.ok(inScript, label + ': tras Escape el cursor vuelve al guion');
      // Atajo de teclado: Ctrl+Alt+M abre los comentarios de la línea del cursor.
      await page.keyboard.press('Control+Alt+KeyM');
      await page.locator('#scriptCommentPanel').waitFor({ state:'visible', timeout:5000 });
      await page.keyboard.press('Escape');
    }
    await page.screenshot({ path:path.join(shots, slug + '-guion.png') });
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    console.log('PASS ' + label + ': globito, panel con Enter, Resolver, Quitar, Responder, guardado y regreso a su línea');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  let failed = false;
  const runs = [
    () => run(chromium, { viewport:{ width:1366, height:800 } }, 'Escritorio', false),
    () => run(chromium, { ...devices['Pixel 7'] }, 'Android Pixel 7', true),
    () => run(webkit, { ...devices['iPhone 13'] }, 'iPhone 13', true),
    () => run(webkit, { ...devices['iPhone SE'] }, 'iPhone SE', true)
  ];
  for (const r of runs) {
    try { await r(); } catch (error) { failed = true; console.error('FAIL', error && error.stack || error); }
  }
  server.close();
  process.exit(failed ? 1 : 0);
})();
