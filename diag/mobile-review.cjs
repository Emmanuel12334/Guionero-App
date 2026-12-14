'use strict';
// Diagnostic only: screenshots + metrics of the mobile experience. Writes to ./diag-out
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const root = process.cwd();
const out = path.join(root, 'diag-out');
fs.mkdirSync(out, { recursive: true });
const mime = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = path.resolve(root, '.' + (p === '/' ? '/index.html' : p));
  fs.readFile(file, (e, d) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream' }); res.end(d); });
});
const report = {};
const log = (k, v) => { (report[k] ||= []).push(v); console.log(k, JSON.stringify(v).slice(0, 2000)); };

// Controllable fake visualViewport so the keyboard can be simulated (Chrome/Safari keep the layout height).
const fakeVV = () => {
  const real = window.visualViewport;
  const t = new EventTarget();
  const st = { h: null };
  const vv = {
    get width() { return window.innerWidth; },
    get height() { return st.h ?? window.innerHeight; },
    get offsetTop() { return 0; }, get offsetLeft() { return 0; },
    get pageTop() { return window.scrollY; }, get pageLeft() { return window.scrollX; },
    get scale() { return 1; },
    addEventListener: (...a) => t.addEventListener(...a),
    removeEventListener: (...a) => t.removeEventListener(...a),
    dispatchEvent: e => t.dispatchEvent(e)
  };
  Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
  window.__setKeyboard = px => { st.h = px ? window.innerHeight - px : null; t.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('resize')); };
};

async function metrics(page, name) {
  const m = await page.evaluate(() => {
    const vw = innerWidth, vh = visualViewport.height;
    const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < vw; };
    const desc = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ' "' + (el.getAttribute('aria-label') || el.textContent || el.value || '').trim().slice(0, 30) + '"';
    const small = [], overflow = [], tinyFont = [];
    document.querySelectorAll('button,a[href],select,input,summary,[role=button],textarea,[contenteditable=true]').forEach(el => {
      if (!vis(el)) return; const r = el.getBoundingClientRect();
      if ((r.height < 36 || r.width < 36) && el.type !== 'hidden' && el.type !== 'checkbox' && el.type !== 'radio') small.push(desc(el) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable) { const fs = parseFloat(getComputedStyle(el).fontSize); if (fs < 16) tinyFont.push(desc(el) + ' ' + fs + 'px'); }
    });
    document.querySelectorAll('body *').forEach(el => { if (!vis(el)) return; const r = el.getBoundingClientRect(); if (r.right > vw + 1 && getComputedStyle(el).position !== 'fixed') overflow.push(desc(el) + ' right=' + Math.round(r.right)); });
    return { vw, vh, ih: innerHeight, scrollY, docOverflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth, bodyClass: document.body.className, small: small.slice(0, 40), tinyFont: tinyFont.slice(0, 30), overflow: overflow.slice(0, 20) };
  });
  log('metrics:' + name, m);
}
async function shot(page, tag, name) { await page.screenshot({ path: path.join(out, tag + '-' + name + '.jpg'), type: 'jpeg', quality: 55 }); }

async function run(browserType, device, tag, extra = {}) {
  const browser = await browserType.launch();
  const ctx = await browser.newContext({ ...device, ...extra });
  await ctx.addInitScript(fakeVV);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  try {
    await page.goto('http://127.0.0.1:4199/');
    await page.waitForFunction(() => !!window.GuioneroStudio && window.GuioneroStudioBooting !== true, null, { timeout: 20000 });
    await page.waitForTimeout(800);
    await shot(page, tag, '01-script-initial'); await metrics(page, tag + ':initial');
    log('dom:' + tag, await page.evaluate(() => ({
      topbar: [...document.querySelectorAll('.topbar > *, .top-actions > *')].map(e => (e.id || e.className) + ':' + getComputedStyle(e).display + ':' + Math.round(e.getBoundingClientRect().width)),
      focusBtn: (() => { const b = document.getElementById('androidScriptFocusButton'); return b ? { display: getComputedStyle(b).display, parent: b.parentElement?.className, rect: b.getBoundingClientRect().toJSON() } : null; })(),
      formatDetails: (() => { const b = document.getElementById('androidScriptFormatDetails'); return b ? { display: getComputedStyle(b).display, rect: b.getBoundingClientRect().toJSON() } : null; })(),
      workspace: document.getElementById('workspace')?.getBoundingClientRect().toJSON(),
      paper: document.getElementById('paper')?.getBoundingClientRect().toJSON(),
      script: (() => { const s = document.getElementById('script'); const cs = getComputedStyle(s); return { rect: s.getBoundingClientRect().toJSON(), font: cs.fontSize, family: cs.fontFamily, pad: cs.padding, lines: s.children.length, html: s.innerHTML.slice(0, 600) }; })(),
      paperCs: (() => { const p = document.getElementById('paper'); const cs = getComputedStyle(p); return { pad: cs.padding, w: cs.width }; })(),
      tabs: document.querySelector('.studio-tabs')?.getBoundingClientRect().toJSON(),
      toolbar: document.getElementById('guioneroMobileScriptToolbar')?.getBoundingClientRect().toJSON(),
      lineStyles: [...document.querySelectorAll('#script .script-line')].slice(0, 8).map(l => { const cs = getComputedStyle(l); return l.dataset.type + ' ml=' + cs.marginLeft + ' pl=' + cs.paddingLeft + ' w=' + Math.round(l.getBoundingClientRect().width) + ' l=' + Math.round(l.getBoundingClientRect().left); })
    })));
    // Type a scene of text.
    const script = page.locator('#script');
    await script.locator('.script-line').first().tap().catch(() => script.tap());
    await page.waitForTimeout(200);
    await page.keyboard.press('End');
    await page.keyboard.type('INT. CASA - NOCHE');
    await page.keyboard.press('Enter'); await page.waitForTimeout(250);
    await shot(page, tag, '02-after-enter'); await metrics(page, tag + ':after-enter');
    log('picker:' + tag, await page.evaluate(() => { const p = document.getElementById('picker'); return p ? { display: getComputedStyle(p).display, cls: p.className, rect: p.getBoundingClientRect().toJSON(), text: p.textContent.trim().slice(0, 200) } : null; }));
    await page.keyboard.press('Escape');
    for (let i = 0; i < 30; i++) { await page.keyboard.type('Línea de acción número ' + i + ' con bastante texto para ocupar el ancho.'); await page.keyboard.press('Enter'); await page.waitForTimeout(40); await page.keyboard.press('Escape').catch(() => {}); }
    await page.waitForTimeout(300);
    await shot(page, tag, '03-long-doc');
    // Simulated keyboard (300px) with caret at end.
    await page.evaluate(() => window.__setKeyboard(330));
    await page.waitForTimeout(400);
    await page.keyboard.type('Escribo con el teclado abierto');
    await page.waitForTimeout(400);
    const kb = await page.evaluate(() => {
      const sel = getSelection(); let n = sel.anchorNode; if (n?.nodeType === 3) n = n.parentElement;
      const line = n?.closest?.('.script-line'); const r = line?.getBoundingClientRect();
      const rng = sel.rangeCount ? sel.getRangeAt(0).getBoundingClientRect() : null;
      return { visualBottom: visualViewport.height, lineBottom: r?.bottom, caretBottom: rng?.bottom, bodyClass: document.body.className, tabsDisplay: getComputedStyle(document.querySelector('.studio-tabs')).display, appH: document.querySelector('.app').getBoundingClientRect().height, wsBottom: document.getElementById('workspace').getBoundingClientRect().bottom, toolbarTop: document.getElementById('guioneroMobileScriptToolbar')?.getBoundingClientRect().top, scrollY };
    });
    log('keyboard:' + tag, kb);
    await shot(page, tag, '04-keyboard-sim');
    await page.keyboard.press('Enter'); await page.waitForTimeout(150); await page.keyboard.press('Escape').catch(()=>{});
    await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    log('pickerkb:' + tag, await page.evaluate(() => { const p = document.getElementById('picker'); const r = p.getBoundingClientRect(); return { visible: p.classList.contains('visible'), top: r.top, bottom: r.bottom, visualBottom: visualViewport.height, pos: getComputedStyle(p).position }; }));
    await shot(page, tag, '04b-picker-keyboard');
    await page.keyboard.press('Escape').catch(()=>{});
    await page.evaluate(() => window.__setKeyboard(0));
    await page.waitForTimeout(300);
    // Format details
    const fd = page.locator('#androidScriptFormatDetails > summary');
    if (await fd.isVisible().catch(() => false)) { await fd.tap(); await page.waitForTimeout(300); await shot(page, tag, '05-format-details'); await metrics(page, tag + ':format'); await fd.tap(); }
    else log('note:' + tag, 'format details summary not visible');
    // Drawer
    if (await page.locator('#mobileMenuBtn').isVisible()) { await page.locator('#mobileMenuBtn').tap(); await page.waitForTimeout(400); await shot(page, tag, '06-drawer'); await metrics(page, tag + ':drawer');
      await page.mouse.click(device.viewport.width - 10, device.viewport.height / 2); await page.waitForTimeout(300); }
    // Topbar buttons list and each dialog
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.top-actions button')].filter(b => b.getBoundingClientRect().width > 0).map(b => b.id || b.textContent.trim()));
    log('topbuttons:' + tag, buttons);
    // Node
    await page.locator('#tabNote').tap(); await page.waitForTimeout(600); await shot(page, tag, '07-node'); await metrics(page, tag + ':node');
    await page.locator('#tabPaint').tap(); await page.waitForTimeout(600); await shot(page, tag, '08-paint'); await metrics(page, tag + ':paint');
    await page.locator('#tabScript').tap(); await page.waitForTimeout(400);
    // Settings / structure from drawer
    for (const id of ['guioneroSettingsBtn', 'guioneroStructureBtn', 'syncBtn']) {
      const ok = await page.evaluate(i => { const b = document.getElementById(i); if (!b) return false; b.click(); return true; }, id);
      if (!ok) { log('note:' + tag, 'no ' + id); continue; }
      await page.waitForTimeout(500); await shot(page, tag, '09-' + id); await metrics(page, tag + ':' + id);
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      await page.evaluate(() => document.querySelectorAll('.guionero-overlay, .sync-backdrop').forEach(o => { const c = o.querySelector('[data-close],.guionero-dialog-close,.close,button[aria-label*="Cerrar"]'); c?.click(); }));
      await page.waitForTimeout(200);
    }
    await shot(page, tag, '10-end');
  } catch (e) { log('fail:' + tag, String(e.stack || e)); await shot(page, tag, 'zz-fail').catch(() => {}); }
  log('errors:' + tag, errors);
  await browser.close();
}

(async () => {
  await new Promise(r => server.listen(4199, '127.0.0.1', r));
  await run(chromium, devices['Pixel 7'], 'pixel7');
  await run(chromium, { ...devices['Galaxy S9+'], viewport: { width: 360, height: 740 } }, 'android360');
  await run(webkit, devices['iPhone 13'], 'iphone13');
  await run(webkit, devices['iPhone SE'], 'iphoneSE');
  await run(chromium, devices['Pixel 7 landscape'], 'pixel7land');
  fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
  server.close();
})();
