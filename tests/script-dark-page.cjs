'use strict';
// Hoja de escribir oscura: fondo azul grisáceo (#2c3b48) con letras blancas, en modo claro y oscuro,
// sin cambiar el formato del guion. La impresión sigue en blanco y negro.
// Corre en escritorio (Chromium), Android (Pixel 7, Chromium) e iPhone 13 (WebKit).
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
const PORT = 4187;
const URL_ROOT = 'http://127.0.0.1:' + PORT + '/';
const PREF_KEY = 'guionero_app_preferences_v1';
const DARK = 'rgb(44, 59, 72)';
const WHITE = 'rgb(255, 255, 255)';

const BLOCKS = [
  { type:'INTRO', text:'Gancho' },
  { type:'SCENE', text:'INT. HABITACION - NOCHE' },
  { type:'ACTION', text:'Enma mira a la cámara.' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'PARENTHETICAL', text:'(sonriendo)' },
  { type:'DIALOGUE', text:'Eeeeeeen fin. Si te suscribes conseguirás trabajo.' },
  { type:'TRANSITION', text:'CORTE A:' },
  { type:'ACTION', text:'' }
];

async function openApp(page, prefs) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(URL_ROOT, { waitUntil:'domcontentloaded' });
  await page.evaluate(([key, value]) => { localStorage.clear(); if (value) localStorage.setItem(key, JSON.stringify(value)); }, [PREF_KEY, prefs || null]);
  await page.reload({ waitUntil:'domcontentloaded' });
  await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
  const model = await page.evaluate(() => window.GuioneroStudio.exportState());
  model.pages = [{ id:'dark-page', created:Date.now(), enabled:true, blocks:BLOCKS }];
  model.pageIds = ['dark-page'];
  model.connections = [{ id:'dark-viewer', type:'write', fromNode:'dark-page', fromPort:'write-out', toNode:'viewer', toPort:'write-in' }];
  model.images = []; model.utilityNodes = []; model.backgrounds = []; model.orphanConnections = [];
  model.positions = { 'dark-page':{x:80,y:100}, viewer:{x:520,y:100} };
  model.viewerManuallyDisconnected = false;
  await page.evaluate(value => window.GuioneroStudio.importState(value, { notifyCloud:false }), model);
  await page.locator('#tabScript').click();
  await page.waitForFunction(n => document.querySelectorAll('#script .script-line').length >= n && document.getElementById('paneScript')?.classList.contains('active'), BLOCKS.length - 1, { timeout:10000 });
  return errors;
}

// Colores y formato de cada línea: tipo, letra, tamaño, grosor, mayúsculas, alineación y posición.
function sheet() {
  const paper = document.getElementById('paper');
  const script = document.getElementById('script');
  const lines = [...script.querySelectorAll('.script-line')].map(el => {
    const s = getComputedStyle(el), r = el.getBoundingClientRect();
    return { type:el.dataset.type, color:s.color, font:s.fontFamily, size:s.fontSize, weight:s.fontWeight, transform:s.textTransform, align:s.textAlign, lineHeight:s.lineHeight, margin:s.margin, rect:[Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)] };
  });
  const ps = getComputedStyle(paper);
  const picker = getComputedStyle(document.getElementById('picker'));
  const panel = getComputedStyle(document.querySelector('.sidebar'));
  return { paperBg:ps.backgroundColor, paperRect:[...Object.values(paper.getBoundingClientRect().toJSON())].map(Math.round), caret:getComputedStyle(script).caretColor, lines, pickerBg:picker.backgroundColor, pickerInk:picker.color, panelBg:panel.backgroundColor, panelInk:panel.color, theme:document.body.dataset.theme };
}

function checkDark(s, label) {
  assert.equal(s.paperBg, DARK, label + ': la hoja debe ser azul grisáceo #2c3b48 ' + JSON.stringify(s));
  for (const line of s.lines) assert.equal(line.color, WHITE, label + ': la línea ' + line.type + ' debe tener letra blanca');
  assert.equal(s.caret, WHITE, label + ': el cursor debe verse blanco sobre la hoja oscura');
  // Los menús siguen con los colores de la interfaz, no con los de la hoja.
  assert.equal(s.pickerBg, s.panelBg, label + ': el menú de formato de línea conserva su fondo');
  assert.equal(s.pickerInk, s.panelInk, label + ': el menú de formato de línea conserva su letra');
}

function formatOnly(s) { return s.lines.map(({ color, ...rest }) => rest); }

async function runDevice(label, browserType, contextOptions) {
  const browser = await browserType.launch({ headless:true });
  try {
    // 1) Primera vez: hoja oscura con letra blanca.
    const context = await browser.newContext(contextOptions);
    const page = await context.newPage();
    const errors = await openApp(page);
    const dark = await page.evaluate(sheet);
    checkDark(dark, label + ' (claro)');

    // 2) El formato es el mismo que con la hoja blanca de antes: solo cambian los colores.
    await page.evaluate(() => { const r = document.documentElement.style; r.setProperty('--guionero-script-bg', '#ffffff'); r.setProperty('--guionero-script-ink', '#17191d'); });
    const white = await page.evaluate(sheet);
    assert.equal(white.paperBg, 'rgb(255, 255, 255)');
    assert.deepEqual(formatOnly(dark), formatOnly(white), label + ': el formato del guion no debe cambiar con el color de la hoja');
    assert.deepEqual(dark.paperRect, white.paperRect, label + ': la hoja conserva su tamaño y posición');
    await page.evaluate(() => { const r = document.documentElement.style; r.setProperty('--guionero-script-bg', '#2c3b48'); r.setProperty('--guionero-script-ink', '#ffffff'); });

    // 3) Modo nocturno: la misma hoja oscura.
    await page.evaluate(() => document.getElementById('themeBtn').click());
    await page.waitForFunction(() => document.body.dataset.theme === 'dark');
    checkDark(await page.evaluate(sheet), label + ' (nocturno)');
    await page.evaluate(() => document.getElementById('themeBtn').click());
    await page.waitForFunction(() => document.body.dataset.theme === 'light');

    // 4) La línea donde escribes se ve un poco más clara que la hoja, con letra blanca.
    await page.evaluate(() => {
      const line = [...document.querySelectorAll('#script .script-line')].find(el => el.dataset.type === 'DIALOGUE');
      const script = document.getElementById('script');
      script.focus();
      const range = document.createRange(); range.selectNodeContents(line); range.collapse(false);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      line.dataset.active = 'true';
    });
    const active = await page.evaluate(() => { const el = document.querySelector('#script .script-line[data-active="true"]'); const s = getComputedStyle(el); return { bg:s.backgroundColor, color:s.color, focus:document.activeElement?.id }; });
    if (active.focus === 'script') {
      assert.notEqual(active.bg, 'rgba(0, 0, 0, 0)', label + ': la línea activa debe tener un fondo un poco más claro ' + JSON.stringify(active));
      assert.notEqual(active.bg, DARK, label + ': la línea activa debe distinguirse de la hoja ' + JSON.stringify(active));
    }
    assert.equal(active.color, WHITE);

    // 5) Imprimir / PDF: papel blanco y letra negra, como siempre.
    await page.emulateMedia({ media:'print' });
    const print = await page.evaluate(() => ({ bg:getComputedStyle(document.getElementById('paper')).backgroundColor, inks:[...document.querySelectorAll('#script .script-line')].filter(el => el.textContent.trim()).map(el => getComputedStyle(el).color) }));
    assert.equal(print.bg, 'rgb(255, 255, 255)', label + ': al imprimir la hoja debe ser blanca');
    for (const ink of print.inks) assert.equal(ink, 'rgb(0, 0, 0)', label + ': al imprimir la letra debe ser negra');
    await page.emulateMedia({ media:'screen' });

    // 6) En Configuración se puede elegir el color de la hoja que uno prefiera, y se queda guardado.
    await page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
    await page.locator('#prefScriptBg').waitFor({ state:'visible', timeout:5000 });
    const shown = await page.evaluate(() => ({ bg:document.getElementById('prefScriptBg').value, ink:document.getElementById('prefScriptText').value }));
    assert.deepEqual(shown, { bg:'#2c3b48', ink:'#ffffff' }, label + ': Configuración muestra el fondo y la letra de la hoja');
    const pick = value => page.evaluate(v => { const input = document.getElementById('prefScriptBg'); input.value = v; input.dispatchEvent(new Event('input', { bubbles:true })); }, value);
    await pick('#1e3a2f');
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('paper')).backgroundColor), 'rgb(30, 58, 47)', label + ': el fondo elegido en Configuración se aplica');
    await pick('#fff4e6');
    const light = await page.evaluate(() => ({ bg:getComputedStyle(document.getElementById('paper')).backgroundColor, ink:getComputedStyle(document.querySelector('#script .script-line')).color }));
    assert.equal(light.bg, 'rgb(255, 244, 230)');
    assert.notEqual(light.ink, WHITE, label + ': con un fondo claro la letra cambia sola para poder leerse');
    await page.evaluate(() => document.getElementById('guioneroSettingsClose').click());
    await page.reload({ waitUntil:'domcontentloaded' });
    await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout:20000 });
    assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('paper')).backgroundColor), 'rgb(255, 244, 230)', label + ': el color elegido se queda al volver a abrir');
    assert.deepEqual(errors, [], label + ': errores de JavaScript: ' + errors.join(' | '));
    await context.close();

    // 7) Quien tenía guardada la hoja blanca de antes, sin tocarla, pasa a la hoja oscura.
    const c2 = await browser.newContext(contextOptions);
    const p2 = await c2.newPage();
    await openApp(p2, { scriptBg:'#ffffff', scriptText:'#17191d', primaryButton:'#6858d8', selectedColor:'#eeebff', accent:'#6858d8', fontScale:100, language:'es' });
    checkDark(await p2.evaluate(sheet), label + ' (preferencias anteriores)');
    await c2.close();

    // 8) Un color elegido a mano en Configuración se respeta.
    const c3 = await browser.newContext(contextOptions);
    const p3 = await c3.newPage();
    await openApp(p3, { scriptBg:'#fff4e6', scriptText:'#17191d', language:'es' });
    const custom = await p3.evaluate(sheet);
    assert.equal(custom.paperBg, 'rgb(255, 244, 230)', label + ': un fondo elegido a mano no se cambia');
    assert.equal(custom.lines[0].color, 'rgb(23, 25, 29)');
    await c3.close();

    // 9) Si después de este cambio alguien elige otra vez la hoja blanca, se queda blanca.
    const c4 = await browser.newContext(contextOptions);
    const p4 = await c4.newPage();
    await openApp(p4, { scriptBg:'#ffffff', scriptText:'#17191d', scriptColorVersion:2, language:'es' });
    assert.equal((await p4.evaluate(sheet)).paperBg, 'rgb(255, 255, 255)', label + ': la hoja blanca elegida después del cambio se respeta');
    await c4.close();

    console.log('PASS ' + label + ': hoja #2c3b48 con letra blanca en modo claro y nocturno; formato igual; impresión en blanco y negro; preferencias respetadas');
  } finally { await browser.close(); }
}

(async () => {
  await new Promise(resolve => server.listen(PORT, '127.0.0.1', resolve));
  try {
    await runDevice('Escritorio 1365x900', chromium, { viewport:{ width:1365, height:900 } });
    await runDevice('Android Pixel 7', chromium, { ...devices['Pixel 7'] });
    await runDevice('iPhone 13', webkit, { ...devices['iPhone 13'] });
  } finally { server.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
