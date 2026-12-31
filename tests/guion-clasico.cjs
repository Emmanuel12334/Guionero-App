'use strict';
/* Todo guion usa el formato clásico (escritorio, Android e iPhone):
   - Crear uno no pide elegir nada, y pegar en la hoja en blanco un guion de video lo ordena.
   - Un guion guardado con el antiguo formato «por partes» se abre con todo su texto y deja de llevar la marca.
   - La primera frase no queda como encabezado, y sin diálogos la duración cuenta lo escrito.
   - Tiempo de cada escena, teleprompter a mano y menú Exportar. En Paint, el botón de nuevo lienzo cabe en teléfonos pequeños. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const P = require('../guionero-script-paste.js');
const A = require('../guionero-writing-aids.js');
const F = require('../guionero-fountain.js');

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
assert.deepEqual(shape(P.parse('## Gancho (0:00–0:05)\n**En cámara:** "Tu gancho falla."\n**B-roll:** una gráfica\n**Texto en pantalla:** 5 SEGUNDOS\n\n## Desarrollo\n**Voz en off:** "Mira."\n**Voz en off:** "Aquí se van."').blocks),
  ['SCENE: GANCHO', 'DIALOGUE: Tu gancho falla.', 'ACTION: B-ROLL: una gráfica', 'ACTION: TEXTO EN PANTALLA: 5 SEGUNDOS', 'SCENE: DESARROLLO', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Mira.', 'DIALOGUE: Aquí se van.'], 'Markdown de un chat');
for (const plain of ['Hoy: comprar pan\nCTA pendiente\nLlamar a mamá', 'Texto: hola\nNota: adiós\nOtra cosa', 'Una frase suelta.']) assert.equal(P.parse(plain), null, 'unas notas no son un guion: ' + plain);
assert.equal(A.estimateDuration([{ type: 'ACTION', text: 'uno dos tres cuatro cinco' }, { type: 'ACTION', text: 'B-ROLL: no se cuenta' }]).words, 5, 'sin diálogos se cuenta el texto corrido');
assert.equal(A.estimateDuration([{ type: 'SCENE', text: 'INT. CASA' }, { type: 'ACTION', text: 'uno dos' }]).words, 0, 'en una escena de cine las acciones no se dicen');
assert.equal(A.estimateDuration([{ type: 'ACTION', text: 'uno dos' }, { type: 'DIALOGUE', text: 'tres' }]).words, 1);
const FOUNTAIN = [['SCENE', 'INT. COCINA - DÍA'], ['ACTION', 'Marta entra.'], ['ACTION', 'BOOM'], ['ACTION', '.punto'], ['CHARACTER', 'MARTA'], ['PARENTHETICAL', '(asustada)'], ['DIALOGUE', '¿Qué hay?'], ['DIALOGUE', 'Otra línea.'], ['TRANSITION', 'CORTE A:'], ['SCENE', 'GANCHO'], ['ACTION', 'Hola a todos.'], ['INTRO', 'El título'], ['CHARACTER', 'JEFF (V.O.)'], ['DIALOGUE', 'Sí.'], ['CHARACTER', 'MARTA'], ['ACTION', 'Se va.']].map(([type, text]) => ({ type, text }));
assert.deepEqual(F.fromFountain(F.toFountain('Mi corto', FOUNTAIN)), { title: 'Mi corto', blocks: FOUNTAIN }, 'Fountain: sale y vuelve igual');
assert.deepEqual(shape(F.fromFountain('Title:\n\t_**BRICK**_\nCredit: Written by\n\nEXT. PATIO - DAY #1#\n\nA *gorgeous* day.\n\nSTEEL\n(beat)\nReady!\n\nCUT TO:\n\n# Acto\n\n.FLASH').blocks), ['SCENE: EXT. PATIO - DAY', 'ACTION: A gorgeous day.', 'CHARACTER: STEEL', 'PARENTHETICAL: (beat)', 'DIALOGUE: Ready!', 'TRANSITION: CUT TO:', 'SCENE: FLASH'], 'Fountain de otro programa');
console.log('PASS reglas de texto');

const lines = page => page.evaluate(() => [...document.querySelectorAll('#script > .script-line')].map(el => el.dataset.type + ': ' + el.textContent.replace(/\u00a0/g, ' ')));

async function run(browserType, options, label) {
  const browser = await browserType.launch({ headless: true });
  let watchdog = 0;
  try {
    const context = await browser.newContext({ locale: 'es-DO', ...options }), page = await context.newPage(), errors = [], touch = !!options.hasTouch;
    page.on('pageerror', e => errors.push(e.message));
    // Si algo espera para siempre (un aviso abierto, por ejemplo), dice qué se ve y termina, en vez de colgar la validación.
    watchdog = setTimeout(async () => {
      const seen = await Promise.race([page.evaluate(() => ({ dialogs: [...document.querySelectorAll('[role="dialog"]')].filter(d => d.getClientRects().length).map(d => d.innerText), title: document.getElementById('mainTitle')?.value, busy: window.GuioneroProjectLibraryAPI?.isBusy?.(), dirty: window.GuioneroProjectLibraryAPI?.isDirty?.(), lines: document.querySelectorAll('#script > .script-line').length })), new Promise(r => setTimeout(() => r('la página no responde'), 5000))]).catch(e => e.message);
      console.error('ATASCADO ' + label + ': ' + JSON.stringify(seen)); process.exit(1);
    }, 80000);
    const press = target => { const l = typeof target === 'string' ? page.locator(target) : target; return touch ? l.tap() : l.click(); };
    const panel = async (tab, open = true) => {
      if (touch && await page.locator('#sidebar').evaluate(el => el.classList.contains('open')) !== open) { await press('#mobileMenuBtn'); await page.waitForTimeout(350); }
      if (tab && await page.evaluate(t => window.GuioneroPanel.current() !== t || !document.getElementById('gpMain').offsetParent, tab)) await press('[data-gp-tab="' + tab + '"]'); // En computadora, tocar la sección abierta la pliega.
    };
    await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroPanel && window.GuioneroPrint && window.GuioneroStudioBooting !== true);
    await page.evaluate(() => window.GuioneroProjectLibraryAPI.ready());

    // Hoja en blanco: nada que elegir. Escribir de corrido: la primera frase no queda como encabezado.
    assert.equal(await page.getByText(/Por partes|¿Cómo quieres escribir/).count(), 0, label + ': no se ofrece otro formato');
    await press('#script > .script-line');
    await page.keyboard.type('Hola a todos, bienvenidos a mi canal');
    await page.keyboard.press('Enter');
    assert.equal((await lines(page))[0], 'ACTION: Hola a todos, bienvenidos a mi canal.', label + ': la primera frase no es un encabezado');
    await page.waitForFunction(() => document.getElementById('scriptDuration').dataset.words === '7');

    // Escribir seguido, sin elegir tipos: cada línea se reconoce al pulsar Enter.
    for (const t of ['hoy abro la caja', 'int. cocina - día', 'Marta entra con una caja', 'MARTA', '(asustada)', '¿hay alguien?', 'PASO 2', 'corte a:']) { await page.keyboard.type(t); await page.keyboard.press('Enter'); }
    const written = (await lines(page)).slice(1).map(l => l.replace(/^SCENE: .*/, m => m.toLocaleUpperCase('es')));
    assert.deepEqual(written.filter(l => !/: $/.test(l)), ['ACTION: Hoy abro la caja.', 'SCENE: INT. COCINA - DÍA', 'ACTION: Marta entra con una caja.', 'CHARACTER: MARTA', 'PARENTHETICAL: (Asustada)', 'DIALOGUE: ¿Hay alguien?', 'ACTION: PASO 2.', 'TRANSITION: Corte a:'], label + ': se reconoce lo que se escribe');
    // Un personaje que ya existe se reconoce también en minúsculas; lo que se elige a mano no se cambia.
    await page.evaluate(() => window.GuioneroApplyScriptElementType('ACTION'));
    await page.keyboard.type('JEFF'); await page.keyboard.press('Enter');
    assert.equal((await lines(page)).at(-2), 'ACTION: JEFF.', label + ': un tipo elegido a mano se respeta');
    await page.keyboard.type('marta'); await page.keyboard.press('Enter'); await page.keyboard.type('hola'); await page.keyboard.press('Enter');
    assert.match((await lines(page)).slice(-3, -1).join('|'), /^CHARACTER: marta\|DIALOGUE: Hola\.$/i, label + ': un personaje del guion');
    // Tab: cambiar el tipo no borra el texto, y seguir escribiendo no pierde letras.
    if (!touch) {
      await page.keyboard.type('Lucía'); await page.keyboard.press('Tab');
      await page.locator('.picker-option[data-pick="CHARACTER"]').click();
      assert.match((await lines(page)).at(-1), /^CHARACTER: Lucía$/i, label + ': el texto se queda');
      await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.type('Vamos'); await page.keyboard.press('Enter');
      assert.equal((await lines(page)).at(-2), 'DIALOGUE: Vamos.', label + ': las letras van a la línea');
      // Una letra elige el tipo (la inicial en inglés), con el menú que abre Enter en una línea vacía o Tab.
      const last = async () => (await lines(page)).at(-1), menu = page.locator('#picker');
      const blank = async () => { await page.keyboard.press('Escape'); await page.evaluate(() => window.GuioneroApplyScriptElementType('ACTION')); await page.keyboard.press('Enter'); await menu.waitFor({ state: 'visible' }); };
      for (const [key, type] of [['s', 'SCENE'], ['a', 'ACTION'], ['c', 'CHARACTER'], ['p', 'PARENTHETICAL'], ['d', 'DIALOGUE'], ['i', 'INTRO']]) {
        await blank();
        await page.keyboard.press(key);
        assert.equal(await last(), type + ': ' + (type === 'PARENTHETICAL' ? '()' : ''), label + ': la ' + key + ' elige ' + type);
        assert.equal(await menu.isVisible(), false, label);
        if (type === 'PARENTHETICAL') { await page.keyboard.press('Delete'); await page.keyboard.press('Backspace'); }
      }
      await blank(); await page.keyboard.press('d'); await page.keyboard.type('dale'); // La letra solo elige; lo siguiente se escribe.
      assert.match(await last(), /^DIALOGUE: dale$/i, label);
      await page.keyboard.press('Enter'); await blank(); await page.keyboard.press('Shift+S'); await page.keyboard.type('ale'); // Con Mayúsculas se escribe.
      assert.equal(await last(), 'ACTION: Sale', label + ': con Mayúsculas se escribe');
      await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.press('t'); await page.keyboard.press('b');
      assert.equal(await last(), 'TRANSITION: CUT TO BLACK.', label + ': transición con letras');
      await page.keyboard.press('Enter'); await page.keyboard.press('Tab'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
      assert.equal(await last(), 'ACTION: ', label + ': las flechas siguen igual');
      if (process.env.CAPTURAS) { await blank(); await page.screenshot({ path: process.env.CAPTURAS + '/letras.png' }); await page.keyboard.press('Escape'); }
    }

    // Un guion nuevo: un toque, sin elegir formato. Sigue en el modo que se está usando.
    await page.evaluate(() => { if (document.body.dataset.theme !== 'dark') document.getElementById('themeBtn').click(); });
    await panel('proyecto');
    await press('#newScriptBtn');
    const dialog = page.getByRole('dialog', { name: 'Crear un nuevo guion' });
    assert.deepEqual(await dialog.getByRole('button').allTextContents(), ['Crear guion', 'Cancelar'], label);
    await press(dialog.getByRole('button', { name: 'Crear guion' }));
    await page.waitForFunction(() => window.GuioneroProjectLibraryAPI.projectIds().length === 2 && !window.GuioneroProjectLibraryAPI.isBusy() && document.querySelectorAll('#script > .script-line').length === 1);
    assert.equal(await page.evaluate(() => document.body.dataset.theme), 'dark', label + ': en modo oscuro, el nuevo también');
    assert.equal(await page.evaluate(() => window.GuioneroProjectLibraryAPI.snapshot().theme), 'dark', label);
    await panel('', false);
    assert.deepEqual(await lines(page), ['SCENE: '], label + ': hoja limpia');

    // Pegar un guion de video: cada cosa en su línea.
    await press('#script > .script-line');
    await page.evaluate(text => { const d = new DataTransfer(); d.setData('text/plain', text); document.querySelector('#script .script-line').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, VIDEO);
    await page.waitForFunction(n => document.querySelectorAll('#script > .script-line').length >= n, VIDEO_LINES.length);
    assert.deepEqual((await lines(page)).slice(0, VIDEO_LINES.length), VIDEO_LINES, label + ': lo pegado se ordena');
    await panel('escenas');
    await page.waitForFunction(() => /^0:0\d$/.test(document.querySelector('#sceneNav .nav-time')?.textContent || ''));
    assert.equal(await page.locator('.gp-head[data-gp-in="escenas"] span').first().textContent(), 'Escenas', label);
    // El teleprompter está a mano y solo tiene lo que se dice.
    await panel('herramientas');
    await press('#guioneroTeleprompterBtn');
    const spoken = await page.locator('#guioneroTeleprompterText').innerText();
    assert.match(spoken, /Hoy te enseño tres trucos/); assert.doesNotMatch(spoken, /B-ROLL/, label + ': las indicaciones no se leen');
    await press('#gtpClose');

    // Un guion del antiguo formato por partes, tal como quedó guardado.
    const OLD = ['SCENE: GANCHO', 'DIALOGUE: Este video cambia todo.', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Lo digo sin salir.', 'ACTION: B-ROLL: la caja se abre.', 'CHARACTER: A CÁMARA', 'DIALOGUE: Ya volví.', 'SCENE: PASO 1', 'DIALOGUE: Abre la caja.'];
    await page.evaluate(async list => {
      const api = window.GuioneroProjectLibraryAPI, snap = api.snapshot(), blocks = list.map(l => ({ type: l.slice(0, l.indexOf(':')), text: l.slice(l.indexOf(':') + 2) }));
      const studio = { ...snap.studio, guionMode: 'youtube', pages: snap.studio.pages.slice(0, 1).map(p => ({ ...p, blocks })) };
      studio.pageIds = studio.pages.map(p => p.id);
      studio.connections = snap.studio.connections.filter(c => c.type !== 'write').concat({ id: 'edge-viejo', type: 'write', fromNode: studio.pages[0].id, fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' });
      await api.saveCloudRecord({ ...snap, id: 'por-partes', title: 'Uno de antes', studio, localState: { ...snap.localState, title: 'Uno de antes', blocks } });
      await api.saveNow(); await api.openProject('por-partes');
    }, OLD);
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Uno de antes' && !window.GuioneroProjectLibraryAPI.isBusy());
    assert.deepEqual(await lines(page), OLD, label + ': el guion por partes conserva todo su texto');
    assert.equal(await page.evaluate(() => 'guionMode' in window.GuioneroStudio.exportState()), false, label + ': y pasa a ser clásico');
    await page.evaluate(() => window.GuioneroSaveProject());
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroStudioBooting !== true && document.querySelectorAll('#script > .script-line').length > 5);
    assert.deepEqual(await lines(page), OLD, label + ': también al volver a abrir');

    // Menú Exportar.
    await panel('', false);
    // En computadora está dentro de Archivo; en el teléfono, en su botón.
    const inBar = await page.locator('#guioneroMenubar').count() > 0, box = inBar ? '.gd-menu' : '#exportMenu';
    const openExport = () => press(inBar ? '[data-menu="Archivo"]' : '#exportBtn'), item = (id, name) => inBar ? page.locator('.gd-menu button', { hasText: new RegExp('^' + name) }) : page.locator(id);
    await openExport();
    const FILE = ['#exportFileBtn', 'Guardar como'], FOUNTAIN = ['#fountainBtn', 'Exportar Fountain'];
    for (const [id, name] of [['#pdfBtn', 'Exportar PDF'], ['#epubBtn', 'Exportar EPUB'], FOUNTAIN, FILE]) assert.ok(await item(id, name).isVisible(), label + ': ' + name);
    assert.ok(await page.locator(box).evaluate(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }), label + ': el menú cabe');
    const [file] = await Promise.all([page.waitForEvent('download'), press(item(...FILE))]);
    assert.match(file.suggestedFilename(), /\.guionero$/);
    assert.equal(await page.locator(box).isVisible(), false, label + ': se cierra al elegir');
    // Fountain: se exporta y, al importarlo, abre un proyecto nuevo sin tocar los demás.
    await openExport();
    const [script] = await Promise.all([page.waitForEvent('download'), press(item(...FOUNTAIN))]);
    assert.match(script.suggestedFilename(), /^Uno-de-antes\.fountain$/);
    const body = fs.readFileSync(await script.path()), known = await page.evaluate(() => window.GuioneroProjectLibraryAPI.projectIds().length);
    await page.setInputFiles('#projectFileInput', { name: 'otro.fountain', mimeType: 'text/plain', buffer: Buffer.from(body.toString('utf8').replace('Uno de antes', 'Traído')) });
    await press(page.getByRole('button', { name: 'Importar y abrir' }));
    await page.waitForFunction(() => document.getElementById('mainTitle').value === 'Traído' && !window.GuioneroProjectLibraryAPI.isBusy());
    assert.deepEqual((await lines(page)).slice(0, 4), ['SCENE: GANCHO', 'ACTION: Este video cambia todo.', 'CHARACTER: VOZ EN OFF', 'DIALOGUE: Lo digo sin salir.'], label + ': guion importado');
    assert.equal(await page.evaluate(() => window.GuioneroProjectLibraryAPI.projectIds().length), known + 1, label + ': los demás siguen');
    assert.equal(await page.locator('#syncBtn, #syncBackdrop').count(), 0, label + ': sin el SYNC antiguo');

    if (touch) {
      await press('#tabPaint');
      await page.locator('#pfGalleryNew').waitFor({ state: 'visible' });
      assert.ok(await page.locator('#pfGalleryNew').evaluate(el => el.getBoundingClientRect().right <= innerWidth), label + ': el botón de nuevo lienzo cabe');
    }
    assert.deepEqual(errors, [], label + ': errores');
    console.log('PASS guion clásico ' + label);
  } finally { clearTimeout(watchdog); await browser.close(); }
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
