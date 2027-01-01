/* Guionero · Deshacer y rehacer en el guion (Ctrl+Z y Ctrl+Mayús+Z; en Mac, con Cmd).
 *
 * El editor cambia líneas por su cuenta (pegar un guion, Enter, tipos de línea, punto automático) y el historial del
 * navegador no lo sabe: deshacía solo un trozo y dejaba el guion a medias. Aquí se guarda cómo estaba el guion
 * completo antes de cada cambio. Solo se tocan las líneas distintas; las imágenes y los comentarios siguen en su sitio.
 */
(() => {
  'use strict';
  const LIMIT = 200, PAUSE_MS = 1200, COMMENT_ATTR = 'data-comment-line';
  let script = null, now = null, undo = [], redo = [], lastKind = '', lastAt = 0, kind = '', restoring = false;

  // Cada línea se lee una vez y vale hasta que cambia (GuioneroRapido, en index.html).
  const fast = window.GuioneroRapido, lines = () => fast.lineas();
  const readLine = el => ({ t: el.dataset.type || 'ACTION', h: el.innerHTML, p: el.dataset.pageId || '', c: el.getAttribute(COMMENT_ATTR) || '' });
  const same = (a, b) => a.t === b.t && a.h === b.h;
  function caret() {
    const sel = window.getSelection();
    if (!sel?.rangeCount || !script.contains(sel.anchorNode)) return null;
    const list = lines(), i = list.indexOf(fast.bloque(sel.anchorNode));
    if (i < 0) return null;
    const r = document.createRange();
    r.selectNodeContents(list[i]); r.setEnd(sel.anchorNode, sel.anchorOffset);
    return { i, o: r.toString().length };
  }
  function capture() {
    const old = now?.lines || [];
    const list = fast.datos('deshacer', readLine).map((line, i) => {
      const prev = old[i];
      if (prev === line) return line;
      return prev && same(prev, line) && prev.p === line.p && prev.c === line.c ? prev : line; // Sin repetir en memoria lo que no cambió.
    });
    return { lines: list, caret: caret() };
  }
  const equal = (a, b) => a.lines.length === b.lines.length && a.lines.every((l, i) => l === b.lines[i] || same(l, b.lines[i]));
  const busy = () => restoring || !script || window.__guioneroProjectSwitchInProgress || window.__guioneroStudioRenderingScript;
  function reset() { undo = []; redo = []; lastKind = ''; kind = ''; now = script ? capture() : null; }

  // Se llama después de cada cambio. Lo que se escribe seguido cuenta como un solo paso, palabra por palabra.
  function record() {
    if (busy()) return;
    if (!now) { now = capture(); return; }
    const next = capture(), used = kind; kind = '';
    if (equal(now, next)) { next.caret = next.caret || now.caret; now = next; return; }
    const at = Date.now();
    const joined = used && used !== 'space' && used === lastKind && at - lastAt < PAUSE_MS && undo.length && now.lines.length === next.lines.length && now.caret?.i === next.caret?.i;
    if (!joined) { undo.push(now); if (undo.length > LIMIT) undo.shift(); }
    redo = []; now = next; lastKind = used === 'space' ? 'type' : used; lastAt = at;
  }

  function setCaret(pos) {
    const list = lines(); if (!list.length) return;
    const line = list[Math.min(pos?.i ?? list.length - 1, list.length - 1)];
    const range = document.createRange(), walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let left = pos ? pos.o : Infinity, node, last = null, placed = false;
    while ((node = walker.nextNode())) { last = node; if (left <= node.length) { range.setStart(node, left); placed = true; break; } left -= node.length; }
    if (!placed) { if (last) range.setStart(last, last.length); else range.selectNodeContents(line); }
    range.collapse(true);
    script.focus({ preventScroll: true });
    const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
    line.scrollIntoView({ block: 'nearest' });
  }
  function restore(state) {
    const els = lines(), cur = capture().lines, want = state.lines;
    let a = 0, z = 0;
    while (a < cur.length && a < want.length && same(cur[a], want[a])) a++;
    while (z < cur.length - a && z < want.length - a && same(cur[cur.length - 1 - z], want[want.length - 1 - z])) z++;
    const middle = els.slice(a, els.length - z), after = els[els.length - z] || null;
    want.slice(a, want.length - z).forEach((line, i) => {
      let el = middle[i];
      if (!el) {
        el = document.createElement('p');
        const last = middle[middle.length - 1] || els[a - 1];
        if (after) script.insertBefore(el, after); else if (last) last.after(el); else script.appendChild(el);
        middle.push(el);
      }
      window.GuioneroSetScriptLineMeta(el, line.t);
      if (el.innerHTML !== line.h) el.innerHTML = line.h;
      if (line.p) el.dataset.pageId = line.p;
      if (line.c) el.setAttribute(COMMENT_ATTR, line.c); else el.removeAttribute(COMMENT_ATTR);
    });
    middle.slice(want.length - z - a).forEach(el => el.remove());
  }
  function step(from, to, inputType) {
    record();
    if (busy() || !from.length) return;
    const target = from.pop();
    to.push(now);
    restoring = true;
    try {
      restore(target);
      setCaret(target.caret);
      const event = new InputEvent('input', { bubbles: true, inputType });
      event.__guioneroWritingAids = true; // Las ayudas de escritura no deben volver a corregir lo que se deshizo.
      script.dispatchEvent(event);
    } finally { restoring = false; }
    now = capture(); now.caret = target.caret; lastKind = ''; kind = '';
  }
  // Cambia todo el guion por estas líneas ({t, h, c}) en un solo paso de Ctrl+Z. Lo usan las versiones anteriores.
  function apply(want) {
    record();
    if (busy() || !want?.length) return false;
    undo.push(now); if (undo.length > LIMIT) undo.shift();
    redo = []; restoring = true;
    try {
      restore({ lines: want.map(l => ({ t: l.t, h: l.h, c: l.c || '', p: '' })) });
      const event = new InputEvent('input', { bubbles: true, inputType: 'insertReplacementText' });
      event.__guioneroWritingAids = true;
      script.dispatchEvent(event);
    } finally { restoring = false; }
    now = capture(); lastKind = ''; kind = '';
    return true;
  }
  // Lo último fue borrar una imagen: vuelve la imagen. Al escribir otra vez, manda el texto.
  const doUndo = () => { if (!window.GuioneroStudio?.undoScriptImageDelete?.()) step(undo, redo, 'historyUndo'); };
  const doRedo = () => step(redo, undo, 'historyRedo');

  function install() {
    script = document.getElementById('script');
    if (!script) return;
    const remember = () => { if (!busy() && now) now.caret = caret() || now.caret; };
    window.addEventListener('keydown', e => {
      if (!script.contains(e.target) || e.isComposing) return;
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && !e.altKey && (key === 'z' || key === 'y')) {
        e.preventDefault(); e.stopPropagation();
        // Ctrl+Y ya no rehace: aquí solo se evita que el navegador abra su historial.
        if (key === 'y') return;
        if (e.shiftKey) doRedo(); else doUndo();
        return;
      }
      if (!now) now = capture(); else remember();
    }, true);
    script.addEventListener('beforeinput', e => {
      if (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') { e.preventDefault(); e.stopPropagation(); (e.inputType === 'historyUndo' ? doUndo : doRedo)(); return; }
      if (!now) now = capture(); else remember();
      kind = /^insert(Text|CompositionText)$/.test(e.inputType) ? (/^\s/.test(e.data || '') ? 'space' : 'type') : /^deleteContent(Backward|Forward)$/.test(e.inputType) ? 'delete' : '';
    }, true);
    for (const name of ['paste', 'cut', 'drop']) script.addEventListener(name, () => { if (!now) now = capture(); else remember(); kind = ''; }, true);
    script.addEventListener('input', e => { if (!e.isComposing) record(); });
    script.addEventListener('compositionend', () => setTimeout(record, 0));
    window.addEventListener('guionero-script-dirty', () => { if (kind !== 'type' && kind !== 'space' && kind !== 'delete') record(); });
    // Otro guion, o cambios que llegaron de otro dispositivo: se empieza de nuevo para no pisarlos.
    window.addEventListener('guionero-project-activated', () => reset());
    window.GuioneroProjectLibraryAPI?.ready?.().then(() => { if (!undo.length) reset(); });
    window.GuioneroScriptUndo = Object.freeze({ mark: () => { if (!busy() && script) { if (!now) now = capture(); else now.caret = caret() || now.caret; } }, undo: doUndo, redo: doRedo, apply, canUndo: () => undo.length > 0, canRedo: () => redo.length > 0 });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})();
