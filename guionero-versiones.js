/* Guionero · Versiones anteriores del guion (Herramientas → Versiones anteriores).
 *
 * Mientras se escribe, se guarda sola una copia del texto cada 10 minutos, y también al abrir el guion, al salir de la
 * página, si se borra mucho de golpe y antes de un «Cambiar todo» o de volver a otra versión. Volver a una versión es un
 * cambio más: se deshace con Ctrl+Z, y lo que había queda guardado en la lista.
 *
 * Van en una base aparte de este dispositivo (GuioneroVersiones), sin imágenes ni dibujos, que no cambian al volver.
 * Por guion quedan las 20 últimas y, de las anteriores, la última de cada día, hasta 60.
 */
(() => {
  'use strict';
  const EVERY_MS = 10 * 60 * 1000, RECENT = 20, MAX = 60, COMMENT_ATTR = 'data-comment-line';
  const $ = id => document.getElementById(id);
  const en = () => document.documentElement.lang === 'en', T = (es, eng) => en() ? eng : es;
  const api = () => window.GuioneroProjectLibraryAPI;
  let last = null, before = null, timer = 0, chain = Promise.resolve();

  function db() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('GuioneroVersiones', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('versions', { keyPath: 'id' }).createIndex('pid', 'pid');
      req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
    });
  }
  async function tx(mode, fn) {
    const base = await db();
    try {
      return await new Promise((resolve, reject) => {
        const t = base.transaction('versions', mode); let out;
        t.oncomplete = () => resolve(out); t.onerror = t.onabort = () => reject(t.error);
        fn(t.objectStore('versions'), v => { out = v; });
      });
    } finally { base.close(); }
  }
  const list = pid => tx('readonly', (s, done) => { const r = s.index('pid').getAll(pid); r.onsuccess = () => done(r.result.sort((a, b) => b.at - a.at)); });

  const scriptLines = () => [...($('script')?.children || [])].filter(el => el.classList.contains('script-line'));
  function capture() {
    const lines = scriptLines().map(el => ({ t: el.dataset.type || 'ACTION', h: el.innerHTML, c: el.getAttribute(COMMENT_ATTR) || '' }));
    const text = scriptLines().map(el => el.textContent.trim()).filter(Boolean).join(' ');
    return { pid: api()?.activeId?.() || '', lines, key: lines.map(l => l.t + l.h).join('\n'), words: text ? text.split(/\s+/).length : 0 };
  }
  // Las 20 últimas, y de las anteriores la más nueva de cada día.
  function extra(all) {
    const days = new Set(), keep = [];
    all.forEach((v, i) => { const day = new Date(v.at).toDateString(); if (i < RECENT || !days.has(day)) keep.push(v); days.add(day); });
    const ok = new Set(keep.slice(0, MAX).map(v => v.id));
    return all.filter(v => !ok.has(v.id)).map(v => v.id);
  }
  function store(shot, reason) {
    if (!shot?.pid || !shot.words || !reason && last?.pid === shot.pid && last.key === shot.key) return chain;
    last = shot;
    const at = Date.now(), row = { id: shot.pid + '|' + at + '|' + Math.random().toString(36).slice(2, 6), pid: shot.pid, at, reason: reason || '', words: shot.words, lines: shot.lines };
    chain = chain.then(async () => {
      const all = await list(shot.pid), top = all[0];
      if (top && top.lines.map(l => l.t + l.h).join('\n') === shot.key) { if (reason) await tx('readwrite', s => s.put({ ...top, reason })); return; } // Ya estaba, por ejemplo al volver a abrir.
      const gone = extra([row, ...all]);
      await tx('readwrite', s => { s.put(row); gone.forEach(id => s.delete(id)); });
    }).catch(err => console.warn('Guionero: no se pudo guardar la versión', err));
    return chain;
  }
  const ready = () => !!api() && !api().isBusy() && !window.__guioneroStudioRenderingScript;
  const save = reason => ready() ? store(capture(), reason) : chain;

  function changed() {
    if (!ready()) return;
    const words = scriptLines().reduce((n, el) => n + (el.textContent.trim() ? el.textContent.trim().split(/\s+/).length : 0), 0);
    // Se borró más de un tercio de golpe: se guarda cómo estaba justo antes.
    if (before && before.pid === api().activeId() && before.words > 40 && words < before.words * 0.65) store(before, 'cut');
    if (!before || before.pid !== api().activeId() || Math.abs(words - before.words) > 5 || words < before.words) before = capture();
    if (!timer) timer = setTimeout(() => { timer = 0; save(); }, EVERY_MS);
  }

  const REASONS = { cut: () => T('Antes de borrar mucho', 'Before a big deletion'), restore: () => T('Antes de volver a otra versión', 'Before going back to another version') };
  const when = at => {
    const d = new Date(at), today = new Date(), yesterday = new Date(); yesterday.setDate(today.getDate() - 1);
    const lang = en() ? 'en' : 'es', time = d.toLocaleTimeString(lang, { hour: 'numeric', minute: '2-digit' });
    const day = d.toDateString() === today.toDateString() ? T('Hoy', 'Today') : d.toDateString() === yesterday.toDateString() ? T('Ayer', 'Yesterday') : d.toLocaleDateString(lang, { day: 'numeric', month: 'long' });
    return day + ', ' + time;
  };
  const node = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };

  let overlay = null;
  function close() { overlay?.remove(); overlay = null; document.removeEventListener('keydown', onKey, true); }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } }
  async function open() {
    $('sidebar')?.classList.remove('open'); close();
    const pid = api().activeId();
    await chain;
    const all = await list(pid).catch(() => []), current = capture().key;
    const versions = all.filter(v => v.lines.map(l => l.t + l.h).join('\n') !== current);
    overlay = node('div', 'gv-overlay'); overlay.dataset.translationProtect = 'true';
    const box = node('section', 'gv-dialog');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'gvTitle');
    const head = node('header'), title = node('h2', '', T('Versiones anteriores', 'Previous versions')), x = node('button', 'gv-x', '×');
    title.id = 'gvTitle'; x.type = 'button'; x.setAttribute('aria-label', T('Cerrar', 'Close')); x.addEventListener('click', close);
    head.append(title, x);
    const body = node('div', 'gv-body');
    box.append(head, body); overlay.append(box);
    overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
    document.addEventListener('keydown', onKey, true);
    const showList = () => {
      body.replaceChildren(node('p', 'gv-hint', versions.length
        ? T('Toca una para leerla. Se guardan solas en este dispositivo mientras escribes.', 'Tap one to read it. They are saved on this device as you write.')
        : T('Todavía no hay versiones distintas de este guion. Se guardan solas en este dispositivo mientras escribes.', 'There are no other versions of this script yet. They are saved on this device as you write.')));
      for (const v of versions) {
        const row = node('button', 'gv-row'), about = node('small', '', v.words + T(' palabras', ' words') + (v.reason ? ' · ' + (REASONS[v.reason]?.() || v.reason) : ''));
        row.type = 'button'; row.append(node('strong', '', when(v.at)), about);
        row.addEventListener('click', () => showOne(v)); body.append(row);
      }
      (body.querySelector('.gv-row') || x).focus({ preventScroll: true });
    };
    const showOne = v => {
      const back = node('button', 'gv-back', T('← Todas', '← All')), use = node('button', 'gv-use', T('Volver a esta versión', 'Go back to this version')), page = node('div', 'gv-page');
      back.type = use.type = 'button';
      for (const l of v.lines) { const p = node('p', '', new DOMParser().parseFromString(l.h, 'text/html').body.textContent); p.dataset.t = l.t; page.append(p); }
      back.addEventListener('click', showList);
      use.addEventListener('click', async () => {
        if (api().activeId() !== pid || !ready()) { close(); return; }
        await save('restore');
        if (!$('paneScript').classList.contains('active')) $('tabScript').click();
        window.GuioneroScriptUndo.apply(v.lines);
        last = null; close();
        const t = $('toast'); if (t) { t.textContent = T('Listo: volviste a la versión de ', 'Done: back to the version from ') + when(v.at) + '.'; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 3800); }
      });
      const bar = node('div', 'gv-actions'); bar.append(back, use);
      body.replaceChildren(node('p', 'gv-hint', when(v.at) + ' · ' + v.words + T(' palabras', ' words')), page, bar);
      use.focus({ preventScroll: true });
    };
    document.body.append(overlay); showList();
  }

  function install() {
    if (!window.indexedDB || !$('script')) return;
    window.addEventListener('guionero-script-dirty', changed);
    const opened = () => { before = null; clearTimeout(timer); timer = 0; setTimeout(() => { if (ready()) { before = capture(); store(before); } }, 1500); };
    window.addEventListener('guionero-project-activated', opened);
    api()?.ready?.().then(opened);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    window.addEventListener('guionero-projects-deleted', e => {
      const ids = new Set(e.detail?.ids || []);
      chain = chain.then(async () => { for (const pid of ids) { const all = await list(pid); await tx('readwrite', s => all.forEach(v => s.delete(v.id))); } }).catch(() => {});
    });
    const button = node('button', 'outline-button', 'Versiones anteriores');
    button.type = 'button'; button.id = 'guioneroVersionesBtn'; button.setAttribute('aria-haspopup', 'dialog');
    button.addEventListener('click', open);
    const tools = $('gpTools'), find = $('guioneroBuscarBtn');
    if (find) find.after(button); else tools?.prepend(button);
  }
  window.GuioneroVersiones = Object.freeze({ save, open, list: () => chain.then(() => list(api().activeId())), _extra: extra });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})();
