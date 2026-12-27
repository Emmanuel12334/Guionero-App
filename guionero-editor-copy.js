/* Guionero · copia del guion solo para leer, para el editor de video.
 *
 * Arma un solo archivo .html, sin scripts ni nada externo, que se abre en cualquier teléfono o
 * computadora (también en la vista previa de WhatsApp o Archivos en iPhone):
 * - índice de escenas con enlaces,
 * - lista de edición (lo que se ve en pantalla), con un número por acción que también aparece en el guion,
 * - guion completo: escenas, acciones, personajes, parentéticas y diálogos.
 *
 * La lista de edición sale de window.GuioneroEditList.getItems() (guionero-production.js), con lo que se
 * marcó como hecho y lo que se dice después de cada acción. Si no existe, se arma aquí con las acciones.
 *
 * build() no usa el navegador, así que también se prueba en Node (tests/editor-copy-build.cjs).
 */
(function (root) {
  'use strict';

  const TYPES = ['SCENE', 'ACTION', 'CHARACTER', 'PARENTHETICAL', 'DIALOGUE', 'TRANSITION', 'INTRO'];
  const normType = type => {
    const value = String(type || '').toUpperCase();
    return TYPES.includes(value) ? value : 'ACTION';
  };
  const clean = text => String(text == null ? '' : text).replace(/\u00a0/g, ' ').replace(/[\u200b\u200c\u200d\ufeff]/g, '').replace(/\s+$/g, '').replace(/^\s+/g, '');
  const esc = text => String(text).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

  // Agrupa las líneas por escena. Lo que va antes de la primera escena queda en una «Introducción».
  function scenesFrom(blocks) {
    const scenes = [];
    let current = { number: 0, heading: '', lines: [] };
    let lineNo = 0, actionNo = 0;
    for (const raw of blocks || []) {
      const type = normType(raw && raw.type);
      const text = clean(raw && raw.text);
      if (!text) continue;
      if (type === 'SCENE') {
        if (current.lines.length || current.number) scenes.push(current);
        current = { number: (current.number || 0) + 1, heading: text, lines: [] };
        continue;
      }
      const line = { type, text, lineNo: ++lineNo };
      if (type === 'ACTION') line.actionNo = ++actionNo;
      current.lines.push(line);
    }
    if (current.lines.length || current.number) scenes.push(current);
    return scenes;
  }

  // Lista de edición que viene de otra parte de Guionero: acepta texto u objetos.
  function normalizeEditList(items) {
    if (!Array.isArray(items)) return null;
    const out = [];
    for (const item of items) {
      if (item == null) continue;
      if (typeof item === 'string' || typeof item === 'number') {
        const text = clean(item); if (text) out.push({ text, scene: '', done: false, note: '' });
        continue;
      }
      if (typeof item !== 'object') continue;
      const text = clean(item.text ?? item.label ?? item.title ?? item.action ?? '');
      if (!text) continue;
      out.push({
        text,
        scene: clean(item.scene ?? item.sceneTitle ?? item.sceneHeading ?? ''),
        sceneNumber: Number.isInteger(item.sceneNumber) ? item.sceneNumber : undefined,
        number: Number.isInteger(item.number) && item.number > 0 ? item.number : null,
        done: !!(item.done ?? item.checked ?? item.completed),
        note: clean(item.note ?? item.notes ?? '')
      });
    }
    return out;
  }

  function formatDate(date, locale) {
    const d = date instanceof Date ? date : new Date(date == null ? Date.now() : date);
    if (isNaN(d)) return '';
    try { return d.toLocaleString(locale || 'es', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (_) { return d.toISOString().slice(0, 16).replace('T', ' '); }
  }

  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  const CSS = `
:root{color-scheme:light dark;--ink:#1d1f24;--muted:#646a75;--line:#dfe2e8;--paper:#fff;--bg:#f4f5f7;--accent:#c2410c;--action:#fff4e6;--action-line:#f59e0b;--talk:#eef4ff;--talk-line:#3b82f6}
@media (prefers-color-scheme:dark){:root{--ink:#e8eaee;--muted:#a2a8b3;--line:#343842;--paper:#191b20;--bg:#111317;--accent:#fb923c;--action:#2b2216;--action-line:#d97706;--talk:#172238;--talk-line:#60a5fa}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,system-ui,"Segoe UI",Roboto,sans-serif}
.wrap{max-width:820px;margin:0 auto;padding:18px 14px 60px}
header.top{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:18px 18px 14px;margin-bottom:14px}
h1{font-size:24px;line-height:1.2;margin:0 0 6px}
.meta{color:var(--muted);font-size:14px;margin:0}
.badge{display:inline-block;font-size:12px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--accent);margin-bottom:6px}
nav.jump{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
nav.jump a{font-size:14px;text-decoration:none;color:var(--ink);border:1px solid var(--line);border-radius:999px;padding:6px 12px;background:var(--bg)}
section.card{background:var(--paper);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px}
h2{font-size:19px;margin:0 0 10px}
h3{font-size:16px;margin:16px 0 6px}
.legend{font-size:13px;color:var(--muted);margin:0 0 10px}
.legend span{display:inline-block;padding:0 6px;border-radius:4px;margin-right:4px}
.legend .k-action{background:var(--action);border-left:3px solid var(--action-line)}
.legend .k-talk{background:var(--talk);border-left:3px solid var(--talk-line)}
ol.index{margin:0;padding-left:22px}
ol.index li{margin:4px 0}
ol.index a{color:var(--ink)}
ol.index small{color:var(--muted)}
ul.edit{list-style:none;margin:0;padding:0}
ul.edit li{display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-top:1px solid var(--line)}
ul.edit li:first-child{border-top:0}
.box{flex:0 0 18px;height:18px;border:2px solid var(--muted);border-radius:4px;margin-top:3px}
.done .box{background:var(--muted)}
.done .txt{text-decoration:line-through;color:var(--muted)}
.num{flex:0 0 auto;font-size:12px;font-weight:700;color:var(--accent);text-decoration:none;min-width:30px;margin-top:3px}
.note{display:block;font-size:13px;color:var(--muted)}
.scene{scroll-margin-top:12px}
.scene-head{font-family:"Courier New",Courier,monospace;font-weight:700;text-transform:uppercase;font-size:16px;margin:0 0 10px;padding:8px 10px;background:var(--bg);border-radius:8px}
.scene-head .n{color:var(--accent);margin-right:6px}
.l{margin:0 0 10px;white-space:pre-wrap;overflow-wrap:anywhere;font-family:"Courier New",Courier,monospace;font-size:15px}
.l.action{background:var(--action);border-left:3px solid var(--action-line);padding:6px 10px;border-radius:0 8px 8px 0}
.l.action .tag{font-family:-apple-system,system-ui,sans-serif;font-size:11px;font-weight:700;color:var(--accent);margin-right:6px}
.l.character{text-transform:uppercase;font-weight:700;margin:16px 0 0 18%}
.l.parenthetical{margin:0 0 2px 14%;color:var(--muted)}
.l.dialogue{background:var(--talk);border-left:3px solid var(--talk-line);padding:6px 10px;border-radius:0 8px 8px 0;margin-left:10%}
.l.transition{text-transform:uppercase;font-weight:700;text-align:right}
.l.intro{text-transform:uppercase;font-weight:700;text-align:center}
.top-link{display:inline-block;font-size:13px;color:var(--muted);margin-top:4px}
footer{color:var(--muted);font-size:13px;text-align:center;margin-top:20px}
@media (max-width:520px){.l.character{margin-left:8%}.l.dialogue{margin-left:4%}.l.parenthetical{margin-left:6%}}
@media print{body{background:#fff;color:#000}header.top,section.card{border:0;padding:0}nav.jump,.top-link{display:none}.scene{break-inside:auto}}
`;

  function build(options) {
    const opts = options || {};
    const title = clean(opts.title) || 'Guion sin título';
    const scenes = scenesFrom(opts.blocks);
    const fromApp = normalizeEditList(opts.editList);
    const date = formatDate(opts.createdAt, opts.locale);
    const sceneCount = scenes.filter(s => s.number).length;
    const actionCount = scenes.reduce((n, s) => n + s.lines.filter(l => l.type === 'ACTION').length, 0);
    const out = [];

    out.push('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">');
    out.push('<meta name="viewport" content="width=device-width,initial-scale=1">');
    out.push('<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src data:">');
    out.push('<meta name="generator" content="Guionero">');
    out.push('<title>' + esc(title) + ' · para el editor</title><style>' + CSS + '</style></head><body><div class="wrap" id="arriba">');

    out.push('<header class="top"><div class="badge">Copia para el editor · solo para leer</div>');
    out.push('<h1>' + esc(title) + '</h1>');
    out.push('<p class="meta">' + esc([date ? 'Hecha el ' + date : '', plural(sceneCount, 'escena', 'escenas'), plural(actionCount, 'acción', 'acciones')].filter(Boolean).join(' · ')) + '</p>');
    out.push('<nav class="jump"><a href="#lista">Lista de edición</a><a href="#indice">Escenas</a><a href="#guion">Guion completo</a></nav></header>');

    // Lista de edición: la de Guionero (GuioneroEditList) si viene, si no las acciones de cada escena.
    // Los números coinciden con los A1, A2… del guion: los dos cuentan las acciones con texto, en orden.
    const entries = fromApp && fromApp.length
      // Guionero cuenta Intro como escena, así que de su lista solo se usa el encabezado, no el número.
      ? fromApp.map(item => ({ ...item, number: item.number && item.number <= actionCount ? item.number : null, label: item.scene }))
      : scenes.flatMap(scene => scene.lines.filter(l => l.type === 'ACTION').map(a => ({
        text: a.text, number: a.actionNo, done: false, note: '', scene: scene.heading, sceneNumber: scene.number,
        label: scene.number ? scene.number + '. ' + scene.heading : 'Introducción'
      })));
    out.push('<section class="card" id="lista"><h2>Lista de edición</h2>');
    if (entries.length) {
      out.push('<p class="legend">Lo que se ve en pantalla, en orden. Toca el número para ir a ese momento del guion.</p>');
      let group = null;
      for (const item of entries) {
        const key = (item.sceneNumber || 0) + '|' + (item.scene || '');
        if (key !== group) {
          if (group !== null) out.push('</ul>');
          group = key;
          const heading = item.label || (item.sceneNumber === 0 ? 'Introducción' : '');
          if (heading) out.push('<h3>' + esc(heading) + '</h3>');
          out.push('<ul class="edit">');
        }
        const num = item.number ? '<a class="num" href="#a' + item.number + '">A' + item.number + '</a>' : '';
        out.push('<li' + (item.done ? ' class="done"' : '') + '><span class="box" aria-hidden="true"></span>' + num + '<span class="txt">' + esc(item.text) +
          (item.note ? '<span class="note">' + esc(item.note) + '</span>' : '') + '</span></li>');
      }
      out.push('</ul>');
    } else {
      out.push('<p class="legend">El guion todavía no tiene acciones.</p>');
    }
    out.push('</section>');

    // Índice de escenas
    out.push('<section class="card" id="indice"><h2>Escenas</h2>');
    if (sceneCount) {
      out.push('<ol class="index">');
      for (const scene of scenes) {
        if (!scene.number) continue;
        const acts = scene.lines.filter(l => l.type === 'ACTION').length;
        const talk = scene.lines.filter(l => l.type === 'DIALOGUE').length;
        out.push('<li><a href="#escena-' + scene.number + '">' + esc(scene.heading) + '</a> <small>' + esc(plural(acts, 'acción', 'acciones') + ' · ' + plural(talk, 'diálogo', 'diálogos')) + '</small></li>');
      }
      out.push('</ol>');
    } else {
      out.push('<p class="legend">Este guion no tiene encabezados de escena (INT. o EXT.).</p>');
    }
    out.push('</section>');

    // Guion completo
    out.push('<section class="card" id="guion"><h2>Guion completo</h2>');
    out.push('<p class="legend"><span class="k-action">Acción</span> lo que se ve · <span class="k-talk">Diálogo</span> lo que se dice</p>');
    const cls = { ACTION: 'action', CHARACTER: 'character', PARENTHETICAL: 'parenthetical', DIALOGUE: 'dialogue', TRANSITION: 'transition', INTRO: 'intro' };
    if (!scenes.length) out.push('<p class="legend">El guion está vacío.</p>');
    for (const scene of scenes) {
      out.push('<div class="scene"' + (scene.number ? ' id="escena-' + scene.number + '"' : '') + '>');
      if (scene.number) out.push('<p class="scene-head"><span class="n">' + scene.number + '.</span>' + esc(scene.heading) + '</p>');
      for (const line of scene.lines) {
        if (line.type === 'ACTION') out.push('<p class="l action" id="a' + line.actionNo + '"><span class="tag">A' + line.actionNo + '</span>' + esc(line.text) + '</p>');
        else out.push('<p class="l ' + cls[line.type] + '">' + esc(line.text) + '</p>');
      }
      if (scene.number) out.push('<a class="top-link" href="#arriba">↑ Volver arriba</a>');
      out.push('</div>');
    }
    out.push('</section>');

    out.push('<footer>Copia hecha con Guionero' + (date ? ' el ' + esc(date) : '') + '. Esta copia no se actualiza sola: si el guion cambia, pide una nueva.</footer>');
    out.push('</div></body></html>');
    return out.join('\n');
  }

  function fileName(title) {
    const base = clean(title).replace(/[\\/:*?"<>|#%{}^~\[\]`]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Guion';
    return base + ' - para el editor.html';
  }

  const api = { build, fileName, scenesFrom, normalizeEditList };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* ---------- En Guionero ---------- */
  const $ = id => document.getElementById(id);

  function currentBlocks() {
    const script = $('script');
    if (!script) return [];
    return Array.from(script.children).filter(el => el.classList && el.classList.contains('script-line'))
      .map(el => ({ type: el.dataset.type, text: el.innerText != null ? el.innerText : el.textContent }));
  }
  function currentEditList() {
    try {
      const source = window.GuioneroEditList;
      if (source && typeof source.getItems === 'function') return source.getItems();
    } catch (err) { console.warn('Guionero: no se pudo leer la lista de edición', err); }
    return null;
  }
  function currentCopy() {
    const title = ($('mainTitle') && $('mainTitle').value) || ($('sidebarTitle') && $('sidebarTitle').value) || '';
    const html = build({ title, blocks: currentBlocks(), editList: currentEditList(), createdAt: new Date() });
    return { title, html, name: fileName(title) };
  }

  const toast = message => {
    const el = $('toast');
    if (!el) return;
    el.textContent = message; el.classList.add('show');
    clearTimeout(el._timer); el._timer = setTimeout(() => el.classList.remove('show'), 4200);
  };

  function download(copy) {
    const blob = new Blob([copy.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = copy.name; a.rel = 'noopener'; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
    toast('Se descargó «' + copy.name + '». Mándaselo a tu editor.');
  }

  function shareableFile(copy) {
    try {
      if (typeof File !== 'function' || !navigator.canShare || !navigator.share) return null;
      const file = new File([copy.html], copy.name, { type: 'text/html' });
      return navigator.canShare({ files: [file] }) ? file : null;
    } catch (_) { return null; }
  }

  async function share(copy) {
    const file = shareableFile(copy);
    if (!file) { download(copy); return; }
    try {
      await navigator.share({ files: [file], title: copy.title || 'Guion' });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      download(copy);
    }
  }

  let overlay = null;
  function closeDialog() { if (overlay) { overlay.remove(); overlay = null; document.removeEventListener('keydown', onKey, true); } }
  function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); closeDialog(); } }

  function openDialog() {
    closeDialog();
    const copy = currentCopy();
    const canShare = !!shareableFile(copy);
    overlay = document.createElement('div');
    overlay.className = 'editor-copy-overlay';
    overlay.innerHTML = '<div class="editor-copy-dialog" role="dialog" aria-modal="true" aria-labelledby="editorCopyTitle">' +
      '<h2 id="editorCopyTitle">Copia para tu editor</h2>' +
      '<p>Tu editor recibe un archivo con el guion completo y la lista de edición: cada acción con su número, para encontrar rápido cada momento. Lo abre en cualquier teléfono o computadora, sin cuenta.</p>' +
      '<p class="editor-copy-note">Es solo para leer. Si cambias el guion, mándale una copia nueva.</p>' +
      '<div class="editor-copy-actions"></div></div>';
    const actions = overlay.querySelector('.editor-copy-actions');
    const add = (label, id, primary, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.id = id; b.textContent = label;
      b.className = 'outline-button' + (primary ? ' export-primary' : '');
      b.addEventListener('click', fn);
      actions.appendChild(b);
    };
    add('Cerrar', 'editorCopyClose', false, closeDialog);
    add('Descargar', 'editorCopyDownload', !canShare, () => { download(currentCopy()); closeDialog(); });
    if (canShare) add('Compartir…', 'editorCopyShare', true, () => { const c = currentCopy(); closeDialog(); share(c); });
    overlay.addEventListener('click', e => { if (e.target === overlay) closeDialog(); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    (overlay.querySelector('.export-primary') || overlay.querySelector('button')).focus();
  }

  function injectStyles() {
    if ($('guioneroEditorCopyStyles')) return;
    const style = document.createElement('style');
    style.id = 'guioneroEditorCopyStyles';
    style.textContent = `
.project-management-dock #editorCopyBtn{width:100%;min-width:0;max-width:100%;justify-content:flex-start;box-sizing:border-box}
body.guionero-mobile-device #editorCopyBtn{min-height:44px}
.editor-copy-overlay{position:fixed;inset:0;z-index:1000001;background:rgba(4,8,18,.58);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
.editor-copy-dialog{width:min(440px,100%);max-height:calc(100dvh - 32px);overflow:auto;background:var(--panel,#fff);color:var(--ink,#202124);border:1px solid var(--line,#d8dce4);border-radius:16px;padding:22px;box-shadow:0 24px 70px rgba(0,0,0,.3);box-sizing:border-box;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif}
.editor-copy-dialog h2{font-size:18px;margin:0 0 10px}
.editor-copy-dialog p{margin:0 0 12px}
.editor-copy-note{font-size:12px;color:var(--muted,#5f6368)}
.editor-copy-actions{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;margin-top:6px}
.editor-copy-actions button{min-height:40px}
`;
    document.head.appendChild(style);
  }

  function mount() {
    if ($('editorCopyBtn')) return;
    const anchor = $('googleDriveBtn') || $('projectSaveAsBtn');
    if (!anchor || !anchor.parentNode) return;
    injectStyles();
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'editorCopyBtn';
    button.className = 'outline-button';
    button.title = 'Mandarle a tu editor una copia del guion y la lista de edición, solo para leer';
    button.setAttribute('aria-haspopup', 'dialog');
    button.textContent = 'Copia para el editor';
    button.addEventListener('click', openDialog);
    const tools = $('gpTools');
    if (tools) tools.appendChild(button); else anchor.parentNode.insertBefore(button, anchor.nextSibling);
  }

  root.GuioneroEditorCopy = Object.freeze({ ...api, current: currentCopy, open: openDialog, download: () => download(currentCopy()) });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
})(typeof window !== 'undefined' ? window : globalThis);
