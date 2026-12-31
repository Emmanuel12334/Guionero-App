'use strict';
/* Imprimir y guardar como PDF (2026-12-27), en escritorio, Android e iPhone:
   - En el papel sale solo el guion: hoja blanca, letra negra y el número de cada página. Ni barras ni botones ni
     pestañas, ni los colores que se eligieron para el Script.
   - El texto queda en las columnas de un guion y nada se corta.
   - El sombreado sale solo si «Incluir sombreado al exportar» está marcado.
   - En el iPhone el botón PDF abre el menú de compartir con un PDF de verdad.
   - La pantalla queda igual después de imprimir. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const shots = path.join(root, 'test-results', 'print-paper');
fs.mkdirSync(shots, { recursive: true });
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
const PORT = 4205;

const LONG = 'Entender que no eres perfecto y que hablar de él en ocasiones te hará sonreír como un hipócrita. ';
const BLOCKS = [
  ['SCENE', 'int. habitación - noche'], ['CHARACTER', 'Enma'], ['DIALOGUE', 'Hoy quiero hablarte de algo.'],
  ['CHARACTER', 'JEFF'], ['PARENTHETICAL', '(cansado)'], ['DIALOGUE', 'Ya sé que si no voy a la iglesia iré al infierno, me lo dices cada semana.'],
  ['ACTION', 'Le doy una bofetada — “así” 😀 → y sigo… (con \\ barra).'], ['TRANSITION', 'corte a:'], ['INTRO', 'Intro'],
  ['CHARACTER', 'ENMA'], ...Array.from({ length: 9 }, (_, i) => ['DIALOGUE', 'Parte ' + (i + 1) + '. ' + LONG.repeat(2).trim()]),
  ...Array.from({ length: 14 }, (_, i) => ['ACTION', 'Acción ' + (i + 1) + '. ' + LONG.repeat(3).trim()]),
  ['SCENE', 'EXT. PATIO - DÍA'], ['ACTION', 'Final del guion.']
];
async function open(context, label) {
  const page = await context.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://127.0.0.1:' + PORT + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.GuioneroStudio && window.GuioneroPrint && window.GuioneroStudioBooting !== true);
  await page.evaluate(blocks => {
    const model = window.GuioneroStudio.exportState(), id = 'print-page';
    Object.assign(model, { pages: [{ id, created: 1, enabled: true, blocks: blocks.map(([type, text]) => ({ type, text })) }], pageIds: [id], images: [], utilityNodes: [], backgrounds: [], orphanConnections: [],
      connections: [{ id: 'print-viewer', type: 'write', fromNode: id, fromPort: 'write-out', toNode: 'viewer', toPort: 'write-in' }], positions: { [id]: { x: 80, y: 100 }, viewer: { x: 520, y: 100 } }, viewerManuallyDisconnected: false });
    window.GuioneroStudio.importState(model, { notifyCloud: false });
  }, BLOCKS);
  await page.waitForFunction(n => document.querySelectorAll('#script > .script-line').length === n, BLOCKS.length);
  // Colores elegidos para el Script y modo nocturno: no deben llegar al papel.
  await page.evaluate(() => {
    document.getElementById('themeBtn').click();
    document.documentElement.style.setProperty('--guionero-script-bg', '#123456'); document.body.style.setProperty('--guionero-script-bg', '#123456');
    document.body.style.setProperty('--guionero-script-ink', '#ff00ff');
    const line = [...document.querySelectorAll('#script > .script-line')].find(l => l.textContent.startsWith('Hoy quiero'));
    line.innerHTML = 'Hoy <strong>quiero</strong> <span class="script-shade" data-script-shade="#ffe58a" style="background-color:rgba(255,229,138,.34)">hablarte</span> de algo.';
  });
  return { page, errors, label };
}
const lines = (page, options) => page.evaluate(o => window.GuioneroPrint.pages(o).map(items => items.map(i => ({ y: i.y, col: i.col, text: (i.cells || []).map(c => c.ch).join(''), w: (i.cells || []).reduce((n, c) => n + c.w, 0) }))), options);

function checkPages(pages, label) {
  assert.ok(pages.length >= 3, label + ': el guion ocupa varias hojas (' + pages.length + ')');
  const all = pages.flat(), find = text => all.find(l => l.text.startsWith(text));
  assert.deepEqual([find('INT. HABITACIÓN - NOCHE').col, find('ENMA').col, find('Hoy quiero').col, find('(cansado)').col, find('Le doy').col], [0, 20, 10, 15, 0], label + ': cada parte en su columna');
  assert.equal(find('CORTE A:').col + find('CORTE A:').w, 60, label + ': la transición, a la derecha');
  for (const [n, page] of pages.entries()) {
    for (const l of page) assert.ok(l.y >= 0 && l.y < 54 && l.col >= 0 && l.col + l.w <= 60, label + ' hoja ' + (n + 1) + ': nada se sale del papel ' + JSON.stringify(l));
    for (let i = 1; i < page.length; i++) assert.ok(page[i].y > page[i - 1].y, label + ': ninguna línea encima de otra');
    const last = page.at(-1), next = pages[n + 1];
    if (!next) continue;
    assert.ok(!['ENMA', 'JEFF'].includes(last.text) && !/^(INT|EXT)\./.test(last.text), label + ': ni un nombre ni una escena se quedan solos al final: ' + last.text);
    if (last.text === '(MORE)') assert.equal(next[0].text, "ENMA (CONT'D)", label + ': el diálogo sigue con el nombre');
    assert.equal(next[0].y, 0, label + ': la hoja siguiente empieza arriba');
  }
  assert.ok(all.some(l => l.text === '(MORE)'), label + ': hay un diálogo partido entre dos hojas');
  // No se pierde ni se repite texto.
  const words = BLOCKS.map(([t, x]) => ['SCENE', 'CHARACTER', 'TRANSITION', 'INTRO'].includes(t) ? x.toLocaleUpperCase('es') : x).join(' ').replace(/\s+/g, ' ').trim();
  assert.equal(all.filter(l => l.text !== '(MORE)' && !l.text.endsWith("(CONT'D)")).map(l => l.text).join(' ').replace(/\s+/g, ' ').trim(), words, label + ': sale todo el texto');
}

async function printed(page, label) {
  // Lo mismo que hace el navegador al imprimir: avisa y pasa a papel.
  const before = await page.evaluate(() => ({ bg: getComputedStyle(document.getElementById('paper')).backgroundColor, html: document.getElementById('script').innerHTML }));
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  const m = await page.evaluate(() => {
    const shown = [...document.body.children].filter(el => getComputedStyle(el).display !== 'none').map(el => el.id || el.tagName);
    const pages = [...document.querySelectorAll('.gpr-page')].map(p => { const r = p.getBoundingClientRect(); return { w: r.width, h: r.height, bg: getComputedStyle(p).backgroundColor, number: p.querySelector('.gpr-number').textContent, numberRight: r.right - p.querySelector('.gpr-number').getBoundingClientRect().right, overflow: [...p.children].filter(c => { const q = c.getBoundingClientRect(); return q.right > r.right - 60 || q.bottom > r.bottom - 60 || q.left < r.left + 100; }).map(c => c.textContent) }; });
    return { shown, pages, body: getComputedStyle(document.body).backgroundColor, inks: [...new Set([...document.querySelectorAll('.gpr-line, .gpr-line *')].map(el => getComputedStyle(el).color))], shaded: document.querySelectorAll('.gpr-shade').length, bold: [...document.querySelectorAll('.gpr-line span')].filter(s => s.style.fontWeight === '700').map(s => s.textContent) };
  });
  await page.screenshot({ path: path.join(shots, label.toLowerCase().replace(/\W+/g, '-') + '.png') });
  await page.emulateMedia({ media: 'screen' });
  assert.deepEqual(m.shown, ['guioneroPrint'], label + ': en el papel no sale nada de la aplicación');
  assert.equal(m.body, 'rgb(255, 255, 255)', label + ': fondo blanco');
  assert.deepEqual(m.inks, ['rgb(0, 0, 0)'], label + ': toda la letra es negra');
  m.pages.forEach((p, i) => {
    assert.equal(p.number, i + 1 + '.', label + ': cada hoja lleva su número');
    assert.ok(Math.abs(p.w - 816) < 1 && Math.abs(p.h - 1055) < 2 && p.bg === 'rgb(255, 255, 255)' && Math.abs(p.numberRight - 96) < 2, label + ': hoja carta blanca ' + JSON.stringify(p));
    assert.deepEqual(p.overflow, [], label + ': nada se corta en la hoja ' + (i + 1));
  });
  assert.deepEqual(m.bold, ['quiero'], label + ': la negrita que puso el usuario se conserva');
  const after = await page.evaluate(() => ({ bg: getComputedStyle(document.getElementById('paper')).backgroundColor, html: document.getElementById('script').innerHTML, box: getComputedStyle(document.getElementById('guioneroPrint')).display }));
  assert.deepEqual({ bg: after.bg, html: after.html }, before, label + ': la hoja de la pantalla y sus colores no cambian');
  assert.equal(after.box, 'none', label + ': las hojas de papel no se ven en la pantalla');
  return m;
}

const pdfText = bytes => Buffer.from(bytes).toString('latin1');
function checkPdf(raw, pages, label) {
  assert.ok(raw.startsWith('%PDF-1.4') && raw.endsWith('%%EOF'), label + ': es un PDF');
  assert.equal((raw.match(/\/Type\/Page\/Parent/g) || []).length, pages.length, label + ': mismas hojas');
  assert.match(raw, new RegExp('/Count ' + pages.length + '/Kids'));
  for (let i = 1; i <= pages.length; i++) assert.ok(raw.includes('(' + i + '.) Tj'), label + ': número ' + i);
  assert.ok(raw.includes('(INT. HABITACI\u00d3N - NOCHE) Tj') && raw.includes('\\(cansado\\)') && raw.includes('\\(con \\\\ barra\\)'), label + ': tildes, paréntesis y barras bien escritos');
  // Cada objeto está donde dice la tabla del final.
  const table = raw.slice(Number(raw.match(/startxref\n(\d+)/)[1])), offsets = [...table.matchAll(/(\d{10}) 00000 n/g)].map(m => Number(m[1]));
  offsets.forEach((at, i) => assert.ok(raw.startsWith(i + 1 + ' 0 obj', at), label + ': objeto ' + (i + 1)));
}

async function run(browserType, options, label, ios) {
  const browser = await browserType.launch({ headless: true });
  try {
    const context = await browser.newContext(options);
    await context.addInitScript(() => {
      window.__shared = []; window.__prints = 0;
      window.print = () => { window.__prints++; };
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: data => !!data?.files?.length });
      Object.defineProperty(navigator, 'share', { configurable: true, value: async data => { const f = data.files[0]; window.__shared.push({ name: f.name, type: f.type, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) }); if (window.__cancelShare) throw new DOMException('cerrado', 'AbortError'); } });
    });
    const { page, errors } = await open(context, label);
    const pages = await lines(page);
    checkPages(pages, label);
    const plain = await printed(page, label);
    assert.equal(plain.pages.length, pages.length, label + ': mismas hojas en la ventana de impresión');
    assert.equal(plain.shaded, 0, label + ': el sombreado no sale si no se pidió');
    await page.evaluate(() => { document.getElementById('scriptShadeExport').checked = true; });
    assert.equal((await printed(page, label + ' sombreado')).shaded, 1, label + ': el sombreado sale solo si se marcó');
    checkPdf(pdfText(await page.evaluate(() => Array.from(window.GuioneroPrint.buildPdf('Prueba ñ')))), pages, label);
    await page.evaluate(() => { document.getElementById('scriptShadeExport').checked = false; });

    // Exportar → PDF. En computadora está en el menú Archivo.
    const exportPdf = async () => { if (await page.locator('#guioneroMenubar').count()) { await page.click('[data-menu="Archivo"]'); await page.locator('.gd-menu button', { hasText: 'Exportar PDF' }).click(); } else { await page.locator('#exportBtn').click(); await page.locator('#pdfBtn').click(); } };
    await page.evaluate(() => { document.getElementById('mainTitle').value = 'Mi guion: ¿parte 1/2?'; });
    await exportPdf();
    if (ios) {
      await page.waitForFunction(() => window.__shared.length === 1);
      const file = await page.evaluate(() => window.__shared[0]);
      assert.equal(file.type, 'application/pdf'); assert.equal(file.name, 'Mi guion ¿parte 1 2 .pdf'.replace(' .pdf', '.pdf'));
      checkPdf(pdfText(file.bytes), pages, label + ' compartir');
      await page.evaluate(() => { window.__cancelShare = true; });
      await exportPdf();
      await page.waitForFunction(() => window.__shared.length === 2);
      await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => window.__prints), 0, label + ': cerrar el menú no abre otra ventana');
    } else {
      await page.waitForFunction(() => window.__prints === 1);
      assert.equal(await page.evaluate(() => window.__shared.length), 0, label);
    }
    // Al escribir, lo preparado para el papel se descarta.
    await page.evaluate(() => { window.dispatchEvent(new Event('beforeprint')); document.getElementById('script').dispatchEvent(new InputEvent('input', { bubbles: true })); });
    assert.equal(await page.locator('.gpr-page').count(), 0, label + ': no se imprime una versión vieja');
    assert.deepEqual(errors, [], label + ': errores de JavaScript');
    console.log('PASS ' + label + ': en el papel sale solo el guion (' + pages.length + ' hojas)');
    if (browserType === chromium && !ios) { // hojas de verdad, sin una en blanco de más
      await page.emulateMedia({ media: null });
      const raw = (await page.pdf({ preferCSSPageSize: true })).toString('latin1');
      assert.equal((raw.match(/\/Type\s*\/Page\b(?!s)/g) || []).length, pages.length, label + ': el navegador imprime las mismas hojas');
    }
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    await run(chromium, { viewport: { width: 1366, height: 768 } }, 'Escritorio', false);
    await run(webkit, { viewport: { width: 1366, height: 768 } }, 'Escritorio Safari', false);
    await run(chromium, { ...devices['Pixel 7'] }, 'Android', false);
    await run(webkit, { ...devices['iPhone 13'] }, 'iPhone 13', true);
    console.log('Impresión: todo pasa.');
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exit(1); });
