/* Guionero · Buscar y reemplazar en el guion (Ctrl+F y Ctrl+H; en Mac, con Cmd; o Herramientas).
 *
 * Busca sin fijarse en mayúsculas ni tildes. Al reemplazar respeta cómo estaba escrito: MARTA → LUCÍA, Marta → Lucía.
 * Lo encontrado se pinta con CSS.highlights, sin tocar el guion. «Todo» es un solo paso de Ctrl+Z y antes guarda una
 * versión (guionero-versiones.js). Las reglas de texto (find, matchCase) también corren en Node para probarlas.
 */
(root => {
  'use strict';
  // Quita la tilde de cada letra sin cambiar el largo del texto, para que las posiciones valgan en el original.
  const fold = s => [...String(s)].map(c => { const f = c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); return f.length === c.length ? f : c; }).join('');
  const isWord = c => !!c && /[\p{L}\p{N}_]/u.test(c);
  function find(text, query, whole) {
    const t = fold(text), q = fold(query), out = [];
    if (!q) return out;
    for (let at = t.indexOf(q); at >= 0; at = t.indexOf(q, at + q.length)) {
      const end = at + q.length;
      if (whole && (isWord(q[0]) && isWord(t[at - 1]) || isWord(q.at(-1)) && isWord(t[end]))) continue;
      out.push([at, end]);
    }
    return out;
  }
  function matchCase(found, next) {
    const letters = found.replace(/[^\p{L}]/gu, ''), up = s => s.toLocaleUpperCase('es');
    if (letters.length > 1 && letters === up(letters)) return up(next);
    const first = found.search(/\p{L}/u);
    return first >= 0 && found[first] === up(found[first]) && found[first] !== found[first].toLocaleLowerCase('es') ? next.replace(/\p{L}/u, up) : next;
  }
  const api = { find, matchCase };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root) return;

  const doc = root.document, $ = id => doc.getElementById(id);
  const T = (es, en) => doc.documentElement.lang === 'en' ? en : es;
  let bar = null, hits = [], at = -1, timer = 0;

  const lines = () => [...$('script').children].filter(el => el.classList.contains('script-line'));
  function rangeIn(line, from, to) {
    const range = doc.createRange(), walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let pos = 0, node, started = false;
    while ((node = walker.nextNode())) {
      const end = pos + node.length;
      if (!started && from < end) { range.setStart(node, from - pos); started = true; }
      if (started && to <= end) { range.setEnd(node, to - pos); return range; }
      pos = end;
    }
    return null;
  }
  const query = () => $('gbFind').value, whole = () => $('gbWhole').checked;

  function paint() {
    if (!root.CSS?.highlights || !root.Highlight) return;
    const ranges = hits.map(h => rangeIn(h.line, h.from, h.to));
    root.CSS.highlights.set('guionero-buscar', new root.Highlight(...ranges.filter((r, i) => r && i !== at)));
    root.CSS.highlights.set('guionero-buscar-actual', new root.Highlight(...(ranges[at] ? [ranges[at]] : [])));
  }
  function search(keep) {
    const old = hits[at];
    hits = lines().flatMap(line => find(line.textContent, query(), whole()).map(([from, to]) => ({ line, from, to })));
    const near = keep && old ? hits.findIndex(h => h.line === old.line ? h.from >= old.from : !!(old.line.compareDocumentPosition(h.line) & 4)) : 0;
    at = hits.length ? Math.max(0, near) : -1;
    let note = !query() ? '' : hits.length ? (at + 1) + T(' de ', ' of ') + hits.length : T('No está', 'Not found');
    if (query() && !hits.length && whole()) {
      const inside = lines().reduce((n, l) => n + find(l.textContent, query(), false).length, 0);
      if (inside) note = T('Solo dentro de otras palabras: ', 'Only inside other words: ') + inside;
    }
    $('gbCount').textContent = note;
    for (const id of ['gbPrev', 'gbNext', 'gbOne', 'gbAll']) $(id).disabled = !hits.length;
    paint();
  }
  function show() {
    const hit = hits[at]; if (!hit) return;
    $('gbCount').textContent = (at + 1) + T(' de ', ' of ') + hits.length;
    paint();
    hit.line.scrollIntoView({ block: 'center' });
  }
  function go(step) { if (hits.length) { at = (at + step + hits.length) % hits.length; show(); } }

  function swap(hit) {
    const range = rangeIn(hit.line, hit.from, hit.to); if (!range) return;
    const text = matchCase(range.toString(), $('gbReplace').value);
    if (range.startContainer === range.endContainer) range.startContainer.replaceData(range.startOffset, range.endOffset - range.startOffset, text);
    else { range.deleteContents(); range.insertNode(doc.createTextNode(text)); hit.line.normalize(); }
  }
  function changed() {
    const event = new Event('input', { bubbles: true });
    event.__guioneroWritingAids = true; // Lo reemplazado queda tal cual: sin punto ni mayúscula automáticos.
    $('script').dispatchEvent(event);
  }
  function replaceOne() {
    if (!hits[at]) return;
    const hit = hits[at];
    root.GuioneroScriptUndo?.mark(); swap(hit); changed();
    hits[at] = { ...hit, from: hit.from + $('gbReplace').value.length }; // Sigue después de lo cambiado.
    search(true); show();
  }
  function replaceAll() {
    const n = hits.length; if (!n) return;
    root.GuioneroVersiones?.save(T('Antes de reemplazar «', 'Before replacing “') + query() + T('»', '”'));
    root.GuioneroScriptUndo?.mark();
    for (const hit of hits.slice().reverse()) swap(hit); // De atrás hacia delante: las posiciones de antes no se mueven.
    changed(); search(false);
    $('gbCount').textContent = n === 1 ? T('1 cambio', '1 change') : n + T(' cambios', ' changes');
  }

  function build() {
    bar = doc.createElement('div');
    bar.id = 'guioneroBuscar'; bar.className = 'gb-bar'; bar.setAttribute('role', 'search'); bar.dataset.translationProtect = 'true';
    bar.innerHTML = '<div class="gb-row"><input id="gbFind" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"><span id="gbCount" role="status"></span><button type="button" id="gbPrev">↑</button><button type="button" id="gbNext">↓</button><button type="button" id="gbClose">×</button></div>' +
      '<div class="gb-row"><input id="gbReplace" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><button type="button" id="gbOne"></button><button type="button" id="gbAll"></button></div>' +
      '<label class="gb-whole"><input type="checkbox" id="gbWhole"><span></span></label>';
    $('paneScript').prepend(bar);
    $('gbFind').addEventListener('input', () => { search(false); show(); });
    $('gbWhole').addEventListener('change', () => { search(false); show(); });
    $('gbPrev').addEventListener('click', () => go(-1));
    $('gbNext').addEventListener('click', () => go(1));
    $('gbOne').addEventListener('click', replaceOne);
    $('gbAll').addEventListener('click', replaceAll);
    $('gbClose').addEventListener('click', close);
    bar.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      else if (e.key === 'Enter' && e.target.id === 'gbFind') { e.preventDefault(); go(e.shiftKey ? -1 : 1); }
      else if (e.key === 'Enter' && e.target.id === 'gbReplace') { e.preventDefault(); replaceOne(); }
    });
    new MutationObserver(() => { if (bar.hidden) return; clearTimeout(timer); timer = setTimeout(() => { if (hits.some(h => !h.line.isConnected) || hits.length !== lines().reduce((n, l) => n + find(l.textContent, query(), whole()).length, 0)) search(true); }, 250); })
      .observe($('script'), { childList: true, subtree: true, characterData: true });
  }
  function labels() {
    const put = (id, text) => { $(id).title = text; $(id).setAttribute('aria-label', text); };
    for (const [id, text] of [['gbFind', T('Buscar en el guion', 'Find in script')], ['gbReplace', T('Cambiar por', 'Replace with')]]) { $(id).placeholder = text; $(id).setAttribute('aria-label', text); }
    put('gbPrev', T('Anterior', 'Previous')); put('gbNext', T('Siguiente', 'Next')); put('gbClose', T('Cerrar', 'Close'));
    $('gbOne').textContent = T('Cambiar', 'Replace'); $('gbAll').textContent = T('Cambiar todo', 'Replace all');
    bar.querySelector('.gb-whole span').textContent = T('Solo palabras enteras', 'Whole words only');
  }
  function open(options = {}) {
    $('sidebar')?.classList.remove('open');
    if (!$('paneScript').classList.contains('active')) $('tabScript').click();
    if (!bar) { build(); $('gbWhole').checked = true; }
    bar.hidden = false; labels();
    const picked = String(root.getSelection?.() || '').trim();
    if (options.text) { $('gbFind').value = options.text; $('gbReplace').value = ''; $('gbWhole').checked = true; }
    else if (picked && picked.length < 60 && !picked.includes('\n')) $('gbFind').value = picked;
    const field = $(options.text || options.replace && query() ? 'gbReplace' : 'gbFind');
    field.focus(); field.select();
    search(false); show();
  }
  function close() {
    if (!bar || bar.hidden) return;
    const hit = hits[at]; bar.hidden = true; hits = []; at = -1; paint();
    if (hit?.line.isConnected && !doc.body.classList.contains('guionero-mobile-device')) { const r = rangeIn(hit.line, hit.from, hit.to); if (r) { $('script').focus({ preventScroll: true }); const s = root.getSelection(); s.removeAllRanges(); s.addRange(r); } }
  }
  function install() {
    if (!$('script') || !$('paneScript')) return;
    root.addEventListener('keydown', e => {
      const key = e.key.toLowerCase();
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || key !== 'f' && key !== 'h' || key === 'h' && e.metaKey) return; // Cmd+H oculta la ventana en Mac.
      if (!$('paneScript').classList.contains('active') || doc.querySelector('[role="dialog"][aria-modal="true"]')?.getClientRects().length) return;
      e.preventDefault(); open({ replace: key === 'h' });
    });
    root.addEventListener('guionero-project-activated', e => { if (!e.detail?.live) close(); });
    const button = doc.createElement('button');
    button.type = 'button'; button.id = 'guioneroBuscarBtn'; button.className = 'outline-button'; button.textContent = 'Buscar y reemplazar';
    button.addEventListener('click', () => open());
    $('gpTools')?.prepend(button);
  }
  root.GuioneroBuscar = Object.freeze({ ...api, open, close });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})(typeof window !== 'undefined' ? window : null);
