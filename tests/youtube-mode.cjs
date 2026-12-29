'use strict';
/* Guion de YouTube (guionero-youtube.js), en escritorio, Android e iPhone:
   - Se elige en la hoja en blanco, al crear un guion o en el panel; los guiones clásicos no cambian ni se marcan.
   - Las partes, la voz en off, el B-roll y el texto usan los tipos de línea de siempre; la voz se escribe sola.
   - La duración, el tiempo de cada parte, el teleprompter, el PDF y lo pegado entienden el video.
   - Clásico: la primera frase no queda como encabezado, y sin diálogos la duración cuenta lo escrito.
   - Menú Exportar. En Paint, el botón de nuevo lienzo cabe en teléfonos pequeños. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const Y = require('../guionero-youtube.js');
const P = require('../guionero-script-paste.js');
const A = require('../guionero-writing-aids.js');

const root = path.resolve(__dirname, '..');
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
    res.end(data);
  });
});
const PORT = 4231;
const shape = blocks => blocks.map(b => b.type + ': ' + b.text);

// ---------- reglas de texto ----------
const VIDEO = 'GANCHO\n¿Sabías que casi nadie pasa de los 5 segundos?\n\n[B-ROLL: gente mirando el teléfono]\n\nVOZ EN OFF: Hoy te enseño tres trucos.\n\nEn cámara:\nHola, este es mi canal.\n\nCTA: Suscríbete.\n';
const VIDEO_LINES = ['SCENE: GANCHO', 'DIALOGUE: ¿Sabías que casi nadie pasa de los 5 segundos?', 'ACTION: B-ROLL: gente mirando el teléfono', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Hoy te enseño tres trucos.', 'CHARACTER: A CÁMARA', 'DIALOGUE: Hola, este es mi canal.', 'SCENE: LLAMADA A LA ACCIÓN', 'DIALOGUE: Suscríbete.'];
assert.deepEqual(shape(P.parse(VIDEO).blocks), VIDEO_LINES, 'pegar un guion de YouTube en un guion clásico');
assert.deepEqual(shape(P.parse(VIDEO, '', { video: true }).blocks), VIDEO_LINES, 'pegar un guion de YouTube');
assert.deepEqual(shape(P.parse('## Gancho (0:00–0:05)\n**En cámara:** "Tu gancho falla."\n**B-roll:** una gráfica\n**Texto en pantalla:** 5 SEGUNDOS\n\n## Desarrollo\n**Voz en off:** "Mira."\n**Voz en off:** "Aquí se van."').blocks),
  ['SCENE: GANCHO', 'DIALOGUE: Tu gancho falla.', 'ACTION: B-ROLL: una gráfica', 'ACTION: TEXTO EN PANTALLA: 5 SEGUNDOS', 'SCENE: DESARROLLO', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Mira.', 'DIALOGUE: Aquí se van.'], 'Markdown de un chat');
for (const plain of ['Hoy: comprar pan\nCTA pendiente\nLlamar a mamá', 'Texto: hola\nNota: adiós\nOtra cosa', 'Una frase suelta.']) assert.equal(P.parse(plain), null, 'unas notas no son un guion: ' + plain);
assert.equal(A.estimateDuration([{ type: 'ACTION', text: 'uno dos tres cuatro cinco' }, { type: 'ACTION', text: 'B-ROLL: no se cuenta' }]).words, 5, 'sin diálogos se cuenta el texto corrido');
assert.equal(A.estimateDuration([{ type: 'SCENE', text: 'INT. CASA' }, { type: 'ACTION', text: 'uno dos' }]).words, 0, 'en una escena de cine las acciones no se dicen');
assert.equal(A.estimateDuration([{ type: 'ACTION', text: 'uno dos' }, { type: 'DIALOGUE', text: 'tres' }]).words, 1);
assert.deepEqual(shape(Y.arrangeVoices([{ type: 'DIALOGUE', text: 'a' }, { type: 'DIALOGUE', text: 'b', voice: 'vo' }, { type: 'PARENTHETICAL', text: '(seria)' }, { type: 'DIALOGUE', text: 'c', voice: 'cam' }])),
  ['DIALOGUE: a', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: b', 'CHARACTER: A CÁMARA', 'PARENTHETICAL: (seria)', 'DIALOGUE: c']);
console.log('PASS reglas del guion de YouTube');

const lines = page => page.evaluate(() => [...document.querySelectorAll('#script > .script-line')].map(el => el.dataset.type + ': ' + el.textContent.replace(/\u00a0/g, ' ')));
const mode = page => page.evaluate(() => window.GuioneroStudio.getGuionMode());

async function run(browserType, options, label) {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext({ locale: 'es-DO', ...options }), page = await context.newPage(), errors = [], touch = !!options.hasTouch;
    page.on('pageerror', e => errors.push(e.message));
    const press = target => { const l = typeof target === 'string' ? page.locator(target) : target; return touch ? l.tap() : l.click(); };
    const panel = async (tab, open = true) => {
      if (touch && await page.locator('#sidebar').evaluate(el => el.classList.contains('open')) !== open) { await press('#mobileMenuBtn'); await page.waitForTimeout(350); }
      if (tab) await press('[data-gp-tab="' + tab + '"]');
    };
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroYouTube && window.GuioneroPrint && window.GuioneroStudioBooting !== true);
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());

    // Hoja en blanco: clásico por defecto, sin marca en el modelo, y se ofrece elegir.
    assert.equal(await mode(page), 'classic', label);
    assert.equal(await page.evaluate(() => 'guionMode' in window.GuioneroStudio.exportState()), false, label + ': un guion clásico no cambia');
    await page.locator('#guionStart').waitFor({ state: 'visible' });
    const inside = await page.evaluate(() => [...document.querySelectorAll('#guionStart button')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 43; }));
    assert.ok(inside, label + ': los botones para elegir caben');

    assert.equal(await page.locator('#guionStart button.primary').textContent(), 'Guion clásico', label + ': el formato clásico es el predeterminado');
    // Pegar un guion en la hoja en blanco: los botones se quitan y sigue en formato clásico. Luego se vuelve a la hoja vacía.
    await press('#script > .script-line');
    await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'INT. COCINA - DÍA\n\nLEO\nEsta licuadora me odia.\n\nB-roll: la tapa vuela'); document.querySelector('#script .script-line').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
    await page.waitForFunction(() => document.querySelectorAll('#script > .script-line').length > 2 && document.getElementById('guionStart').hidden);
    assert.equal(await mode(page), 'classic', label + ': lo pegado sigue en formato clásico');
    await page.evaluate(async () => { const api = window.GuioneroProjectLibraryAPI, all = api.projectIds(); await api.saveNow(); await api.deleteProjects([...all, api.activeId()]); });
    await page.locator('#guionStart').waitFor({ state: 'visible' });
    // Clásico: escribir de corrido. Los botones se van y la primera frase no queda como encabezado.
    await press('#script > .script-line');
    await page.keyboard.type('Hola a todos, bienvenidos a mi canal');
    await page.waitForFunction(() => document.getElementById('guionStart').hidden);
    await page.keyboard.press('Enter');
    assert.equal((await lines(page))[0], 'ACTION: Hola a todos, bienvenidos a mi canal.', label + ': la primera frase no es un encabezado');
    await page.waitForFunction(() => document.getElementById('scriptDuration').dataset.words === '7');

    // Un guion nuevo de YouTube.
    await panel('proyecto');
    await press('#newScriptBtn');
    assert.match(await page.evaluate(() => document.activeElement.textContent), /^Guion clásico/, label + ': al crear, lo primero es el formato clásico');
    await press(page.getByRole('button', { name: /^Por partes/ }));
    await page.waitForFunction(() => window.GuioneroStudio.getGuionMode() === 'youtube' && !window.GuioneroProjectLibraryAPI.isBusy());
    await panel('', false);
    assert.deepEqual(await lines(page), ['SCENE: GANCHO', 'DIALOGUE: '], label);
    assert.match(await page.locator('#script > .script-line').nth(1).evaluate(el => getComputedStyle(el, '::before').content), /frase que haga quedarse/, label + ': la guía de la parte');
    await press(page.locator('#script > .script-line').nth(1));
    await page.keyboard.type('este video cambia todo');
    await page.waitForTimeout(80);
    assert.equal(await page.locator('#script > .script-line').nth(1).getAttribute('data-guide'), null, label + ': la guía se va al escribir');
    const pick = async (part, text) => {
      await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
      await page.locator('#picker.visible [data-part="' + part + '"]').waitFor();
      await press('#picker [data-part="' + part + '"]');
      await page.keyboard.type(text);
    };
    await pick('vo', 'Lo digo sin salir');
    await pick('broll', 'la caja se abre');
    await pick('camera', 'Ya volví');
    await pick('text', 'NUEVO');
    await pick('part', 'PASO 1');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Abre la caja');
    const WRITTEN = ['SCENE: GANCHO', 'DIALOGUE: Este video cambia todo.', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Lo digo sin salir.', 'ACTION: B-ROLL: la caja se abre.', 'CHARACTER: A CÁMARA', 'DIALOGUE: Ya volví.', 'ACTION: TEXTO EN PANTALLA: NUEVO.', 'SCENE: PASO 1', 'DIALOGUE: Abre la caja'];
    assert.deepEqual(await lines(page), WRITTEN, label + ': cada parte en su línea, con la voz puesta sola');

    // Cambiar una línea del medio no le cambia la voz a las demás, y deshacer lo devuelve.
    await press(page.locator('#script > .script-line').nth(6));
    await page.evaluate(() => window.GuioneroYouTube.applyPart('vo'));
    assert.deepEqual((await lines(page)).slice(2, 7), ['CHARACTER: VOZ EN OFF', 'DIALOGUE: Lo digo sin salir.', 'ACTION: B-ROLL: la caja se abre.', 'DIALOGUE: Ya volví.', 'ACTION: TEXTO EN PANTALLA: NUEVO.'], label + ': la misma voz no se repite');
    await page.evaluate(() => window.GuioneroScriptUndo.undo());
    assert.deepEqual(await lines(page), WRITTEN, label + ': deshacer');

    // Duración, gancho y tiempo de cada parte.
    await page.waitForFunction(() => /Gancho 0:0\d/.test(document.getElementById('scriptDuration').textContent));
    await panel('escenas');
    assert.equal(await page.locator('.gp-head[data-gp-in="escenas"] span').first().textContent(), 'Partes', label);
    assert.match(await page.locator('#sceneNav .nav-time').first().textContent(), /^0:0\d$/, label + ': lo que dura la parte');
    // El teleprompter está a mano y solo tiene lo que se dice.
    await panel('herramientas');
    await press('#guioneroTeleprompterBtn');
    const spoken = await page.locator('#guioneroTeleprompterText').innerText();
    assert.match(spoken, /Lo digo sin salir/); assert.doesNotMatch(spoken, /B-ROLL|NUEVO/, label + ': las indicaciones no se leen');
    await press('#gtpClose');

    // La barra del teléfono tiene las partes del video.
    if (touch) {
      await panel('', false);
      assert.deepEqual(await page.locator('.guionero-mobile-script-tool:visible .mobile-tool-label').allTextContents(), ['Parte', 'A cámara', 'Voz en off', 'B-roll', 'Texto', 'Acción', 'Persona'], label);
      await press(page.locator('#script > .script-line').last());
      await press('[data-script-part="broll"]');
      assert.equal((await lines(page)).at(-1), 'ACTION: B-ROLL: Abre la caja', label + ': la barra cambia la línea');
      await press('[data-script-part="camera"]');
      assert.equal((await lines(page)).at(-1), 'DIALOGUE: Abre la caja', label + ': y la devuelve');
    }
    // PDF: lo que se dice va al margen y lo que se ve, hacia adentro.
    const cols = await page.evaluate(() => { const at = t => window.GuioneroPrint.pages().flat().find(i => i.cells?.map(c => c.ch).join('').includes(t))?.col; return [at('ya volví') ?? at('Ya volví'), at('B-ROLL')]; });
    assert.deepEqual(cols, [0, 6], label + ': columnas del PDF');

    // Se guarda con el guion.
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.saveNow());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && document.body.dataset.guion === 'youtube' && window.GuioneroStudioBooting !== true);
    assert.deepEqual((await lines(page)).slice(0, 9), WRITTEN.slice(0, 9), label + ': al volver a abrir');

    // Se cambia desde el panel sin tocar el texto.
    await panel('proyecto');
    await press('#guionModeSwitch [data-mode="classic"]');
    await page.waitForFunction(() => document.body.dataset.guion === 'classic');
    assert.deepEqual((await lines(page)).slice(0, 9), WRITTEN.slice(0, 9), label + ': cambiar a clásico no toca el texto');
    await press('#guionModeSwitch [data-mode="youtube"]');
    await page.waitForFunction(() => document.body.dataset.guion === 'youtube');

    // Una plantilla (en el teléfono ocupa más de una hoja) y pegar encima.
    await press('#newScriptBtn');
    await press(page.getByRole('button', { name: /^Tutorial/ }));
    await page.waitForFunction(() => document.querySelectorAll('#script > .script-line[data-type="SCENE"]').length === 7 && !window.GuioneroProjectLibraryAPI.isBusy());
    // El guion clásico de antes sigue clásico.
    const kinds = await page.evaluate(() => window.GuioneroProjectLibraryAPI.projectIds().map(id => window.GuioneroProjectLibraryAPI.storedProject(id).studio.guionMode || 'classic').sort());
    assert.deepEqual(kinds, ['classic', 'youtube', 'youtube'], label + ': cada guion guarda el suyo');

    // Menú Exportar.
    await panel('', false);
    await press('#exportBtn');
    for (const id of ['#pdfBtn', '#epubBtn', '#exportFileBtn']) assert.ok(await page.locator(id).isVisible(), label + ': ' + id);
    assert.ok(await page.locator('#exportMenu').evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), label + ': el menú cabe');
    const [file] = await Promise.all([page.waitForEvent('download'), press('#exportFileBtn')]);
    assert.match(file.suggestedFilename(), /\.guionero$/);
    assert.equal(await page.locator('#exportMenu').isVisible(), false, label + ': se cierra al elegir');
    assert.equal(await page.locator('#syncBtn, #syncBackdrop').count(), 0, label + ': sin el SYNC antiguo');

    if (touch) {
      await press('#tabPaint');
      await page.locator('#pfGalleryNew').waitFor({ state: 'visible' });
      assert.ok(await page.locator('#pfGalleryNew').evaluate(el => el.getBoundingClientRect().right <= innerWidth), label + ': el botón de nuevo lienzo cabe');
    }
    assert.deepEqual(errors, [], label + ': errores');
    console.log('PASS guion de YouTube ' + label);
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const phone = name => { const { defaultBrowserType, ...rest } = devices[name]; return rest; };
  try {
    await run(chromium, { viewport: { width: 1280, height: 800 } }, 'Escritorio');
    await run(chromium, { ...phone('Pixel 7'), viewport: { width: 360, height: 740 } }, 'Android 360');
    await run(webkit, phone('iPhone 13'), 'iPhone 13');
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
