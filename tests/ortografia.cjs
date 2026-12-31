'use strict';
/* Corrector (guionero-ortografia.js): reglas sin navegador y uso en computadora, Android e iPhone.
   - Marca en todo el guion sin tener que tocar cada línea; acepta inglés, nombres, risas y letras alargadas.
   - Al tocar una palabra: corregir (y deshacer) u omitir. Lo omitido se recuerda y se puede volver a marcar. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const O = require('../guionero-ortografia.js');

const root = path.resolve(__dirname, '..');
const open = f => { const b = fs.readFileSync(path.join(root, 'ortografia', f)); return O.openDict(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const engine = O.create({ es: open('es.bin'), en: open('en.bin'), vos: open('vos.bin') }, { ...O.readLists(fs.readFileSync(path.join(root, 'ortografia/frecuentes.txt'), 'utf8')), others: O.readOthers(fs.readFileSync(path.join(root, 'ortografia/otros.txt'), 'utf8')), tildes: require('../guionero-tildes.js') });
const wrong = (text, env) => engine.mistakes(text, env).map(t => t.raw);
const best = text => { const list = O.words(text), t = engine.mistakes(text)[0]; return engine.suggest(list.find(x => x.start === t.start), list)[0]; };

for (const fine of ['Hola a todos, bienvenidos a mi canal. ¿Cómo están?', 'Suscríbete y dale like, vámonos, gatito, permíteme, mantenlo, voy a hablarlo', "This is my new video, don't skip it, it's awesome", 'Hice un challenge con mi crush y fue random, bro', 'jajajaja nooo holaaa ashhh', 'le doy una bofetada a Jeff.', 'Sígueme en @enma_12, https://x.com/a.b y #shrts2', 'La NASA y el DNI', 'El colmado, la guagua y qué chepa', 'Vos hablame claro'])
  assert.deepEqual(wrong(fine, { vos: /\bvos\b/i.test(fine) }), [], 'no se marca: ' + fine);
assert.deepEqual(wrong('Hola, tode linto'), ['tode', 'linto']);
assert.deepEqual(wrong('la habitacion esta aqui, tambien'), ['habitacion', 'aqui', 'tambien'], 'sin tilde');
assert.deepEqual(wrong('la precision de la cámara nueva'), ['precision'], 'en una línea en español le falta la tilde');
assert.deepEqual(wrong('with the precision of a machine'), [], 'en una línea en inglés está bien');
assert.deepEqual(wrong('hablame claro'), ['hablame']);
assert.deepEqual(wrong('ashh owo', { ignored: new Set(['ashh', 'owo']) }), [], 'lo omitido no se marca');
for (const [text, fix] of [['tode', 'todo'], ['habitacion', 'habitación'], ['Tambien', 'También'], ['HABITACION', 'HABITACIÓN'], ['porfavor', 'por favor'], ['osea', 'o sea'], ['nesesito', 'necesito'], ['grabasion', 'grabación'], ['I beleive in you', 'believe'], ['estava', 'estaba']]) assert.equal(best(text), fix, text);
// Tildes que dependen de la frase: con la duda, nada.
const accents = text => { const list = O.words(text); return list.map(t => engine.problem(t, list, {})?.fix && t.word + '→' + engine.problem(t, list, {}).fix).filter(Boolean); };
for (const [text, want] of [
  ['No se que hacer, pero tu sabes.', ['se→sé', 'que→qué', 'tu→tú']], ['La casa esta muy lejos.', ['esta→está']], ['A mi me gusta mas el cafe.', ['mi→mí', 'mas→más']], ['Ella hablo con el.', ['hablo→habló', 'el→él']],
  ['Se me cayo el libro.', ['cayo→cayó']], ['Como estas, Jeff?', ['Como→cómo', 'estas→estás']], ['Dime donde estas.', ['donde→dónde', 'estas→estás']], ['El publico se rio.', ['publico→público', 'rio→rió']], ['Porque te vas?', ['Porque→por qué']], ['Ayer hable con mi papa.', ['hable→hablé', 'papa→papá']]
]) assert.deepEqual(accents(text), want, text);
for (const fine of ['Tu casa es bonita, pero esta silla no.', 'Si vienes mañana, te espero.', 'Creo que el perro se comió mi té.', 'Quiero que hable con el director.', 'Yo te quiero más que a nadie.', 'Como te dije, no hay problema.', 'Cuando llegues, me llamas.', 'Porque no quiero.', 'Me llamo Jeff y paso por aquí.', 'Esta noche hablo con ella.', 'The version you made is not mine, el de ayer.']) assert.deepEqual(accents(fine), [], 'está bien: ' + fine);
// Palabras a medias, y otros idiomas.
assert.deepEqual(wrong('Así qu en serio, no me gusta'), ['qu']); assert.equal(best('Así qu en serio'), 'que'); assert.equal(best('q haces'), 'que'); assert.equal(best('aki estoy'), 'aquí');
for (const fine of ['Dale like a mi new video about Blender, it is awesome', 'Quiero full version de eso', 'Hoy hice un speedrun con el setup nuevo', 'merci beaucoup, mon ami', 'muito obrigado', 'arigato sensei', 'Ich liebe dich', 'She said hola, amigo, cómo estás', 'una remezcla rapidísima de la carátula', 'Hoy vi a Xiomarita en Villa Mella']) assert.deepEqual(wrong(fine), [], 'no se marca: ' + fine);
assert.deepEqual(wrong('Its realy good, I recieve it'), ['realy', 'recieve'], 'el inglés mal escrito, sí');
console.log('PASS reglas del corrector');

const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8' };
const server = http.createServer((req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname), file = path.resolve(root, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => err ? res.writeHead(404).end('Not found') : res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(data));
});
const PORT = 4239;
const marked = page => page.evaluate(() => window.GuioneroOrtografia.marked());
const calm = page => page.waitForFunction(() => window.GuioneroOrtografia?.active() && !window.GuioneroOrtografia.busy(), null, { timeout: 20000 });

async function run(type, options, label) {
  const browser = await type.launch();
  try {
    const context = await browser.newContext({ locale: 'es-DO', ...options }), page = await context.newPage(), touch = !!options.hasTouch, errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const press = (x, y) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
    await page.goto('http://127.0.0.1:' + PORT + '/');
    await page.waitForFunction(() => window.GuioneroStudio && !document.getElementById('guioneroSplash') && window.GuioneroStudioBooting !== true);
    // Un guion largo ya escrito, con faltas lejos de lo que se ve.
    await page.evaluate(() => {
      const model = window.GuioneroStudio.exportState(), blocks = [['SCENE', 'INT. HABITACION - DIA'], ['CHARACTER', 'YEFRI'], ['DIALOGUE', 'ashh, tode está aquí con mi friend.'], ['CHARACTER', 'ENMA'], ['DIALOGUE', 'yefri, eso no es verdad.']];
      for (let i = 0; i < 60; i++) blocks.push(['ACTION', 'Una línea bien escrita número ' + i + '.']);
      blocks.push(['ACTION', 'La camara se cae al final.']);
      model.pages[0].blocks = blocks.map(([type, text]) => ({ type, text })); window.GuioneroStudio.importState(model, { notifyCloud: false });
    });
    await calm(page);
    assert.deepEqual(await marked(page), ['ashh', 'tode', 'camara'], label + ': marca todo el guion, sin tocarlo, y deja en paz el inglés, las escenas y los nombres del guion');

    const spot = word => page.evaluate(word => {
      const line = [...document.querySelectorAll('#script .script-line')].find(l => l.textContent.includes(word)); line.scrollIntoView({ block: 'center' });
      const node = document.createTreeWalker(line, NodeFilter.SHOW_TEXT).nextNode(), at = node.nodeValue.indexOf(word), r = document.createRange(); r.setStart(node, at); r.setEnd(node, at + word.length);
      const b = r.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, left: b.left, top: b.top, width: b.width, height: b.height };
    }, word);
    const popup = page.locator('#guioneroSpellPopup');
    // Se ve el subrayado rojo debajo de la palabra.
    let at = await spot('tode'); await page.waitForTimeout(250); at = await spot('tode');
    const shot = await page.screenshot({ clip: { x: at.left, y: at.top, width: at.width, height: at.height + 6 } });
    const reds = await page.evaluate(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] > 170 && d[k + 1] < 130 && d[k + 2] < 130) n++; return n; }, shot.toString('base64'));
    assert.ok(reds > 10, label + ': el subrayado se ve (' + reds + ')');
    if (process.env.CAPTURAS) fs.writeFileSync(path.join(process.env.CAPTURAS, 'orto-palabra-' + label.replace(/\W/g, '') + '.png'), shot);

    // Corregir tocando, y deshacer.
    await press(at.x, at.y); await popup.waitFor({ state: 'visible' });
    const box = await popup.boundingBox(), vp = page.viewportSize();
    assert.ok(box.x >= 0 && box.x + box.width <= vp.width && box.y >= 0 && box.y + box.height <= vp.height, label + ': las sugerencias caben en la pantalla');
    assert.ok(box.y + box.height <= at.top + 1 || box.y >= at.top + at.height, label + ': no tapan la palabra');
    if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, 'orto-' + label.replace(/\W/g, '') + '.png') });
    assert.equal(await popup.locator('.gsp-fix').first().textContent(), 'todo', label);
    const tap = l => touch ? l.tap() : l.click();
    await tap(popup.locator('.gsp-fix').first());
    await page.waitForFunction(() => document.querySelectorAll('#script .script-line')[2].textContent === 'ashh, todo está aquí con mi friend.');
    await calm(page); assert.deepEqual(await marked(page), ['ashh', 'camara'], label + ': corregida');
    await page.evaluate(() => window.GuioneroScriptUndo.undo());
    assert.match(await page.evaluate(() => document.querySelectorAll('#script .script-line')[2].textContent), /tode/, label + ': se puede deshacer');
    await calm(page); assert.deepEqual(await marked(page), ['ashh', 'tode', 'camara'], label);

    // Omitir: deja de marcarse en todo el guion y se recuerda.
    at = await spot('ashh'); await page.waitForTimeout(150); at = await spot('ashh');
    await press(at.x, at.y); await popup.waitFor({ state: 'visible' }); await tap(popup.locator('.gsp-skip'));
    await calm(page); assert.deepEqual(await marked(page), ['tode', 'camara'], label + ': omitida');
    assert.equal(await popup.isVisible(), false);

    // Mientras se escribe una palabra no se marca; al terminarla, sí.
    await page.evaluate(() => { const l = [...document.querySelectorAll('#script .script-line')].at(-1); l.scrollIntoView({ block: 'center' }); document.getElementById('script').focus(); const r = document.createRange(); r.selectNodeContents(l); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); });
    await page.keyboard.type(' otra grabasion', { delay: 15 }); await calm(page);
    assert.deepEqual(await marked(page), ['tode', 'camara'], label + ': la que se está escribiendo no');
    await page.keyboard.type(' ', { delay: 15 }); await page.waitForTimeout(150); await calm(page);
    assert.deepEqual(await marked(page), ['tode', 'camara', 'grabasion'], label + ': al terminarla sí');

    // La tilde que depende de la frase sale al cerrarla con una coma o un punto, y «Omitir» vale para esas palabras juntas.
    await page.keyboard.type('y no se', { delay: 15 }); await page.waitForTimeout(150); await calm(page);
    assert.deepEqual(await marked(page), ['tode', 'camara', 'grabasion'], label + ': todavía no se sabe');
    await page.keyboard.type(', de verdad', { delay: 15 }); await page.waitForTimeout(150); await calm(page);
    assert.deepEqual(await marked(page), ['tode', 'camara', 'grabasion', 'se'], label + ': al cerrar la frase, sí');
    at = await spot('se, de'); at.x = at.left + 4; await press(at.x, at.y); await popup.waitFor({ state: 'visible' });
    assert.deepEqual(await popup.locator('.gsp-fix').allTextContents(), ['sé'], label); assert.ok(await popup.locator('.gsp-why').isVisible());
    if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, 'orto-tilde-' + label.replace(/\W/g, '') + '.png') });
    await tap(popup.locator('.gsp-skip')); await calm(page); assert.deepEqual(await marked(page), ['tode', 'camara', 'grabasion'], label + ': omitida');
    assert.ok(await page.evaluate(() => window.GuioneroOrtografia.omitted().includes('no se')), label + ': se omite «no se», no «se» en todas partes');
    // En papel y en PDF no sale ninguna marca.
    await page.emulateMedia({ media: 'print' });
    const inks = await page.evaluate(() => ['guionero-ortografia', 'guionero-tildes'].map(n => getComputedStyle(document.querySelector('#script .script-line'), '::highlight(' + n + ')').textDecorationLine));
    assert.ok(inks.every(v => v === 'none'), label + ': al imprimir no hay marcas ' + inks); await page.emulateMedia({ media: null });

    // Al volver a abrir sigue omitida, y en Configuración se puede volver a marcar.
    await page.evaluate(() => window.GuioneroSaveProject()); await page.reload();
    await page.waitForFunction(() => !document.getElementById('guioneroSplash')); await calm(page);
    assert.deepEqual(await marked(page), ['tode', 'camara', 'grabasion'], label + ': recuerda lo omitido');
    await page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
    await page.locator('#guioneroOmittedWords summary').scrollIntoViewIfNeeded(); await tap(page.locator('#guioneroOmittedWords summary'));
    if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, 'orto-config-' + label.replace(/\W/g, '') + '.png') });
    await tap(page.locator('#guioneroOmittedWords button', { hasText: 'ashh' }));
    await calm(page); assert.deepEqual(await marked(page), ['ashh', 'tode', 'camara', 'grabasion'], label + ': se vuelve a marcar');
    await tap(page.locator('#prefSpellcheck')); assert.deepEqual(await marked(page), [], label + ': apagado');
    assert.deepEqual(errors, [], label + ': sin errores');
    console.log('PASS corrector ' + label);
  } finally { await browser.close(); }
}
(async () => {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const phone = n => { const { defaultBrowserType, ...o } = devices[n]; return o; };
  try {
    await run(chromium, { viewport: { width: 1280, height: 800 } }, 'Escritorio');
    await run(chromium, phone('Pixel 7'), 'Android');
    await run(webkit, phone('iPhone 13'), 'iPhone 13');
  } finally { server.close(); }
})().catch(e => { console.error(e); process.exit(1); });
