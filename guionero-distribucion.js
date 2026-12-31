/* Guionero · cómo se reparte la pantalla en computadora (2026-12-30).
 *
 *   Izquierda  la columna de iconos y, al lado, el panel: el nombre del guion arriba, lo de cada sección en medio y las
 *              acciones de archivo con el guardado abajo del todo.
 *   Arriba     una sola fila: los menús, Script · Node · Paint, y Exportar.
 *   Centro     la barra de escritura, del mismo ancho que la hoja y pegada encima (se arma en guionero-panel.js).
 *
 * No hay controles repetidos: los menús pulsan los mismos botones de siempre, y las piezas se mueven de sitio sin
 * cambiar de id. Con la ventana por debajo de 651 px, y en teléfonos y tabletas, todo vuelve a su lugar de antes.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id), body = document.body;
  const sidebar = $('sidebar'), panel = $('gpMain'), topbar = document.querySelector('.topbar'), tabs = document.querySelector('.studio-tabs');
  if (!sidebar || !panel || !topbar || !tabs || body.classList.contains('guionero-mobile-device')) return;
  const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
  const heading = topbar.querySelector('.doc-heading'), actions = topbar.querySelector('.top-actions');

  /* ---------- Panel: se cierra para dejar la hoja sola ---------- */
  const CLOSED = 'guionero_panel_cerrado';
  const remember = v => { try { v ? localStorage.setItem(CLOSED, '1') : localStorage.removeItem(CLOSED); } catch { /* sin memoria */ } };
  const isClosed = () => body.classList.contains('guionero-panel-closed');
  function setPanel(open) {
    if (open === !isClosed()) return;
    body.classList.toggle('guionero-panel-closed', !open);
    remember(!open);
    window.dispatchEvent(new Event('resize'));
  }
  const fold = make('button', { type: 'button', id: 'panelFoldBtn', className: 'gd-fold', title: 'Ocultar panel' });
  fold.setAttribute('aria-label', 'Ocultar panel');
  fold.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m11 6-6 6 6 6M18 6l-6 6 6 6"/></svg>';
  fold.addEventListener('click', () => { setPanel(false); sidebar.querySelector('.gp-tab[aria-selected="true"]')?.focus({ preventScroll: true }); });
  const top = make('div', { className: 'gd-top' });
  sidebar.querySelector('.gp-rail')?.addEventListener('click', e => { if (e.target.closest('.gp-tab')) setPanel(true); });

  /* ---------- Los guiones, a la vista ---------- */
  const select = $('savedScriptSelect'), title = $('mainTitle');
  const list = make('div', { className: 'gd-list', id: 'gdProjects' });
  list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Mis guiones');
  const listHead = make('h2', { className: 'gd-head', textContent: 'Mis guiones' });
  for (const el of [listHead, list]) el.dataset.gpIn = 'proyecto';
  let listFrame = 0;
  const listSoon = () => { if (!listFrame) listFrame = requestAnimationFrame(paintList); };
  function paintList() {
    listFrame = 0;
    const active = window.GuioneroProjectLibraryAPI?.activeId?.() || select?.value;
    const rows = [...(select?.options || [])].filter(o => o.value && !o.value.startsWith('__') && o.dataset.name).map(o => ({ id: o.value, name: o.value === active && title.value.trim() || o.dataset.name, meta: o.dataset.meta || '' }));
    const key = JSON.stringify([active, rows]);
    if (list.dataset.key === key) return;
    list.dataset.key = key;
    list.replaceChildren(...rows.map(r => {
      const b = make('button', { type: 'button', className: 'gd-project', title: r.name }, make('span', { className: 'gd-project-name', textContent: r.name }), make('small', { textContent: r.meta }));
      b.dataset.translationProtect = 'true'; b.dataset.id = r.id;
      if (r.id === active) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => { if (r.id === window.GuioneroProjectLibraryAPI?.activeId?.()) return; select.value = r.id; select.dispatchEvent(new Event('change', { bubbles: true })); });
      return b;
    }));
    list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
  }
  if (select) {
    new MutationObserver(listSoon).observe(select, { childList: true, subtree: true, characterData: true, attributes: true });
    select.addEventListener('change', listSoon); title?.addEventListener('input', listSoon);
    window.addEventListener('guionero-script-rendered', listSoon);
  }

  /* ---------- Menús ---------- */
  const press = id => () => $(id)?.click();
  const type = kind => () => document.querySelector('.script-rail [data-script-type="' + kind + '"]')?.click();
  const script = () => $('paneScript')?.classList.contains('active');
  const usable = id => { const b = $(id); return !!b && !b.hidden; };
  const inScript = (label, run, hint) => ({ label, run, hint, off: () => !script() });
  const button = (label, id, hint) => ({ label, run: press(id), hint, gone: () => !usable(id) });
  const dark = () => body.dataset.theme === 'dark';
  const MENUS = {
    Archivo: () => [
      button('Nuevo guion', 'newScriptBtn'), button('Abrir archivo', 'projectImportBtn'), null,
      button('Guardar ahora', 'projectSaveBtn', 'Ctrl+S'), button('Guardar como', 'projectSaveAsBtn'), button('Google Drive', 'googleDriveBtn'), null,
      button('Exportar PDF', 'pdfBtn'), button('Exportar EPUB', 'epubBtn'), button('Exportar Fountain', 'fountainBtn'), null,
      button('Versiones anteriores', 'guioneroVersionesBtn')],
    Editar: () => [
      inScript('Deshacer', press('scriptUndoBtn'), 'Ctrl+Z'), inScript('Rehacer', press('scriptRedoBtn'), 'Ctrl+Y'), null,
      inScript('Buscar y reemplazar', press('guioneroBuscarBtn'), 'Ctrl+F')],
    Formato: () => [
      ...[['Escena', 'SCENE'], ['Acción', 'ACTION'], ['Personaje', 'CHARACTER'], ['Parentética', 'PARENTHETICAL'], ['Diálogo', 'DIALOGUE'], ['Transición', 'TRANSITION'], ['Intro', 'INTRO']].map(([l, k]) => inScript(l, type(k))), null,
      inScript('Negrita', press('scriptBoldBtn'), 'Ctrl+B'), inScript('Agregar imagen', press('scriptImageBtn'))],
    Ver: () => [
      ...[['Script', 'tabScript'], ['Node', 'tabNote'], ['Paint', 'tabPaint']].map(([l, id]) => ({ label: l, run: press(id), on: $(id)?.getAttribute('aria-selected') === 'true' })), null,
      { label: dark() ? 'Modo claro' : 'Modo oscuro', run: press('themeBtn') },
      { label: isClosed() ? 'Mostrar panel' : 'Ocultar panel', run: () => setPanel(isClosed()) }],
    Herramientas: () => [
      button('Estructura', 'guioneroStructureBtn'), button('Teleprompter', 'guioneroTeleprompterBtn'), button('Lista de edición', 'guioneroEditListBtn'), button('Copia para el editor', 'editorCopyBtn'), null,
      button('Configuración', 'guioneroSettingsBtn')],
    Ayuda: () => [
      { label: 'Cómo funciona Guionero', run: () => window.GuioneroBienvenida?.tour(), gone: () => !window.GuioneroBienvenida }]
  };
  const bar = make('div', { id: 'guioneroMenubar', className: 'gd-menubar' });
  bar.setAttribute('role', 'menubar'); bar.setAttribute('aria-label', 'Menús de Guionero');
  const drop = make('div', { className: 'gd-menu', hidden: true });
  drop.setAttribute('role', 'menu');
  let opener = null;
  const heads = Object.keys(MENUS).map((name, i) => {
    const b = make('button', { type: 'button', className: 'gd-menu-head', textContent: name, tabIndex: i ? -1 : 0 });
    b.dataset.menu = name;
    b.setAttribute('role', 'menuitem'); b.setAttribute('aria-haspopup', 'menu'); b.setAttribute('aria-expanded', 'false');
    b.addEventListener('mousedown', e => e.preventDefault()); // El cursor del guion se queda donde está.
    b.addEventListener('click', () => opener === b ? close() : open(b));
    b.addEventListener('pointerenter', e => { if (opener && opener !== b && e.pointerType === 'mouse') open(b); });
    return b;
  });
  bar.append(...heads);
  function close(focusHead) {
    if (!opener) return;
    const was = opener; opener = null;
    was.setAttribute('aria-expanded', 'false'); drop.hidden = true;
    if (focusHead) was.focus({ preventScroll: true });
  }
  function open(head, focusFirst) {
    close();
    const rows = MENUS[head.dataset.menu]().filter(r => !r?.gone?.());
    drop.replaceChildren(...rows.filter((r, i) => r || (i && rows[i + 1])).map(r => {
      if (!r) { const line = make('div', { className: 'gd-menu-line' }); line.setAttribute('role', 'separator'); return line; }
      const b = make('button', { type: 'button', tabIndex: -1, disabled: !!r.off?.() }, make('span', { textContent: r.label }));
      b.setAttribute('role', 'menuitem');
      if (r.on) b.setAttribute('aria-current', 'true');
      if (r.hint) b.append(make('kbd', { textContent: r.hint }));
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => { close(); r.run(); });
      return b;
    }));
    drop.setAttribute('aria-label', head.textContent);
    opener = head; head.setAttribute('aria-expanded', 'true'); drop.hidden = false;
    const r = head.getBoundingClientRect();
    drop.style.left = Math.max(8, Math.min(r.left, innerWidth - drop.offsetWidth - 8)) + 'px';
    drop.style.top = r.bottom + 5 + 'px';
    drop.style.maxHeight = innerHeight - r.bottom - 16 + 'px';
    if (focusFirst) drop.querySelector('button:not(:disabled)')?.focus();
  }
  const step = (items, at, by) => items[(at + by + items.length) % items.length];
  function keys(e) {
    const inside = drop.contains(e.target), head = inside ? opener : e.target.closest?.('.gd-menu-head');
    if (!head) return;
    const items = [...drop.querySelectorAll('button:not(:disabled)')];
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = step(heads, heads.indexOf(head), e.key === 'ArrowRight' ? 1 : -1), was = !!opener;
      heads.forEach(h => { h.tabIndex = h === next ? 0 : -1; });
      next.focus(); if (was) open(next, inside);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (inside) step(items, items.indexOf(e.target), e.key === 'ArrowDown' ? 1 : -1)?.focus(); else open(head, true);
    } else if (e.key === 'Escape' && opener) close(true);
    else if (e.key === 'Tab') { close(); return; }
    else return;
    e.preventDefault(); e.stopPropagation();
  }
  bar.addEventListener('keydown', keys); drop.addEventListener('keydown', keys);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && opener) { e.preventDefault(); e.stopPropagation(); close(drop.contains(document.activeElement)); } }, true);
  document.addEventListener('pointerdown', e => { if (opener && !drop.contains(e.target) && !bar.contains(e.target)) close(); }, true);
  window.addEventListener('blur', () => close());

  /* ---------- La barra de escritura mide lo mismo que la hoja ---------- */
  const rail = $('scriptRail'), desk = rail?.parentElement, sheet = $('workspace');
  // Las hojas sueltas viven dentro de #paper: se mira la hoja que se ve, no el contenedor.
  function fitRail() {
    if (!rail || !body.classList.contains('guionero-desk')) return;
    const page = $('paper').getBoundingClientRect(), box = desk.getBoundingClientRect();
    if (!page.width || !box.width) return;
    rail.style.width = page.width + 'px'; rail.style.marginLeft = page.left - box.left + 'px';
  }
  if (rail && window.ResizeObserver) { const seen = new ResizeObserver(fitRail); seen.observe($('paper')); seen.observe(sheet); }

  /* ---------- Cada pieza a su sitio según el ancho ---------- */
  const wide = window.matchMedia('(min-width:651px)');
  function place() {
    const on = wide.matches;
    close();
    body.classList.toggle('guionero-desk', on);
    if (on) {
      top.append(heading, fold); panel.prepend(top, listHead, list);
      topbar.prepend(bar, tabs);
      try { body.classList.toggle('guionero-panel-closed', localStorage.getItem(CLOSED) === '1'); } catch { /* sin memoria */ }
      listSoon(); fitRail();
    } else {
      body.classList.remove('guionero-panel-closed');
      topbar.prepend(heading); topbar.after(tabs);
      top.remove(); listHead.remove(); list.remove(); bar.remove();
      if (rail) rail.style.width = rail.style.marginLeft = '';
    }
  }
  body.append(drop);
  place();
  wide.addEventListener('change', place);
  window.GuioneroDistribucion = Object.freeze({ setPanel, isClosed, fitRail });
})();
