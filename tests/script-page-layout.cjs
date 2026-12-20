'use strict';
// Hoja de guion estándar: en la computadora y en el PDF, Guionero reparte el guion como una
// página de guion de verdad (la página modelo de Diane y Rufo):
//   - acción y escena de 60 letras por línea; diálogo de 35 letras, 10 letras más adentro;
//   - paréntesis 15 letras más adentro; el nombre del personaje siempre en la misma columna,
//     20 letras más adentro, sin centrar;
//   - una línea entera en blanco entre las partes, ninguna entre nombre, paréntesis y diálogo,
//     y dos antes de cada escena.
// En el teléfono (Android e iPhone) la hoja sigue igual que antes: diálogo casi a lo ancho.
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

async function openApp(page) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(URL_ROOT, { waitUntil:'domcontentloaded' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  model.pages = [{ id:'model-page', created:Date.now(), enabled:true, blocks:BLOCKS }];
  model.pageIds = ['model-page'];
  model.connections = [{ id:'model-viewer', type:'write', fromNode:'model-page', fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { 'model-page':{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-line').length >= n && document.getElementById('paneScript')?.classList.contains('active'), BLOCKS.length, { timeout:10000 });
  await page.evaluate(() => document.fonts && document.fonts.ready);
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
  return { contentLeft, contentRight, mobile:document.body.classList.contains('guionero-mobile-device'), lines };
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
    const dialogue = m.lines.find(l => l.type === 'DIALOGUE' && l.text === LONG);
    assert.ok(dialogue.width >= content * 0.85, label + ': en el teléfono el diálogo sigue casi a lo ancho para poder leerlo');
    for (const l of m.lines) near(l.fontSize, 16, 0.05, label + ': letra de 16 px en el teléfono, como antes');
    const name = m.lines.find(l => l.type === 'CHARACTER');
    assert.equal(name.align, 'center', label + ': en el teléfono el nombre sigue centrado, como antes');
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
    if (DESKTOP_ONLY) return;
    await runDesktop(webkit, 'Escritorio WebKit (Safari)');
    console.log('OK: escritorio WebKit (hoja estándar y PDF)');
    await runPhone(chromium, devices['Pixel 7'], 'Android Pixel 7');
    console.log('OK: Android Pixel 7 (hoja de teléfono y PDF estándar)');
    await runPhone(webkit, devices['iPhone 13'], 'iPhone 13');
    console.log('OK: iPhone 13 (hoja de teléfono y PDF estándar)');
  } finally {
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
