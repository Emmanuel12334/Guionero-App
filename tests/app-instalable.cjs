'use strict';
// Guionero como app: pantalla de carga sin saltos, abrir y escribir sin internet, subir al volver la conexión
// y actualizaciones (aviso con la app abierta, automáticas al abrir, nunca a medias). Computadora, Android y iPhone.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { chromium, webkit, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
execFileSync(process.execPath, [path.join(root, 'scripts/crear-sw.js'), '--comprobar'], { stdio: 'inherit' });

// Copia de la app que hace de «servidor publicado»: se pueden publicar versiones nuevas en ella.
const site = fs.mkdtempSync(path.join(os.tmpdir(), 'guionero-app-'));
const reset = () => { for (const f of fs.readdirSync(root)) if (/^(guionero-.*|index\.html|otra-pestana\.html|manifest\.webmanifest|CHANGELOG\.md|sw\.js|iconos|ortografia|scripts)$/.test(f)) fs.cpSync(path.join(root, f), path.join(site, f), { recursive: true }); };
const publish = (name, { half = false } = {}) => {
  fs.writeFileSync(path.join(site, 'index.html'), fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace('<title>', '<meta name="prueba-version" content="' + name + '"><title>'));
  execFileSync(process.execPath, [path.join(site, 'scripts/crear-sw.js')]);
  if (half) fs.cpSync(path.join(root, 'index.html'), path.join(site, 'index.html')); // sw.js nuevo, página vieja: publicación a medias.
};
const PORT = 4203, ORIGIN = 'http://127.0.0.1:' + PORT;
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
let online = true;
const server = http.createServer((req, res) => {
  if (!online) { req.socket.destroy(); return; }
  const pathname = decodeURIComponent(new URL(req.url, ORIGIN).pathname);
  const file = path.resolve(site, pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, ''));
  if (!file.startsWith(site + path.sep)) { res.writeHead(403).end(); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(file)] || 'application/octet-stream', 'cache-control': 'max-age=600' }).end(data);
  });
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(check, message, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) { if (await Promise.resolve(check()).catch(() => false)) return; await sleep(100); }
  assert.fail(message);
}

async function device(type, label, options, { standalone = false } = {}) {
  reset(); online = true;
  const browser = await type.launch(), context = await browser.newContext(options), db = {};
  const keys = p => String(p).split('/').filter(Boolean);
  await context.exposeFunction('__online', () => online);
  await context.exposeFunction('__dbGet', p => { if (!online) throw new Error('Client is offline.'); return keys(p).reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), db) ?? null; });
  await context.exposeFunction('__dbUpdate', (base, patch) => { if (!online) throw new Error('Client is offline.'); for (const [k, v] of Object.entries(patch)) { const ks = keys(base + '/' + k); let n = db; for (const x of ks.slice(0, -1)) n = n[x] = n[x] || {}; if (v === null) delete n[ks.at(-1)]; else n[ks.at(-1)] = v; } });
  await context.addInitScript(standalone => {
    if (standalone) Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true });
    window.GUIONERO_CONFIG = { signInHosts: ['127.0.0.1'], accountPushIdleMs: 200, offlineOnLocalhost: true };
    const user = { uid: 'u', email: 'enma@example.com', name: 'Enma' };
    try { if (!localStorage.getItem('guionero_account_owner_v1')) localStorage.setItem('guionero_account_owner_v1', JSON.stringify({ uid: user.uid, email: user.email })); } catch (_) {}
    window.GuioneroAccountTestBackend = { create: () => ({
      onAuth(cb) { setTimeout(() => cb(user), 20); }, async signIn() {}, async signOut() {},
      get: p => window.__dbGet(p), update: (p, x) => window.__dbUpdate(p, x),
      onValue(p, cb) { window.__dbGet(p).then(cb).catch(() => {}); return () => {}; },
      onConnected(cb) { let last = null; cb(false); const t = setInterval(async () => { const now = await window.__online(); if (now !== last) { last = now; cb(now); } }, 150); return () => clearInterval(t); }
    }) };
    window.__estados = [];
    document.addEventListener('DOMContentLoaded', () => {
      const btn = () => document.getElementById('guioneroAccountBtn');
      setInterval(() => { const s = btn()?.dataset.state; if (s && window.__estados.at(-1) !== s) window.__estados.push(s); }, 20);
    });
  }, standalone);
  const page = await context.newPage();
  const errors = []; page.on('pageerror', err => errors.push(err.message));
  return { browser, context, page, label, db, errors };
}
const open = async page => { await page.goto(ORIGIN + '/', { waitUntil: 'commit' }); await ready(page); };
const ready = page => waitFor(() => page.evaluate(() => !!window.GuioneroApp && !document.getElementById('guioneroSplash') && !!document.querySelector('#script .script-line')), 'la pantalla de carga debe quitarse', 25000);
const text = page => page.evaluate(() => document.getElementById('script').innerText);
const versionOf = page => page.evaluate(() => document.querySelector('meta[name="prueba-version"]')?.content || 'original');
async function type(page, words) {
  await page.locator('#script .script-line').last().click();
  await page.keyboard.press('End');
  await page.keyboard.type(words, { delay: 12 });
}

async function run() {
  await new Promise(r => server.listen(PORT, '127.0.0.1', r));
  const list = [
    [chromium, 'Computadora', { viewport: { width: 1366, height: 800 } }],
    [chromium, 'Android (Pixel 7)', { ...devices['Pixel 7'] }],
    [webkit, 'iPhone 13 en la pantalla de inicio', { ...devices['iPhone 13'] }, { standalone: true }]
  ];
  for (const [type_, label, options, extra] of list) {
    const d = await device(type_, label, options, extra), { page, db } = d;
    try {
      // 1) Pantalla de carga: tapa todo desde el principio y, al quitarse, nada se mueve.
      await page.addInitScript(() => {
        const boxes = () => ['mainTitle', 'script', 'tabScript', 'tabNote', 'exportBtn', 'guioneroAccountBtn', 'paper', 'mobileMenuBtn'].map(id => { const r = document.getElementById(id)?.getBoundingClientRect(); return id + ':' + (r ? [r.x, r.y, r.width, r.height].map(Math.round).join() : '-'); });
        window.__saltos = { covered: 0, bare: 0, moved: [] };
        const look = () => {
          const s = document.getElementById('guioneroSplash');
          if (s) window.__saltos.covered++;
          else if (document.body && !window.__fin) window.__saltos.bare++;
          if (!window.__fin) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
        window.addEventListener('guionero-listo', () => {
          window.__fin = true; const first = boxes(); let n = 0;
          const t = setInterval(() => { const now = boxes(); now.forEach((b, i) => { if (b !== first[i]) window.__saltos.moved.push(first[i] + ' → ' + b); }); if (++n > 40) { clearInterval(t); window.__medido = true; } }, 50);
        });
      });
      const noJumps = async when => {
        await waitFor(() => page.evaluate(() => window.__medido === true), d.label + ': medir los saltos');
        const r = await page.evaluate(() => window.__saltos);
        assert.ok(r.covered > 0, d.label + ': ' + when + ': se ve la pantalla de carga');
        assert.equal(r.bare, 0, d.label + ': ' + when + ': no se ve la app a medio armar');
        assert.deepEqual([...new Set(r.moved)], [], d.label + ': ' + when + ': nada se mueve después de cargar');
      };
      const visited = []; page.on('framenavigated', f => { if (f === page.mainFrame()) visited.push(f.url()); });
      await open(page);
      await noJumps('primera vez');
      await waitFor(() => page.evaluate(() => window.GuioneroAccount.state() === 'synced'), d.label + ': sincronizado');
      assert.ok(!(await page.evaluate(() => window.__estados)).includes('offline'), d.label + ': al abrir con internet no aparece «sin conexión»');
      await waitFor(() => page.evaluate(() => window.GuioneroApp.ready()), d.label + ': queda lista para abrir sin internet');
      await page.fill('#mainTitle', 'Mi video');
      await type(page, 'INT. CUARTO - NOCHE');
      await waitFor(() => Object.values(db.users?.u?.index || {}).some(e => e.title === 'Mi video'), d.label + ': se sube a la cuenta');

      // El teléfono cierra la app de golpe: queda anotado un turno de pestaña que ya no es de nadie.
      await page.evaluate(() => window.GuioneroSaveProject());
      await page.goto('about:blank');
      await page.goto(ORIGIN + '/iconos/icono-192.png');
      await page.evaluate(() => localStorage.setItem('guionero_tab_owner_v1', 'tab-cerrada'));
      visited.length = 0;
      await open(page);
      if (extra?.standalone) assert.ok(!visited.some(u => u.includes('otra-pestana')), d.label + ': abre directo, sin pasar por la pantalla de otra pestaña');
      await noJumps('al volver a abrir');
      console.log('PASS ' + d.label + ': pantalla de carga sin saltos');

      // 2) Sin internet: abre, muestra el guion y se puede escribir.
      online = false;
      await page.goto('about:blank');
      await open(page);
      assert.match(await text(page), /INT\. CUARTO - NOCHE/, d.label + ': sin internet se ve el guion');
      await noJumps('sin internet');
      await waitFor(() => page.evaluate(() => window.GuioneroOrtografia.active()), d.label + ': el corrector funciona sin internet');
      await page.keyboard.press('Escape');
      await type(page, ' SIN SEÑAL');
      await page.evaluate(() => window.GuioneroSaveProject());
      await page.goto('about:blank');
      await open(page);
      assert.match(await text(page), /SIN SEÑAL/i, d.label + ': lo escrito sin internet sigue al cerrar y abrir');
      const cloud = () => JSON.stringify(Object.values(db.users.u.docs));
      assert.ok(!/SIN SEÑAL/i.test(cloud()), d.label + ': todavía no está en la cuenta');
      // Vuelve internet con Guionero abierto: se sube solo, sin recargar.
      await page.evaluate(() => { window.__misma = true; });
      online = true;
      await waitFor(() => /SIN SEÑAL/i.test(cloud()), d.label + ': al volver internet se sube solo');
      assert.equal(await page.evaluate(() => window.__misma), true, d.label + ': sin recargar');
      assert.equal(Object.keys(db.users.u.index).length, 1, d.label + ': sin copias de más');
      console.log('PASS ' + d.label + ': abre y guarda sin internet, y sube al volver');

      // 3) Versión nueva con Guionero abierto: avisa, no recarga sola y al actualizar no se pierde nada.
      publish('dos');
      await type(page, ' ESCRIBIENDO');
      await page.evaluate(() => window.GuioneroApp.check());
      const bar = page.locator('#guioneroUpdate');
      await bar.waitFor({ state: 'visible', timeout: 15000 });
      assert.equal(await versionOf(page), 'original', d.label + ': no cambia sola mientras se escribe');
      const box = await bar.boundingBox(), vp = page.viewportSize();
      assert.ok(box.x >= 0 && box.x + box.width <= vp.width, d.label + ': el aviso cabe en la pantalla');
      const button = await page.locator('#guioneroUpdateNow').boundingBox();
      assert.ok(button.height >= 44, d.label + ': «Actualizar» se toca bien');
      if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, 'aviso-' + vp.width + '.png') });
      await type(page, ' HASTA EL FINAL');
      await page.locator('#guioneroUpdateNow').click();
      await waitFor(async () => (await versionOf(page)) === 'dos', d.label + ': pasa a la versión nueva', 25000);
      await ready(page);
      assert.match(await text(page), /ESCRIBIENDO HASTA EL FINAL/i, d.label + ': lo que se estaba escribiendo sigue ahí');
      assert.equal(await page.locator('#guioneroUpdate').count(), 0, d.label + ': ya no avisa');

      // 4) «Luego»: entra sola la próxima vez que se abre, también sin internet.
      publish('tres');
      await waitFor(() => page.evaluate(() => window.GuioneroApp.ready()), d.label + ': lista');
      await page.evaluate(() => { sessionStorage.clear(); return window.GuioneroApp.check(); });
      await bar.waitFor({ state: 'visible', timeout: 15000 });
      await page.locator('#guioneroUpdateLater').click();
      assert.equal(await bar.count(), 0, d.label + ': «Luego» quita el aviso');
      online = false;
      await page.goto('about:blank');
      await page.goto(ORIGIN + '/', { waitUntil: 'commit' });
      await waitFor(async () => (await versionOf(page)) === 'tres', d.label + ': al abrir entra la versión nueva', 25000);
      await ready(page);
      assert.match(await text(page), /HASTA EL FINAL/i, d.label + ': con el guion completo');
      online = true;

      // 5) Una publicación a medias no se instala: se sigue con la versión completa que ya había.
      publish('cuatro', { half: true });
      await page.evaluate(() => window.GuioneroApp.check());
      await sleep(2500);
      assert.equal(await page.evaluate(() => window.GuioneroApp.waiting()), false, d.label + ': no acepta una versión a medias');
      online = false;
      await page.goto('about:blank');
      await open(page);
      assert.equal(await versionOf(page), 'tres', d.label + ': la que había sigue entera sin internet');
      online = true;
      console.log('PASS ' + d.label + ': actualizaciones con aviso, al abrir y nunca a medias');

      // 6) Configuración → App.
      await page.evaluate(() => document.getElementById('guioneroSettingsBtn').click());
      const section = page.locator('#guioneroSettingsApp');
      await section.waitFor({ state: 'visible' });
      await waitFor(async () => /Abre sin internet\. Versión \d/.test(await section.textContent()), d.label + ': dice que abre sin internet y la versión');
      const wide = await section.evaluate(n => n.scrollWidth <= n.clientWidth + 1);
      assert.ok(wide, d.label + ': el apartado App no se sale');
      if (process.env.CAPTURAS) await page.screenshot({ path: path.join(process.env.CAPTURAS, 'config-' + vp.width + '.png') });
      assert.deepEqual(d.errors, [], d.label + ': sin errores');
      console.log('PASS ' + d.label + ': Configuración → App');
    } finally { await d.browser.close().catch(() => {}); }
  }
}
run().then(() => console.log('Pruebas de la app instalable: todas pasan.'), err => { console.error(err); process.exitCode = 1; })
  .finally(() => { server.close(); server.closeAllConnections?.(); fs.rmSync(site, { recursive: true, force: true }); });
