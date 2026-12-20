'use strict';
// Hoja de guion estándar: en la computadora y en el PDF, Guionero reparte el guion como una
// página de guion de verdad (la página modelo de Diane y Rufo):
//   - acción y escena de 60 letras por línea; diálogo de 35 letras, 10 letras más adentro;
//   - paréntesis 15 letras más adentro; el nombre del personaje siempre en la misma columna,
//     20 letras más adentro, sin centrar;
//   - una línea entera en blanco entre las partes, ninguna entre nombre, paréntesis y diálogo,
//     y dos antes de cada escena.
// En el teléfono (Android e iPhone) la letra es más grande y las columnas son proporcionales:
//   diálogo al 15 % y 70 % de ancho, paréntesis al 25 %, nombre al 35 %, una línea entre partes.
// Hojas separadas: ninguna línea queda cortada por el cambio de hoja ni en sus márgenes, el
// nombre baja con su diálogo y un diálogo que sigue en la hoja siguiente lleva (MORE) y
// NOMBRE (CONT'D). El número de página va arriba a la derecha.
// Corre en escritorio (Chromium y WebKit), Android (Pixel 7, Chromium) e iPhone 13 (WebKit).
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
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end('Forbidden'); return; }
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control':'no-store' });
    res.end(data);
  });
});
const PORT = 4193;
const SHOTS = path.join(root, 'test-results', 'script-page');
const DESKTOP_ONLY = process.argv.includes('--desktop-only');
const shotName = label => label.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.png';
async function shot(page, label) {
  fs.mkdirSync(SHOTS, { recursive:true });
  await page.locator('#paper').screenshot({ path:path.join(SHOTS, shotName(label)) }).catch(() => {});
}
const URL_ROOT = 'http://127.0.0.1:' + PORT + '/';

const LONG = 'a'.repeat(100); // sin espacios: la línea se corta justo donde ya no cabe otra letra
const BLOCKS = [
  { type:'CHARACTER', text:'DIANE' },
  { type:'DIALOGUE', text:'Yo, Rufo, creo que... te quiero.' },
  { type:'ACTION', text:'Rufo se acerca, la mira emotivamente y la besa.' },
  { type:'CHARACTER', text:'RUFO' },
  { type:'DIALOGUE', text:'Cariño...' },
  { type:'TRANSITION', text:'FUNDE A:' },
  { type:'SCENE', text:'EXT. TERRAZA CASA DE RUFO - DÍA' },
  { type:'ACTION', text:'Diane, sentada en la terraza y vistiendo únicamente una camisa de Rufo, mira soñadora el paisaje urbano.' },
  { type:'CHARACTER', text:'RUFO (OFF)' },
  { type:'DIALOGUE', text:'¡¿Cariño?! ¡El desayuno!' },
  { type:'ACTION', text:'Diane mira su servilleta de papel.' },
  { type:'CHARACTER', text:'DIANE' },
  { type:'PARENTHETICAL', text:'(casi llorando)' },
  { type:'DIALOGUE', text:'Me encantaría decirte que sí, pero todavía... no puedo. Yo, yo...' },
  { type:'ACTION', text:LONG },
  { type:'CHARACTER', text:'RUFO' },
  { type:'PARENTHETICAL', text:'(' + 'b'.repeat(60) + ')' },
  { type:'DIALOGUE', text:LONG }
];

// Un guion de varias hojas: muchas acciones y un personaje que canta muchos párrafos seguidos.
const LONG_SCRIPT = [{ type:'SCENE', text:'INT. ESTUDIO - NOCHE' }];
for (let i = 1; i <= 44; i++) LONG_SCRIPT.push({ type:'ACTION', text:'Acción número ' + i + ' del guion largo.' });
LONG_SCRIPT.push({ type:'CHARACTER', text:'ENMA' });
for (let i = 1; i <= 40; i++) LONG_SCRIPT.push({ type:'DIALOGUE', text:'Verso ' + i + ' de la canción que no termina nunca.' });
LONG_SCRIPT.push({ type:'ACTION', text:'Paro de cantar y se para la música.' });
for (let i = 1; i <= 12; i++) {
  LONG_SCRIPT.push({ type:'CHARACTER', text:i % 2 ? 'RUFO' : 'DIANE' });
  LONG_SCRIPT.push({ type:'PARENTHETICAL', text:'(serio)' });
  LONG_SCRIPT.push({ type:'DIALOGUE', text:'Respuesta ' + i + ' que ocupa un par de líneas para probar los cambios de hoja.' });
  LONG_SCRIPT.push({ type:'ACTION', text:'Pausa ' + i + '.' });
  LONG_SCRIPT.push({ type:'SCENE', text:'EXT. CALLE ' + i + ' - DÍA' });
}

// Ninguna línea cortada por el cambio de hoja ni dentro de sus márgenes.
function checkPages(m, label) {
  const H = m.pageHeight, L = m.lines;
  assert.ok(H > 300 && m.gap > 0 && m.pageTop > 0, label + ': la hoja tiene medidas de página ' + JSON.stringify({ H, gap:m.gap, top:m.pageTop }));
  let pages = 0;
  const bandOf = y => Math.floor((y - m.paperTop) / H);
  for (const l of L) {
    const band = bandOf(l.top), y = l.top - m.paperTop, yEnd = l.bottom - m.paperTop;
    pages = Math.max(pages, band + 1);
    assert.ok(yEnd <= (band + 1) * H - m.gap - m.pageBottom + 1.5, label + ': la línea «' + l.text.slice(0, 30) + '» no debe entrar en el margen de abajo ni en el cambio de hoja (' + yEnd.toFixed(1) + ' > ' + ((band + 1) * H - m.gap - m.pageBottom) + ')');
    if (band > 0) assert.ok(y >= band * H + m.pageTop - 1.5, label + ': la línea «' + l.text.slice(0, 30) + '» no debe entrar en el margen de arriba de la hoja ' + (band + 1));
  }
  assert.ok(pages >= 3, label + ': el guion largo ocupa varias hojas, ocupa ' + pages);
  // El nombre nunca se queda solo al final de una hoja.
  for (let i = 0; i + 1 < L.length; i++) {
    if (L[i].type === 'CHARACTER' || L[i].type === 'SCENE') assert.equal(bandOf(L[i + 1].top), bandOf(L[i].top), label + ': ' + L[i].type + ' «' + L[i].text + '» baja con lo que le sigue');
  }
  // (MORE) al final de una hoja y ENMA (CONT'D) arriba de la siguiente, cuando el canto sigue.
  const more = m.labels.filter(x => x.text === '(MORE)'), cont = m.labels.filter(x => /^ENMA \(CONT'D\)$/.test(x.text));
  assert.ok(more.length >= 1 && cont.length >= 1, label + ': el canto de ENMA sigue en otra hoja con (MORE) y ENMA (CONT\'D) ' + JSON.stringify(m.labels));
  const mo = more[0], co = cont[0];
  assert.equal(bandOf(co.top), bandOf(mo.top) + 1, label + ': (CONT\'D) va en la hoja siguiente a (MORE)');
  near(co.top - m.paperTop, bandOf(co.top) * H + m.pageTop, 2, label + ': ENMA (CONT\'D) va arriba de la hoja');
  const nextLine = L.find(l => l.top > co.top);
  assert.equal(nextLine.type, 'DIALOGUE', label + ': debajo de ENMA (CONT\'D) sigue el diálogo');
  near(nextLine.top, co.bottom, 3, label + ': el diálogo empieza justo debajo de ENMA (CONT\'D)');
  const lastBefore = L.filter(l => l.bottom <= mo.top + 1).pop();
  assert.equal(lastBefore.type, 'DIALOGUE', label + ': (MORE) va debajo del último verso de la hoja');
  // Junto al número no hay botón × (2026-12-20): una página se borra desde Node.
  assert.equal(m.deleteButtons, 0, label + ': no hay botón × junto a los números de página');
  // Número de página arriba a la derecha de cada hoja, con punto.
  for (let i = 0; i < Math.min(pages, m.numbers.length); i++) {
    const n = m.numbers[i];
    assert.equal(n.text, (i + 1) + '.', label + ': número de la hoja ' + (i + 1));
    assert.ok(n.top - m.paperTop >= i * H && n.top - m.paperTop < i * H + m.pageTop, label + ': el número ' + n.text + ' va arriba de su hoja');
  }
  return pages;
}

async function checkLongScript(browserType, contextOptions, label) {
  const browser = await browserType.launch({ headless:true });
  try {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    const errors = await openApp(page, LONG_SCRIPT);
    const m = await page.evaluate(measure);
    await shot(page, label + ' hojas');
    checkPages(m, label);
    // Al escribir más arriba, todo se vuelve a repartir en hojas.
    await page.evaluate(() => {
      const first = document.querySelector('#script > .script-line[data-type="ACTION"]');
      first.textContent = first.textContent + ' Ahora esta acción es mucho más larga y ocupa varias líneas para mover todo lo que sigue hacia abajo en la hoja.';
      document.getElementById('script').dispatchEvent(new Event('input', { bubbles:true }));
    });
    await page.waitForTimeout(500);
    checkPages(await page.evaluate(measure), label + ' (después de escribir)');
    // Al borrar líneas de arriba, las que habían bajado de hoja vuelven a subir donde toca.
    await page.evaluate(() => {
      [...document.querySelectorAll('#script > .script-line[data-type="ACTION"]')].slice(0, 9).forEach(el => el.remove());
      document.getElementById('script').dispatchEvent(new Event('input', { bubbles:true }));
    });
    await page.waitForTimeout(500);
    checkPages(await page.evaluate(measure), label + ' (después de borrar)');
    // Al imprimir no quedan huecos: la impresora hace sus propias hojas.
    await page.emulateMedia({ media:'print' });
    const pushed = await page.evaluate(() => [...document.querySelectorAll('#script > .script-line[data-page-push]')].map(el => parseFloat(getComputedStyle(el).marginTop)));
    for (const mt of pushed) assert.ok(mt <= 40, label + ' (PDF): sin huecos de cambio de hoja al imprimir (' + mt + ')');
    const labelsShown = await page.evaluate(() => getComputedStyle(document.getElementById('scriptPageLabels')).display);
    assert.equal(labelsShown, 'none', label + ' (PDF): (MORE) y (CONT\'D) de la pantalla no salen al imprimir');
    await page.emulateMedia({ media:'screen' });
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    await context.close();
  } finally {
    await browser.close();
  }
}

// Al bajar hasta el final de la última hoja, Guionero no te sube solo (2026-12-20): al volver a
// repartir las hojas (al cambiar el alto de la ventana por la barra del navegador, o al guardar)
// la pantalla se queda donde estaba.
async function checkStayAtEnd(browserType, contextOptions, label) {
  const browser = await browserType.launch({ headless:true });
  try {
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    const errors = await openApp(page, LONG_SCRIPT);
    const pushes = await page.evaluate(() => document.querySelectorAll('#script > .script-line[data-page-push]').length);
    assert.ok(pushes >= 2, label + ': el guion largo tiene cambios de hoja');
    const atEnd = () => page.evaluate(() => {
      const w = document.getElementById('workspace');
      const lines = document.querySelectorAll('#script > .script-line');
      const last = lines[lines.length - 1].getBoundingClientRect(), view = w.getBoundingClientRect();
      return { scroll:w.scrollTop, max:w.scrollHeight - w.clientHeight, lastTop:last.top - view.top, lastBottom:last.bottom - view.top, viewHeight:view.height };
    });
    // Safari en el iPhone no siempre corrige solo el desplazamiento cuando cambia lo de arriba
    // (overflow-anchor). Se apaga aquí para probar como en el teléfono de verdad.
    await page.addStyleTag({ content:'#workspace, #workspace * { overflow-anchor: none !important; }' });
    await page.evaluate(() => { const w = document.getElementById('workspace'); w.style.scrollBehavior = 'auto'; w.scrollTop = w.scrollHeight; });
    await page.waitForTimeout(400);
    const before = await atEnd();
    assert.ok(before.lastBottom > 0 && before.lastTop < before.viewHeight, label + ': al bajar del todo se ve el final de la última hoja ' + JSON.stringify(before));
    // 0) Si nada cambió, repartir las hojas no toca la página (nada parpadea al deslizar).
    const touched = await page.evaluate(async () => {
      let count = 0;
      const mo = new MutationObserver(list => { count += list.length; });
      mo.observe(document.getElementById('script'), { subtree:true, attributes:true, childList:true });
      const labels = document.getElementById('scriptPageLabels');
      if (labels) mo.observe(labels, { childList:true });
      window.GuioneroScriptPages.layout();
      window.GuioneroScriptPages.layout();
      await new Promise(r => setTimeout(r, 50));
      mo.disconnect();
      return count;
    });
    assert.equal(touched, 0, label + ': sin cambios en el guion, repartir las hojas no toca la página');
    // 1) Se vuelven a repartir las hojas (como al guardar o al volver a dibujar).
    await page.evaluate(() => window.GuioneroScriptPages.layout());
    await page.waitForTimeout(300);
    const afterLayout = await atEnd();
    assert.ok(Math.abs(afterLayout.scroll - before.scroll) <= 2, label + ': repartir las hojas no te sube al principio de la hoja ' + JSON.stringify({ before, afterLayout }));
    // 2) La barra del navegador cambia el alto de la ventana al deslizar.
    const vp = page.viewportSize();
    await page.setViewportSize({ width:vp.width, height:vp.height - 60 });
    await page.waitForTimeout(400);
    await page.setViewportSize(vp);
    await page.waitForTimeout(600);
    const afterResize = await atEnd();
    assert.ok(afterResize.scroll >= before.scroll - 70, label + ': la barra del navegador no te sube al principio de la hoja ' + JSON.stringify({ before, afterResize }));
    assert.ok(afterResize.lastBottom > 0 && afterResize.lastTop < afterResize.viewHeight, label + ': sigue viéndose el final de la última hoja ' + JSON.stringify(afterResize));
    // 3) Se guarda y se reparten las hojas de Node (lo que pasa unos segundos después de escribir).
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('guionero-script-rendered')));
    await page.waitForTimeout(500);
    const afterRender = await atEnd();
    assert.ok(Math.abs(afterRender.scroll - afterResize.scroll) <= 2, label + ': al volver a dibujar el guion la pantalla se queda donde estaba ' + JSON.stringify({ afterResize, afterRender }));
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    await context.close();
  } finally {
    await browser.close();
  }
}

async function openApp(page, blocks = BLOCKS) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(URL_ROOT, { waitUntil:'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  model.pages = [{ id:'model-page', created:Date.now(), enabled:true, blocks }];
  model.pageIds = ['model-page'];
  model.connections = [{ id:'model-viewer', type:'write', fromNode:'model-page', fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { 'model-page':{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-line').length >= n && document.getElementById('paneScript')?.classList.contains('active'), blocks.length, { timeout:10000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.evaluate(() => window.GuioneroScriptPages?.layout());
  await page.waitForTimeout(300);
  return errors;
}

// Medidas de cada línea: caja, comienzo real del texto, letras en la primera línea y número de líneas.
function measure() {
  const script = document.getElementById('script');
  const sr = script.getBoundingClientRect(), ss = getComputedStyle(script);
  const contentLeft = sr.left + parseFloat(ss.paddingLeft), contentRight = sr.right - parseFloat(ss.paddingRight);
  const lines = [...script.children].filter(el => el.classList.contains('script-line')).map(el => {
    const node = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.length);
    const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    let textLeft = null, firstLine = 0, rows = 0;
    if (node) {
      const range = document.createRange();
      range.setStart(node, 0); range.setEnd(node, 1);
      const first = range.getBoundingClientRect();
      textLeft = first.left;
      for (let i = 1; i <= node.textContent.length; i++) {
        range.setStart(node, i - 1); range.setEnd(node, i);
        if (Math.abs(range.getBoundingClientRect().top - first.top) > 2) break;
        firstLine = i;
      }
      range.setStart(node, 0); range.setEnd(node, node.textContent.length);
      rows = new Set([...range.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))).size;
    }
    return { type:el.dataset.type, text:el.textContent, left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, textLeft, firstLine, rows,
      fontSize:parseFloat(s.fontSize), lineHeight:parseFloat(s.lineHeight) || parseFloat(s.fontSize), align:s.textAlign };
  });
  const paper = document.getElementById('paper'), pr = paper.getBoundingClientRect(), ps = getComputedStyle(paper);
  const sizes = (ps.backgroundSize || '').match(/[0-9]+(?:\.[0-9]+)?px/g) || [];
  const num = name => parseFloat(ps.getPropertyValue(name)) || 0;
  return { contentLeft, contentRight, mobile:document.body.classList.contains('guionero-mobile-device'), lines,
    paperTop:pr.top + paper.clientTop, pageHeight:sizes.length ? parseFloat(sizes[sizes.length - 1]) : 0,
    gap:num('--guionero-page-gap'), pageTop:num('--guionero-page-top'), pageBottom:num('--guionero-page-bottom'),
    labels:[...document.querySelectorAll('#scriptPageLabels .script-page-label')].map(el => { const r = el.getBoundingClientRect(); return { text:el.textContent, top:r.top, bottom:r.bottom, left:r.left }; }),
    deleteButtons:document.querySelectorAll('#scriptPageNumbers button, #scriptPageNumbers .script-page-delete').length,
    numbers:[...document.querySelectorAll('#scriptPageNumbers .script-page-number')].filter(el => getComputedStyle(el).display !== 'none').map(el => { const r = el.getBoundingClientRect(); return { text:el.textContent.replace('×', '').trim(), top:r.top }; }) };
}

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, msg + ' (' + a.toFixed(2) + ' vs ' + b.toFixed(2) + ')');

// La página estándar: se usa en la computadora (en píxeles) y en el PDF (en pulgadas).
function checkStandard(m, label) {
  const L = m.lines;
  const scene = L.find(l => l.type === 'SCENE');
  const longAction = L.find(l => l.type === 'ACTION' && l.text === LONG);
  const longDialogue = L.find(l => l.type === 'DIALOGUE' && l.text === LONG);
  const longParen = L.find(l => l.type === 'PARENTHETICAL' && l.text.startsWith('(bbb'));
  // Ancho de una letra (Courier, monoespaciada): el diálogo largo mide 35 letras.
  assert.equal(longDialogue.firstLine, 35, label + ': el diálogo debe tener 35 letras por línea, como un guion de verdad');
  const ch = longDialogue.width / 35;
  assert.ok(longAction.firstLine >= 59 && longAction.firstLine <= 61, label + ': la acción debe tener unas 60 letras por línea, tiene ' + longAction.firstLine);
  assert.equal(longParen.firstLine, 25, label + ': el paréntesis debe tener 25 letras por línea');
  for (const l of L.filter(x => x.type === 'ACTION' || x.type === 'SCENE')) near(l.left, scene.left, 1, label + ': escena y acción empiezan en el mismo margen');
  for (const l of L.filter(x => x.type === 'DIALOGUE')) near(l.left - scene.left, 10 * ch, 1.5, label + ': el diálogo empieza 10 letras más adentro');
  for (const l of L.filter(x => x.type === 'PARENTHETICAL')) near(l.left - scene.left, 15 * ch, 1.5, label + ': el paréntesis empieza 15 letras más adentro');
  const names = L.filter(x => x.type === 'CHARACTER');
  for (const l of names) {
    assert.equal(l.align, 'left', label + ': el nombre no va centrado');
    near(l.textLeft - scene.left, 20 * ch, 1.5, label + ': el nombre ' + l.text + ' empieza en la columna fija, 20 letras más adentro');
  }
  // Todas las líneas caben dentro de la hoja.
  for (const l of L) assert.ok(l.right <= m.contentRight + 1, label + ': la línea ' + l.type + ' no se sale de la hoja');
  // Espacios: una línea en blanco entre partes, ninguna dentro de nombre/paréntesis/diálogo, dos antes de la escena.
  const line = scene.lineHeight;
  near(line, scene.fontSize, 0.6, label + ': una línea mide lo mismo que la letra, como en el papel');
  for (let i = 1; i < L.length; i++) {
    const a = L[i - 1], b = L[i], gap = b.top - a.bottom;
    let blank = 1;
    if (b.type === 'PARENTHETICAL' || (b.type === 'DIALOGUE' && (a.type === 'CHARACTER' || a.type === 'PARENTHETICAL'))) blank = 0;
    if (b.type === 'SCENE') blank = 2;
    near(gap, blank * line, 1.5, label + ': entre ' + a.type + ' y ' + b.type + ' debe haber ' + blank + ' línea(s) en blanco');
  }
  // La acción larga ocupa dos líneas (no se sale ni se corta).
  assert.equal(longAction.rows, 2, label + ': la acción de 100 letras ocupa dos líneas');
  return ch;
}

async function runDesktop(browserType, label) {
  const browser = await browserType.launch({ headless:true });
  try {
    const context = await browser.newContext({ viewport:{ width:1440, height:900 } });
    const page = await context.newPage();
    const errors = await openApp(page);
    const m = await page.evaluate(measure);
    assert.equal(m.mobile, false, label + ': no es teléfono');
    for (const l of m.lines) near(l.fontSize, 17.2, 0.05, label + ': letra del tamaño de un guion (17,2 px en la hoja de 880 px)');
    await shot(page, label);
    const ch = checkStandard(m, label);
    // 10 letras por pulgada: 85 letras caben a lo ancho de la hoja carta de 8,5".
    const paperWidth = await page.locator('#paper').evaluate(el => el.getBoundingClientRect().width);
    near(paperWidth / ch, 85, 1.5, label + ': la hoja mide 85 letras de ancho, como una carta de 8,5"');
    // Escena y acción a 1,5" del borde izquierdo (15 letras).
    const paperLeft = await page.locator('#paper').evaluate(el => el.getBoundingClientRect().left);
    near((m.lines.find(l => l.type === 'SCENE').left - paperLeft) / ch, 15, 0.8, label + ': la acción empieza a 1,5" del borde');

    // Ventana más estrecha: nada se sale de la hoja.
    await page.setViewportSize({ width:900, height:800 });
    await page.waitForTimeout(150);
    const narrow = await page.evaluate(measure);
    for (const l of narrow.lines) assert.ok(l.right <= narrow.contentRight + 1, label + ' (ventana estrecha): la línea ' + l.type + ' no se sale de la hoja');

    // Imprimir / guardar como PDF: la misma página en pulgadas (12 pt, 1" = 96 px). Al imprimir,
    // el navegador acomoda el guion en el ancho de una carta menos los márgenes: 6,5" = 624 px.
    await page.setViewportSize({ width:624, height:864 });
    await page.emulateMedia({ media:'print' });
    const printed = await page.evaluate(measure);
    await shot(page, label + ' PDF');
    for (const l of printed.lines) near(l.fontSize, 16, 0.05, label + ' (PDF): letra de 12 puntos');
    const pch = checkStandard(printed, label + ' (PDF)');
    near(pch, 9.6, 0.2, label + ' (PDF): 10 letras por pulgada');
    const pPaper = await page.locator('#paper').evaluate(el => el.getBoundingClientRect().left);
    near(printed.lines.find(l => l.type === 'SCENE').left - pPaper, 48, 1, label + ' (PDF): media pulgada más que el margen de impresión (1,5" en total)');
    await page.emulateMedia({ media:'screen' });
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    await context.close();
  } finally {
    await browser.close();
  }
}

// En el teléfono el PDF también sale con la página estándar.
async function runPhone(browserType, device, label) {
  const browser = await browserType.launch({ headless:true });
  try {
    const context = await browser.newContext({ ...device });
    const page = await context.newPage();
    const errors = await openApp(page);
    const m = await page.evaluate(measure);
    await shot(page, label);
    assert.equal(m.mobile, true, label + ': es teléfono');
    const content = m.contentRight - m.contentLeft;
    const scene = m.lines.find(l => l.type === 'SCENE');
    const dialogue = m.lines.find(l => l.type === 'DIALOGUE' && l.text === LONG);
    near(dialogue.width / content, 0.70, 0.02, label + ': en el teléfono el diálogo ocupa el 70 % del ancho');
    near((dialogue.left - scene.left) / content, 0.15, 0.02, label + ': el diálogo empieza al 15 %');
    for (const l of m.lines.filter(x => x.type === 'PARENTHETICAL')) near((l.left - scene.left) / content, 0.25, 0.02, label + ': el paréntesis empieza al 25 %');
    for (const l of m.lines) near(l.fontSize, 16, 0.05, label + ': letra de 16 px en el teléfono');
    for (const name of m.lines.filter(l => l.type === 'CHARACTER')) {
      assert.equal(name.align, 'left', label + ': el nombre empieza en una columna fija');
      near((name.textLeft - scene.left) / content, 0.35, 0.02, label + ': el nombre empieza al 35 %');
    }
    // Una línea entera (24 px) entre partes; ninguna entre nombre, paréntesis y diálogo.
    const L = m.lines;
    for (let i = 1; i < L.length; i++) {
      const a = L[i - 1], b = L[i], gap = b.top - a.bottom;
      if (Math.floor((a.top - m.paperTop) / m.pageHeight) !== Math.floor((b.top - m.paperTop) / m.pageHeight)) continue; // cambio de hoja
      let blank = 1;
      if (b.type === 'PARENTHETICAL' || (b.type === 'DIALOGUE' && (a.type === 'CHARACTER' || a.type === 'PARENTHETICAL'))) blank = 0;
      if (b.type === 'SCENE') blank = 2;
      near(gap, blank * 24, 1.5, label + ': entre ' + a.type + ' y ' + b.type + ' debe haber ' + blank + ' línea(s) en blanco');
    }
    for (const l of m.lines) assert.ok(l.right <= m.contentRight + 1, label + ': la línea ' + l.type + ' no se sale de la pantalla');

    await page.setViewportSize({ width:624, height:864 });
    await page.emulateMedia({ media:'print' });
    const printed = await page.evaluate(measure);
    await shot(page, label + ' PDF');
    checkStandard(printed, label + ' (PDF)');
    await page.emulateMedia({ media:'screen' });
    assert.deepEqual(errors, [], label + ': sin errores de JavaScript');
    await context.close();
  } finally {
    await browser.close();
  }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    await runDesktop(chromium, 'Escritorio Chromium');
    console.log('OK: escritorio Chromium (hoja estándar y PDF)');
    await checkLongScript(chromium, { viewport:{ width:1440, height:900 } }, 'Escritorio Chromium');
    console.log('OK: escritorio Chromium (hojas separadas, MORE y CONT\'D)');
    if (DESKTOP_ONLY) return;
    await checkLongScript(webkit, { viewport:{ width:1440, height:900 } }, 'Escritorio WebKit');
    console.log('OK: escritorio WebKit (hojas separadas)');
    await checkLongScript(chromium, { ...devices['Pixel 7'] }, 'Android Pixel 7');
    console.log('OK: Android Pixel 7 (hojas separadas)');
    await checkLongScript(webkit, { ...devices['iPhone 13'] }, 'iPhone 13');
    console.log('OK: iPhone 13 (hojas separadas)');
    await checkStayAtEnd(webkit, { ...devices['iPhone 13'] }, 'iPhone 13');
    console.log('OK: iPhone 13 (al final de la última hoja no te sube)');
    await checkStayAtEnd(chromium, { ...devices['Pixel 7'] }, 'Android Pixel 7');
    console.log('OK: Android Pixel 7 (al final de la última hoja no te sube)');
    await checkStayAtEnd(chromium, { viewport:{ width:1440, height:900 } }, 'Escritorio Chromium');
    console.log('OK: escritorio (al final de la última hoja no te sube)');
    await runDesktop(webkit, 'Escritorio WebKit (Safari)');
    console.log('OK: escritorio WebKit (hoja estándar y PDF)');
    await runPhone(chromium, devices['Pixel 7'], 'Android Pixel 7');
    console.log('OK: Android Pixel 7 (columnas del teléfono y PDF estándar)');
    await runPhone(webkit, devices['iPhone 13'], 'iPhone 13');
    console.log('OK: iPhone 13 (columnas del teléfono y PDF estándar)');
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
