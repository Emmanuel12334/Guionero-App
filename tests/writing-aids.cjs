'use strict';
// Ayudas al escribir en Script: personajes sugeridos, INT./EXT., punto automático y duración.
// Corre en escritorio (Chromium), Android (Pixel 7) e iPhone (WebKit).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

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
const PORT = 4181;

async function boot(page, label) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && !!window.GuioneroWritingAids?.showSuggestions && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  const id = 'aids-' + label.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  model.pages = [{ id, created:Date.now(), enabled:true, blocks:[{ type:'SCENE', text:'' }] }];
  model.pageIds = [id];
  model.connections = [{ id:'aids-viewer', type:'write', fromNode:id, fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { [id]:{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  model.scriptHistory = { scenes:[], characters:[] };
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.evaluate(() => window.GuioneroStudio.setScriptHistory?.({ scenes:[], characters:[] }, false));
  await page.locator('#tabScript').click();
  await page.waitForFunction(() => document.querySelector('#script .script-line[data-type="SCENE"]') && document.getElementById('paneScript')?.classList.contains('active'), null, { timeout:10000 });
  return errors;
}

async function state(page) {
  return page.evaluate(() => {
    const root = document.getElementById('script');
    const sel = window.getSelection();
    let block = sel?.rangeCount ? (sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement) : null;
    while (block && block !== root && block.parentElement !== root) block = block.parentElement;
    const popup = document.getElementById('writingAidSuggestions');
    const popupRect = popup && !popup.hidden ? popup.getBoundingClientRect() : null;
    return {
      lines:[...root.children].filter(el => el.classList.contains('script-line')).map(el => [el.dataset.type, el.textContent.replace(/\u00a0/g,' ')]),
      focus:document.activeElement?.id || '',
      caretType:block && block !== root ? block.dataset.type : null,
      caretAtEnd:(() => { if (!sel?.rangeCount || !block || block === root) return false; const r = document.createRange(); r.selectNodeContents(block); r.setEnd(sel.anchorNode, sel.anchorOffset); return r.toString().length === block.textContent.length; })(),
      popup:popup && !popup.hidden ? [...popup.querySelectorAll('[data-aid-index]')].map(b => b.dataset.value.trim()) : null,
      popupInView:popupRect ? popupRect.top >= 0 && popupRect.left >= 0 && popupRect.right <= window.innerWidth + 1 && popupRect.bottom <= window.innerHeight + 1 : null,
      duration:(() => { const bar = document.getElementById('scriptDuration'); if (!bar) return null; const r = bar.getBoundingClientRect(); return { words:Number(bar.dataset.words), seconds:Number(bar.dataset.seconds), text:bar.textContent, visible:r.width > 0 && r.height > 0 }; })()
    };
  });
}

async function chooseTypeOnEmptyLine(page, type) {
  await page.keyboard.press('Enter');
  await page.waitForSelector('#picker.visible [data-pick="' + type + '"]');
  await page.locator('#picker [data-pick="' + type + '"]').click();
  await page.waitForFunction(t => { const s = window.getSelection(); let n = s?.anchorNode; n = n?.nodeType === 1 ? n : n?.parentElement; while (n && n.parentElement && n.parentElement.id !== 'script') n = n.parentElement; return n?.dataset?.type === t; }, type);
}

async function pickSuggestion(page, value, touch) {
  const option = page.locator('#writingAidSuggestions [data-value="' + value + '"]');
  await option.waitFor({ state:'visible' });
  if (touch) await option.tap(); else await option.click();
  await page.waitForTimeout(60);
}

async function run(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const touch = !!options.hasTouch;
  const errors = await boot(page, label);
  try {
    // 1. Personaje, diálogo y acción: el punto aparece solo en diálogo y acción.
    await page.locator('#script .script-line').first().click();
    await page.keyboard.press('Tab');
    await page.locator('#picker [data-pick="CHARACTER"]').click();
    await page.keyboard.type('LUNA');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Hola a todos');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Se levanta y mira la puerta ');
    await page.keyboard.press('Enter');
    await page.keyboard.type('¿Quién anda ahí?');
    await page.keyboard.press('Enter');
    let s = await state(page);
    assert.deepEqual(s.lines, [
      ['CHARACTER','LUNA'],
      ['DIALOGUE','Hola a todos.'],
      ['ACTION','Se levanta y mira la puerta.'],
      ['ACTION','¿Quién anda ahí?'],
      ['ACTION','']
    ], label + ': punto automático en diálogo y acción, nunca en personaje ni repetido');
    assert.equal(s.focus, 'script', label + ': el foco sigue en el guion');
    assert.equal(s.caretType, 'ACTION', label + ': el cursor queda en la línea nueva');

    // 2. Personaje sugerido: al elegir PERSONAJE aparecen los ya usados; tocar uno lo escribe.
    await chooseTypeOnEmptyLine(page, 'CHARACTER');
    s = await state(page);
    assert.deepEqual(s.popup, ['LUNA'], label + ': línea de personaje vacía sugiere los personajes usados');
    await page.keyboard.type('MATEO');
    s = await state(page);
    assert.equal(s.popup, null, label + ': un nombre nuevo no muestra sugerencias');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Soy yo');
    await page.keyboard.press('Enter');
    await chooseTypeOnEmptyLine(page, 'CHARACTER');
    await page.keyboard.type('l');
    s = await state(page);
    assert.deepEqual(s.popup, ['LUNA'], label + ': al escribir "l" se sugiere LUNA');
    assert.equal(s.popupInView, true, label + ': la lista de sugerencias cabe en la pantalla');
    await pickSuggestion(page, 'LUNA', touch);
    s = await state(page);
    assert.deepEqual(s.lines.at(-1), ['CHARACTER','LUNA'], label + ': tocar la sugerencia completa el nombre');
    assert.equal(s.focus, 'script', label + ': tocar la sugerencia no quita el foco del guion');
    assert.equal(s.caretType, 'CHARACTER', label + ': el cursor sigue en el personaje');
    assert.equal(s.caretAtEnd, true, label + ': el cursor queda al final del nombre');
    assert.equal(s.popup, null, label + ': la lista se cierra tras elegir');
    await page.keyboard.press('Enter');
    await page.keyboard.type('Te estaba buscando');
    await page.keyboard.press('Enter');

    // 2b. Cerrar una pregunta sin abrirla ofrece el signo que falta, ya elegido: Enter o un toque lo pone y el cursor sigue al final.
    await page.evaluate(() => window.GuioneroApplyScriptElementType('DIALOGUE'));
    await page.keyboard.type('Le di doble clic. Que hago ahora?');
    s = await state(page);
    assert.equal(s.popup?.length, 1, label + ': se ofrece el signo: ' + JSON.stringify(s.popup));
    if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + '/signo-' + label.replace(/\W+/g, '-') + '.png' });
    if (touch) await page.locator('#writingAidSuggestions [data-aid-index="0"]').tap(); else await page.keyboard.press('Enter');
    s = await state(page);
    assert.deepEqual(s.lines.at(-1), ['DIALOGUE', 'Le di doble clic. ¿Que hago ahora?'], label + ': el signo va después del punto y seguido');
    assert.equal(s.caretAtEnd, true, label + ': el cursor sigue al final');
    assert.equal(s.popup, null, label);
    await page.keyboard.type(' Mira!');
    assert.equal((await state(page)).popup?.length, 1, label + ': también con la exclamación');
    await page.keyboard.type(' ya');
    s = await state(page);
    assert.equal(s.popup, null, label + ': seguir escribiendo lo cierra');
    assert.deepEqual(s.lines.at(-1), ['DIALOGUE', 'Le di doble clic. ¿Que hago ahora? Mira! ya'], label);
    await page.keyboard.press('Enter');

    // 3. Escena: INT./EXT. sugeridos, y luego los lugares ya usados.
    await chooseTypeOnEmptyLine(page, 'SCENE');
    s = await state(page);
    assert.deepEqual(s.popup, ['INT.','EXT.','INT./EXT.'], label + ': escena vacía sugiere INT., EXT. e INT./EXT.');
    await pickSuggestion(page, 'EXT. ', touch);
    s = await state(page);
    assert.deepEqual(s.lines.at(-1), ['SCENE','EXT. '], label + ': elegir EXT. lo escribe');
    assert.equal(s.caretAtEnd, true, label + ': el cursor queda después de EXT.');
    assert.equal(s.focus, 'script');
    await page.keyboard.type('PARQUE - DÍA');
    await page.keyboard.press('Enter');
    s = await state(page);
    assert.deepEqual(s.lines.at(-2), ['SCENE','EXT. PARQUE - DÍA'], label + ': la escena no lleva punto');
    await page.keyboard.type('Llueve');
    await page.keyboard.press('Enter');
    await chooseTypeOnEmptyLine(page, 'SCENE');
    await page.keyboard.type('ex');
    s = await state(page);
    assert.deepEqual(s.popup, ['EXT.','EXT. PARQUE - DÍA'], label + ': al escribir "ex" se sugieren EXT. y la escena ya usada');
    await pickSuggestion(page, 'EXT. PARQUE - DÍA', touch);
    s = await state(page);
    assert.deepEqual(s.lines.at(-1), ['SCENE','EXT. PARQUE - DÍA'], label + ': se puede repetir una escena ya usada');

    if (!touch) {
      // Teclado: flechas y Enter eligen; Escape cierra.
      await page.keyboard.press('Enter');
      await chooseTypeOnEmptyLine(page, 'CHARACTER');
      await page.keyboard.type('m');
      s = await state(page);
      assert.deepEqual(s.popup, ['MATEO'], label + ': "m" sugiere MATEO');
      // El primero ya sale elegido: basta Enter.
      const chosen = () => page.evaluate(() => document.querySelector('#writingAidSuggestions .active')?.dataset.value || '');
      assert.equal(await chosen(), 'MATEO', label + ': el primero ya está elegido');
      await page.keyboard.type('ate');
      await page.keyboard.press('Backspace');
      assert.equal(await chosen(), '', label + ': al borrar no se elige solo, para poder escribir un nombre más corto');
      await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
      await page.keyboard.type('m');
      await page.keyboard.press('Enter');
      s = await state(page);
      assert.deepEqual(s.lines.at(-1), ['CHARACTER','MATEO'], label + ': Enter elige la sugerencia');
      assert.equal(s.caretType, 'CHARACTER', label + ': Enter al elegir no crea otra línea');
      await page.keyboard.press('Enter');
      s = await state(page);
      assert.equal(s.caretType, 'DIALOGUE', label + ': el siguiente Enter pasa al diálogo');
      await page.keyboard.type('Ya voy');
      await page.keyboard.press('Enter');
      const beforeUndo = await state(page);
      assert.deepEqual(beforeUndo.lines.slice(-2), [['DIALOGUE','Ya voy.'],['ACTION','']], label + ': punto antes de deshacer');
      await page.keyboard.press('Control+Z');
      await page.waitForTimeout(80);
      s = await state(page);
      assert.equal(s.lines.length, beforeUndo.lines.length - 1, label + ': Deshacer quita el salto de línea: ' + JSON.stringify(s.lines.slice(-2)));
      assert.equal(s.lines.filter(l => /^Ya voy\.?$/.test(l[1])).length, 1, label + ': Deshacer no duplica el diálogo: ' + JSON.stringify(s.lines.slice(-2)));
      await page.keyboard.press('Control+Shift+Z');
      await page.waitForTimeout(80);
      s = await state(page);
      assert.equal(s.lines.length, beforeUndo.lines.length, label + ': Rehacer devuelve la línea: ' + JSON.stringify(s.lines.slice(-2)));
    }

    // 4. Android (teclado táctil): el salto llega como beforeinput, sin tecla Enter.
    const androidPath = await page.evaluate(async () => {
      const root = document.getElementById('script');
      const line = [...root.children].filter(el => el.classList.contains('script-line')).at(-1);
      line.dataset.type = 'DIALOGUE';
      line.textContent = 'Sin punto todavía';
      const range = document.createRange(); range.selectNodeContents(line); range.collapse(false);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range); root.focus();
      const ev = new InputEvent('beforeinput', { inputType:'insertParagraph', bubbles:true, cancelable:true });
      root.dispatchEvent(ev);
      if (!ev.defaultPrevented) document.execCommand('insertParagraph', false, null);
      await new Promise(r => setTimeout(r, 120));
      return { text:line.textContent, next:line.nextElementSibling?.dataset.type || null };
    });
    assert.equal(androidPath.text, 'Sin punto todavía.', label + ': teclado táctil también pone el punto');

    // 5. Duración estimada visible y basada en las palabras de los diálogos.
    s = await state(page);
    const spoken = s.lines.filter(l => l[0] === 'DIALOGUE').map(l => l[1]).join(' ').match(/[\p{L}\p{N}]+/gu)?.length || 0;
    assert.equal(s.duration?.visible, true, label + ': la duración estimada se ve');
    assert.equal(s.duration.words, spoken, label + ': la duración cuenta solo las palabras de los diálogos');
    assert.match(s.duration.text, /Duración estimada: 0:0\d/, label + ': formato de duración');
    await page.evaluate(() => {
      const root = document.getElementById('script');
      const p = document.createElement('p'); p.className = 'script-line'; p.dataset.type = 'DIALOGUE';
      p.textContent = Array.from({ length:300 }, (_, i) => 'palabra' + i).join(' ') + ' [pausa] (risas)';
      root.appendChild(p);
    });
    await page.waitForTimeout(120);
    s = await state(page);
    assert.equal(s.duration.words, spoken + 300, label + ': las notas entre corchetes y paréntesis no cuentan');
    assert.match(s.duration.text, /Duración estimada: 2:0\d/, label + ': 300 palabras son unos dos minutos');

    // 6. Se guarda: el punto puesto sigue ahí al volver a abrir.
    await page.evaluate(() => { window.GuioneroSaveScriptState?.(); return window.GuioneroStudio?.flushPersistence?.(); });
    await page.waitForTimeout(450);
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!document.querySelector('#script .script-line'), null, { timeout:20000 });
    await page.waitForTimeout(500);
    s = await state(page);
    assert.ok(s.lines.some(l => l[0] === 'DIALOGUE' && l[1] === 'Hola a todos.'), label + ': el punto se guarda');
    assert.ok(s.lines.some(l => l[0] === 'DIALOGUE' && l[1] === 'Sin punto todavía.'), label + ': el punto del teclado táctil se guarda');
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS writing aids ' + label);
  } finally {
    await context.close();
  }
}

// Menús en líneas vacías y elegir INT./EXT. con el dedo (lo que Enma vio en su iPhone).
// Mayúscula inicial (2026-12-27): la primera letra escrita en acción, diálogo y parentética.
async function runCapitals(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const errors = await boot(page, label + ' mayusculas');
  const last = async () => (await state(page)).lines.at(-1);
  try {
    await page.locator('#script .script-line').first().click();
    await page.keyboard.press('Tab');
    await page.locator('#picker [data-pick="ACTION"]').click();
    await page.keyboard.type('v');
    assert.deepEqual(await last(), ['ACTION','V'], label + ': la mayúscula sale con la primera letra');
    assert.equal((await state(page)).caretAtEnd, true, label + ': el cursor sigue detrás de la letra');
    await page.keyboard.type('olteo a la cámara. y Sigo');
    assert.deepEqual(await last(), ['ACTION','Volteo a la cámara. y Sigo'], label + ': las demás letras quedan como se escriben');
    await page.keyboard.press('Enter');
    await chooseTypeOnEmptyLine(page, 'CHARACTER');
    await page.keyboard.type('jeff');
    assert.deepEqual(await last(), ['CHARACTER','jeff'], label + ': los nombres no se tocan (la hoja ya los muestra en mayúsculas)');
    await page.keyboard.press('Enter');
    await page.keyboard.type('¿él viene?');
    assert.deepEqual(await last(), ['DIALOGUE','¿Él viene?'], label + ': se salta el signo de apertura y respeta la tilde');
    await page.keyboard.press('Enter');
    await chooseTypeOnEmptyLine(page, 'PARENTHETICAL');
    await page.keyboard.type('nervioso');
    assert.match((await last())[1], /^\(?Nervioso\)?$/, label + ': también en la parentética');
    await page.keyboard.press('Enter');
    await page.keyboard.type('3 amigos');
    assert.match((await last())[1], /^3 amigos/, label + ': si empieza con un número no se cambia nada');
    await page.keyboard.press('Enter');
    // Una palabra entera de una vez (sugerencia del teclado o dictado).
    await page.keyboard.insertText('mañana vuelvo ');
    assert.match((await last())[1], /^Mañana vuelvo/, label + ': una palabra puesta por el teclado también');
    // Seguir escribiendo en medio no cambia el principio de una línea que ya estaba en minúscula.
    await page.evaluate(() => {
      const l = [...document.querySelectorAll('#script .script-line')].at(-1); l.textContent = 'texto viejo';
      const r = document.createRange(); r.setStart(l.firstChild, 5); r.collapse(true); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
    });
    await page.keyboard.type(' muy');
    assert.equal((await last())[1], 'texto muy viejo', label + ': lo que ya estaba escrito no se toca');
    if (browser.browserType().name() === 'chromium') {
      // Teclado de Android: la palabra se forma y al terminarla lleva su mayúscula.
      await page.keyboard.press('End'); await page.keyboard.press('Enter');
      const cdp = await context.newCDPSession(page);
      for (const t of ['l', 'lu', 'luz']) await cdp.send('Input.imeSetComposition', { text:t, selectionStart:t.length, selectionEnd:t.length });
      await cdp.send('Input.insertText', { text:'luz' });
      await page.keyboard.type(' tenue');
      assert.equal((await last())[1], 'Luz tenue', label + ': mayúscula al terminar la palabra en Android');
    }
    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label + ' mayúscula inicial');
  } finally { await context.close(); }
}

async function runMenus(browser, options, label) {
  const context = await browser.newContext({ ...options });
  const page = await context.newPage();
  const touch = !!options.hasTouch;
  const errors = await boot(page, label + ' menus');
  const pickerVisible = () => page.evaluate(() => document.getElementById('picker')?.classList.contains('visible') || false);
  try {
    // A. Escena vacía con INT./EXT. a la vista: Enter cierra la lista, deja la línea vacía y pasa a otra.
    await page.locator('#script .script-line').first().click();
    await page.keyboard.press('Tab');
    await page.locator('#picker [data-pick="SCENE"]').click();
    let s = await state(page);
    assert.deepEqual(s.popup, ['INT.','EXT.','INT./EXT.'], label + ': la escena vacía muestra INT./EXT.');
    await page.keyboard.press('Enter');
    s = await state(page);
    assert.equal(s.popup, null, label + ': Enter sin elegir cierra la lista de escena');
    assert.equal(await pickerVisible(), false, label + ': Enter sin elegir no abre el menú de tipos');
    assert.deepEqual(s.lines, [['SCENE',''],['ACTION','']], label + ': la escena queda vacía y se pasa a una línea nueva');
    assert.equal(s.caretType, 'ACTION', label + ': el cursor queda en la línea nueva');
    assert.equal(s.focus, 'script');

    // B. En la línea nueva, Enter abre el menú de tipos; otro Enter lo cierra y pasa a otra línea.
    await page.keyboard.press('Enter');
    assert.equal(await pickerVisible(), true, label + ': Enter en línea vacía abre el menú de tipos');
    await page.keyboard.press('Enter');
    s = await state(page);
    assert.equal(await pickerVisible(), false, label + ': segundo Enter cierra el menú de tipos');
    assert.deepEqual(s.lines, [['SCENE',''],['ACTION',''],['ACTION','']], label + ': la línea queda vacía y se pasa a otra');
    assert.equal(s.focus, 'script');
    await page.keyboard.press('Enter');
    assert.equal(await pickerVisible(), true, label + ': en la línea nueva Enter vuelve a abrir el menú');
    await page.keyboard.press('Escape');

    // C. Elegir INT. en una escena con otra línea vacía debajo: queda escrito y se sigue escribiendo al lado.
    await page.locator('#script .script-line').nth(1).click();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#picker.visible [data-pick="SCENE"]');
    await page.locator('#picker [data-pick="SCENE"]').click();
    await pickSuggestion(page, 'INT. ', touch);
    s = await state(page);
    assert.deepEqual(s.lines[1], ['SCENE','INT. '], label + ': INT. queda escrito en la escena');
    assert.equal(s.caretType, 'SCENE', label + ': el cursor sigue en la escena');
    assert.equal(s.caretAtEnd, true, label + ': el cursor queda después de INT.');
    assert.equal(s.focus, 'script', label + ': el teclado sigue en el guion');
    await page.keyboard.type('SALA - NOCHE');
    s = await state(page);
    assert.deepEqual(s.lines, [['SCENE',''],['SCENE','INT. SALA - NOCHE'],['ACTION','']], label + ': lo escrito va al lado de INT. y no en otra línea');

    // D. Con lugares ya usados, la lista vuelve a salir tras elegir INT.; el mismo toque no elige otro.
    await page.locator('#script .script-line').nth(2).click();
    await page.keyboard.press('Enter');
    await page.waitForSelector('#picker.visible [data-pick="SCENE"]');
    await page.locator('#picker [data-pick="SCENE"]').click();
    await pickSuggestion(page, 'INT. ', touch);
    await page.waitForTimeout(250);
    s = await state(page);
    assert.deepEqual(s.lines[2], ['SCENE','INT. '], label + ': el toque en INT. no elige también el lugar que aparece debajo');
    assert.deepEqual(s.popup, ['INT. SALA - NOCHE'], label + ': tras INT. se ofrecen los lugares ya usados');
    await page.keyboard.type('COCINA');
    s = await state(page);
    assert.deepEqual(s.lines[2], ['SCENE','INT. COCINA'], label + ': se puede escribir otro lugar al lado');
    assert.equal(s.popup, null, label + ': un lugar nuevo cierra la lista');

    // E. Enter con la lista abierta en una escena con texto: se cierra y pasa a acción.
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    s = await state(page);
    assert.deepEqual(s.popup, ['INT. SALA - NOCHE'], label + ': al borrar vuelve la sugerencia');
    await page.keyboard.press('Enter');
    s = await state(page);
    assert.equal(s.popup, null, label + ': Enter sin elegir cierra la lista');
    assert.equal(s.lines[2][0], 'SCENE');
    assert.ok(/^INT\.\s?$/.test(s.lines[2][1]), label + ': la escena conserva lo escrito: ' + JSON.stringify(s.lines[2]));
    assert.deepEqual(s.lines[3], ['ACTION',''], label + ': se pasa a una acción nueva');
    assert.equal(s.caretType, 'ACTION');

    // F. Teclado táctil de Android: el salto llega como beforeinput.
    const android = await page.evaluate(async () => {
      const root = document.getElementById('script');
      const fire = () => { const ev = new InputEvent('beforeinput', { inputType:'insertParagraph', bubbles:true, cancelable:true }); root.dispatchEvent(ev); return ev.defaultPrevented; };
      const count = () => [...root.children].filter(el => el.classList.contains('script-line')).length;
      const picker = () => document.getElementById('picker').classList.contains('visible');
      const before = count();
      fire(); await new Promise(r => setTimeout(r, 60));
      const opened = picker();
      fire(); await new Promise(r => setTimeout(r, 60));
      return { opened, closed:!picker(), added:count() - before };
    });
    assert.deepEqual(android, { opened:true, closed:true, added:1 }, label + ': en Android también se abre el menú y el segundo Enter pasa de línea');

    // G. Se guarda tal cual.
    await page.evaluate(() => { window.GuioneroSaveScriptState?.(); return window.GuioneroStudio?.flushPersistence?.(); });
    await page.waitForTimeout(450);
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && !!document.querySelector('#script .script-line'), null, { timeout:20000 });
    await page.waitForTimeout(500);
    s = await state(page);
    assert.deepEqual(s.lines[1], ['SCENE','INT. SALA - NOCHE'], label + ': la escena elegida se guarda');
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    console.log('PASS writing aids menus ' + label);
  } finally {
    await context.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  const chrome = await chromium.launch({ headless:true, args:['--no-sandbox'] });
  let safari = null;
  let failed = false;
  try {
    for (const [browserName, options, label] of [
      ['chrome', { viewport:{ width:1440, height:1000 }, deviceScaleFactor:1 }, 'Desktop Chromium'],
      ['chrome', devices['Pixel 7'], 'Android Pixel 7'],
      ['webkit', devices['iPhone 13'], 'iPhone 13 WebKit']
    ]) {
      if (browserName === 'webkit' && !safari) safari = await webkit.launch({ headless:true });
      try { await run(browserName === 'webkit' ? safari : chrome, options, label); }
      catch (error) { failed = true; console.error('FAIL ' + label + ':', error.message); }
      try { await runMenus(browserName === 'webkit' ? safari : chrome, options, label); }
      catch (error) { failed = true; console.error('FAIL menus ' + label + ':', error.message); }
      try { await runCapitals(browserName === 'webkit' ? safari : chrome, options, label); }
      catch (error) { failed = true; console.error('FAIL mayúsculas ' + label + ':', error.message); }
    }
  } finally {
    if (safari) await safari.close();
    await chrome.close();
    await new Promise(resolve => server.close(resolve));
  }
  if (failed) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
