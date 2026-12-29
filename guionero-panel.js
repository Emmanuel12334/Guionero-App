/* Guionero · panel lateral por secciones.
 *
 * El HTML del panel está en index.html y su aspecto en guionero-panel.css. Aquí se cambia de sección, se
 * abre la cuenta desde el panel y el punto de Proyecto muestra si todo está guardado.
 * Con una cuenta abierta lo que cuenta es si llegó a la cuenta (menos de un segundo después de escribir). El aviso
 * «No guardado» habla de la biblioteca del navegador, que se guarda cada 20 minutos: con cuenta solo confundía.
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

  window.GuioneroPanel = Object.freeze({ show, current: () => sidebar.dataset.gp });
})();
