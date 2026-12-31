/* Guionero · panel lateral por secciones.
 *
 * El HTML del panel está en index.html y su aspecto en guionero-panel.css. Aquí se cambia de sección, se
 * abre la cuenta desde el panel y un punto rojo en Proyecto avisa si algo no se pudo guardar.
 * Con una cuenta abierta lo que cuenta es si llegó a la cuenta (menos de un segundo después de escribir). El aviso
 * «No guardado» habla de la biblioteca del navegador, que se guarda a los segundos de parar: con cuenta solo confundía.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const sidebar = $('sidebar'), main = $('gpMain');
  if (!sidebar || !main) return;
  const tabs = [...sidebar.querySelectorAll('[data-gp-tab]')];

  function show(name) {
    const tab = tabs.find(t => t.dataset.gpTab === name);
    if (!tab) return false;
    if (sidebar.dataset.gp !== name) {
      const search = $('navSearch');
      if (search?.value) { search.value = ''; search.dispatchEvent(new Event('input', { bubbles: true })); }
      sidebar.dataset.gp = name;
      main.scrollTop = 0;
    }
    for (const t of tabs) {
      t.setAttribute('aria-selected', String(t === tab));
      t.tabIndex = t === tab ? 0 : -1;
    }
    main.setAttribute('aria-labelledby', tab.id);
    return true;
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => show(tab.dataset.gpTab));
    tab.addEventListener('keydown', e => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length];
      show(next.dataset.gpTab); next.focus();
    });
  });
  show(sidebar.dataset.gp || 'proyecto');

  // «Mi cuenta» abre la misma ventana que el botón de arriba. Sin cuenta configurada, no sale.
  const CLOUD_TEXT = { saved: 'Guardado en tu cuenta', saving: 'Guardando en tu cuenta…' };
  const row = $('gpAccountBtn'), cloud = $('gpCloud'), dot = $('gpSaveDot'), hint = $('gpToolsHint');
  const accountButton = () => { const b = $('guioneroAccountBtn'); return b?.isConnected ? b : null; };
  row?.addEventListener('click', () => { sidebar.classList.remove('open'); accountButton()?.click(); });

  function sync() {
    const account = accountButton(), saved = $('scriptSaveIndicator');
    if (row) row.hidden = !account;
    const state = account?.dataset.state || '', live = /^(synced|saving|offline|error)$/.test(state);
    const next = live ? (state === 'synced' ? 'saved' : state === 'saving' ? 'saving' : 'error')
      : saved?.classList.contains('is-error') ? 'error' : saved && !saved.classList.contains('is-saved') ? 'saving' : 'saved';
    if (cloud) {
      cloud.hidden = !live;
      cloud.dataset.state = next;
      const text = CLOUD_TEXT[next] || (account?.title || '').split(' · ')[0], label = cloud.querySelector('span');
      if (live && label.dataset.text !== text) { label.dataset.text = text; label.textContent = text; }
    }
    if (dot && dot.dataset.state !== next) dot.dataset.state = next;
    const production = $('guioneroProductionActions');
    if (hint) hint.hidden = !!production && ![...production.children].some(b => b.hidden);
  }
  const watch = new MutationObserver(sync);
  const actions = document.querySelector('.top-actions');
  if (actions) watch.observe(actions, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-state'] });
  if ($('scriptSaveIndicator')) watch.observe($('scriptSaveIndicator'), { attributes: true, attributeFilter: ['class'] });
  if ($('gpTools')) watch.observe($('gpTools'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  sync();

  // Menú Exportar.
  const host = $('exportMenuHost'), button = $('exportBtn'), menu = $('exportMenu');
  if (host && button && menu) {
    const open = on => { menu.hidden = !on; button.setAttribute('aria-expanded', String(on)); if (on) menu.querySelector('button').focus({ preventScroll: true }); };
    button.addEventListener('click', () => open(menu.hidden));
    menu.addEventListener('click', e => { if (e.target.closest('button')) open(false); });
    $('exportFileBtn')?.addEventListener('click', () => $('projectSaveAsBtn')?.click());
    document.addEventListener('pointerdown', e => { if (!menu.hidden && !host.contains(e.target)) open(false); }, true);
    host.addEventListener('keydown', e => {
      if (menu.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); open(false); button.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...menu.querySelectorAll('button')], at = items.indexOf(document.activeElement);
      items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    });
  }

  /* Barra de escritura en computadora (2026-12-30): vive encima de la hoja, fuera de lo que se desplaza, así siempre está a la vista.
     Lleva los mismos tipos de línea que el recuadro de Enter y, a la derecha, deshacer, rehacer, negrita, sombreado e imagen.
     Su aspecto y su ancho están en guionero-distribucion.css/js. */
  const pane = $('paneScript'), sheet = $('workspace'), script = $('script'), format = $('scriptFormatToolbar');
  if (pane && sheet && script && format && !document.body.classList.contains('guionero-mobile-device')) {
    const make = (tag, props, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids); return el; };
    const rail = make('div', { id: 'scriptRail', className: 'script-rail' });
    rail.setAttribute('role', 'toolbar'); rail.setAttribute('aria-label', 'Barra de escritura');
    const types = make('div', { className: 'script-rail-types' });
    const lineNow = () => {
      const sel = window.getSelection();
      const at = sel?.rangeCount && script.contains(sel.anchorNode) ? sel.anchorNode : null;
      return (at?.nodeType === 1 ? at : at?.parentElement)?.closest?.('.script-line') || null;
    };
    let markFrame = 0, marked = null;
    const markSoon = () => { if (!markFrame) markFrame = requestAnimationFrame(mark); };
    const mark = () => {
      markFrame = 0;
      const type = (lineNow() || window.GuioneroStudio?.scriptSpot?.())?.dataset.type;
      if (type === marked) return;
      marked = type;
      types.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.scriptType === type)));
    };
    // Si el cursor no está en el guion, se vuelve a la última línea donde se escribió.
    const backToLine = () => {
      if (lineNow()) return;
      const line = window.GuioneroStudio?.scriptSpot?.(); if (!line) return;
      script.focus({ preventScroll: true });
      const r = document.createRange(); r.selectNodeContents(line); r.collapse(false);
      const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    };
    for (const [type, label] of [['SCENE', 'Escena'], ['ACTION', 'Acción'], ['CHARACTER', 'Personaje'], ['PARENTHETICAL', 'Parentética'], ['DIALOGUE', 'Diálogo'], ['TRANSITION', 'Transición'], ['INTRO', 'Intro']]) {
      const b = make('button', { type: 'button', title: 'Convertir la línea en ' + label.toLowerCase() }, make('span', { className: 'mobile-tool-icon' }), make('span', { className: 'script-rail-label', textContent: label }));
      b.dataset.scriptType = type;
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => { backToLine(); window.GuioneroScriptUndo?.mark?.(); window.GuioneroApplyScriptElementType?.(type); mark(); });
      types.append(b);
    }
    const history = (id, title, path, run) => {
      const b = make('button', { type: 'button', id, title });
      b.setAttribute('aria-label', title);
      b.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + path + '"/></svg>';
      b.addEventListener('mousedown', e => e.preventDefault());
      b.addEventListener('click', () => { const api = window.GuioneroScriptUndo; if (api) { run(api); mark(); } });
      return b;
    };
    format.prepend(
      history('scriptUndoBtn', 'Deshacer (Ctrl+Z)', 'M8 5 4 9l4 4M4.500 9H14a5.500 5.500 0 0 1 0 11h-3', api => api.undo()),
      history('scriptRedoBtn', 'Rehacer (Ctrl+Shift+Z)', 'm16 5 4 4-4 4M19.500 9H10a5.500 5.500 0 0 0 0 11h3', api => api.redo())
    );
    // «Incluir sombreado al exportar» va con los colores: es donde se usa.
    const shadeLabel = $('scriptShadeExport')?.closest('label'), palette = format.querySelector('.shade-palette');
    if (shadeLabel && palette) palette.append(shadeLabel);
    rail.append(types, format);
    const row = make('div', { className: 'script-desk' });
    pane.insertBefore(row, sheet); row.append(rail, sheet);
    document.addEventListener('selectionchange', markSoon);
    script.addEventListener('input', markSoon);
    window.addEventListener('guionero-script-rendered', markSoon);
    mark();
  }

  window.GuioneroPanel = Object.freeze({ show, current: () => sidebar.dataset.gp });
})();
