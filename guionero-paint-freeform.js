/* Guionero Paint: pizarra libre con galería de lienzos.
   Esta capa solo cambia la interfaz de Paint. Usa los controles originales
   (que siguen existiendo, ocultos) y window.GuioneroStudio, así que guardar,
   capas, deshacer y "Enviar a Node" siguen funcionando igual que antes. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pane = $('panePaint');
  const work = $('paintWorkarea');
  const viewport = $('paintViewport');
  const studio = () => window.GuioneroStudio;
  if (!pane || !work || !viewport || !studio() || pane.dataset.freeform === 'true') return;
  pane.dataset.freeform = 'true';

  const storage = window.__guioneroSafeStorage || { getItem: () => null, setItem: () => {} };
  const read = (key, fallback) => { try { return storage.getItem(key) ?? fallback; } catch (_) { return fallback; } };
  const write = (key, value) => { try { storage.setItem(key, value); } catch (_) {} };
  const PREF = 'guionero_paint_freeform_';

  /* ---------- iconos ---------- */
  const svg = (body, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  const ICON = {
    back: svg('<path d="M15 4l-8 8 8 8"/>'),
    dots: svg('<circle cx="5" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.6" fill="currentColor" stroke="none"/>'),
    undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'),
    redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>'),
    share: svg('<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5v10h14V11h-1"/>'),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7"/>', 30),
    pen: svg('<circle cx="12" cy="12" r="9.5"/><path d="M9 17l3-9 3 9"/><path d="M10 14h4"/>'),
    text: svg('<path d="M3 7V5h3M18 5h3v2M21 17v2h-3M6 19H3v-2"/><path d="M9 16l3-8 3 8"/><path d="M10.2 13.4h3.6"/>'),
    clip: svg('<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.2-8.2a3.3 3.3 0 0 1 4.7 4.7l-8.1 8.1a1.7 1.7 0 0 1-2.4-2.4l7.4-7.4"/>'),
    compose: svg('<path d="M12 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="M17.5 2.5a2.1 2.1 0 0 1 3 3L12 14l-4 1 1-4z"/>'),
    library: svg('<rect x="5" y="8" width="14" height="13" rx="2"/><path d="M7 5h10M9 2h6"/>'),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16"/>', 20),
    grid: svg('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1" fill="currentColor"/><circle cx="4.5" cy="12" r="1" fill="currentColor"/><circle cx="4.5" cy="18" r="1" fill="currentColor"/>'),
    sort: svg('<path d="M6 9l6 6 6-6"/>'),
    tick: svg('<path d="M5 12.5l4.5 4.5L19 7"/>', 18),
    note: svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>'),
    table: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M3 14.5h18M9 5v14M15 5v14"/>'),
    photo: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-7 8"/>'),
    camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    rename: svg('<path d="M4 20l4-1 11-11-3-3L5 16z"/>'),
    copy: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
    trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
    layers: svg('<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>'),
    fit: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    zoomIn: svg('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16M8 11h6M11 8v6"/>'),
    zoomOut: svg('<circle cx="11" cy="11" r="7"/><path d="M20.5 20.5L16 16M8 11h6"/>'),
    dotsGrid: svg('<circle cx="6" cy="6" r="1" fill="currentColor"/><circle cx="12" cy="6" r="1" fill="currentColor"/><circle cx="18" cy="6" r="1" fill="currentColor"/><circle cx="6" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="18" cy="12" r="1" fill="currentColor"/><circle cx="6" cy="18" r="1" fill="currentColor"/><circle cx="12" cy="18" r="1" fill="currentColor"/><circle cx="18" cy="18" r="1" fill="currentColor"/>'),
    eraserAll: svg('<path d="M4 20h16"/><path d="M6 16l9-11 5 4-8 7z"/>'),
    node: svg('<circle cx="6" cy="12" r="3"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8.7 10.7l6.6-3.4M8.7 13.3l6.6 3.4"/>'),
    embed: svg('<path d="M5 4h14M5 20h14"/><rect x="7" y="8" width="10" height="8" rx="1.500"/>'),
    refresh: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    download: svg('<path d="M12 3v12M7 10l5 5 5-5"/><path d="M5 21h14"/>'),
    line: svg('<path d="M5 19L19 5"/>'),
    rect: svg('<rect x="4" y="6" width="16" height="12" rx="1"/>'),
    ellipse: svg('<ellipse cx="12" cy="12" rx="9" ry="6.5"/>'),
    flip: svg('<path d="M12 3v18"/><path d="M8 7L3 12l5 5zM16 7l5 5-5 5z"/>'),
    front: svg('<rect x="9" y="9" width="11" height="11" rx="1.5" fill="currentColor" fill-opacity=".25"/><path d="M4 15V5a1 1 0 0 1 1-1h10"/>'),
    back2: svg('<rect x="4" y="4" width="11" height="11" rx="1.5" fill="currentColor" fill-opacity=".25"/><path d="M20 9v10a1 1 0 0 1-1 1H9"/>'),
    sliders: svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>')
  };

  /* ---------- estructura ---------- */
  const el = (tag, attrs = {}, html = '') => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value === null || value === undefined) continue;
      node.setAttribute(key, value === true ? '' : String(value));
    }
    if (html) node.innerHTML = html;
    return node;
  };
  const iconButton = (id, icon, label, extra = '') => {
    const button = el('button', { type: 'button', id, class: 'pf-icon-button ' + extra, 'aria-label': label, title: label }, ICON[icon] || icon);
    return button;
  };

  const gallery = el('section', { id: 'pfGallery', class: 'pf-gallery', 'aria-label': 'Todos los lienzos' });
  const galleryTop = el('div', { class: 'pf-gallery-top' });
  const galleryMenuBtn = iconButton('pfGalleryMenuBtn', 'dots', 'Opciones de la galería', 'pf-round');
  galleryTop.append(galleryMenuBtn);
  const galleryTitle = el('h2', { class: 'pf-gallery-title' });
  galleryTitle.textContent = 'Todos los lienzos';
  const boardList = el('div', { id: 'pfBoardList', class: 'pf-board-list', role: 'list' });
  const emptyText = el('p', { id: 'pfGalleryEmpty', class: 'pf-gallery-empty', hidden: true });
  const galleryBottom = el('div', { class: 'pf-gallery-bottom' });
  const searchWrap = el('label', { class: 'pf-search' }, ICON.search);
  const searchInput = el('input', { id: 'pfSearch', type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar lienzos', autocomplete: 'off', enterkeyhint: 'search' });
  searchWrap.append(searchInput);
  const galleryNew = iconButton('pfGalleryNew', 'compose', 'Nuevo lienzo', 'pf-round pf-new');
  galleryBottom.append(searchWrap, galleryNew);
  gallery.append(galleryTop, galleryTitle, boardList, emptyText, galleryBottom);

  const topLeft = el('div', { class: 'pf-float pf-top-left' });
  const backBtn = iconButton('pfBack', 'back', 'Volver a todos los lienzos', 'pf-round');
  topLeft.append(backBtn);
  const topRight = el('div', { class: 'pf-float pf-top-right' });
  const topPill = el('div', { class: 'pf-pill', role: 'toolbar', 'aria-label': 'Acciones del lienzo' });
  const undoBtn = iconButton('pfUndo', 'undo', 'Deshacer');
  const shareBtn = iconButton('pfShare', 'share', 'Mandar a Node');
  const moreBtn = iconButton('pfMore', 'dots', 'Más opciones del lienzo');
  topPill.append(undoBtn, shareBtn, moreBtn);
  const doneBtn = iconButton('pfDone', 'check', 'Terminar de dibujar', 'pf-round pf-done');
  doneBtn.hidden = true;
  topRight.append(topPill, doneBtn);

  const bottomBar = el('div', { class: 'pf-float pf-bottom', role: 'toolbar', 'aria-label': 'Herramientas del lienzo' });
  const libraryBtn = iconButton('pfLibrary', 'library', 'Formas y capas', 'pf-round');
  const bottomPill = el('div', { class: 'pf-pill' });
  const drawBtn = iconButton('pfDraw', 'pen', 'Dibujar');
  const textBtn = iconButton('pfText', 'text', 'Añadir cuadro de texto');
  const attachBtn = iconButton('pfAttach', 'clip', 'Añadir nota, tabla o imagen');
  bottomPill.append(drawBtn, textBtn, attachBtn);
  const newBtn = iconButton('pfNewBoard', 'compose', 'Nuevo lienzo', 'pf-round');
  bottomBar.append(libraryBtn, bottomPill, newBtn);

  const penTray = el('div', { id: 'pfPenTray', class: 'pf-pen-tray', role: 'toolbar', 'aria-label': 'Lápices', hidden: true });
  const penScroller = el('div', { class: 'pf-pen-scroller' });
  const colorBtn = el('button', { type: 'button', id: 'pfColor', class: 'pf-color-button', 'aria-label': 'Color y grosor', title: 'Color y grosor' }, '<span class="pf-color-dot"></span>');
  penTray.append(penScroller, colorBtn);

  const colorPop = el('div', { id: 'pfColorPop', class: 'pf-pop', role: 'dialog', 'aria-label': 'Color y grosor', hidden: true });
  const selectionBar = el('div', { id: 'pfSelectionBar', class: 'pf-selection-bar', role: 'toolbar', 'aria-label': 'Opciones del elemento seleccionado', hidden: true });
  const menu = el('div', { id: 'pfMenu', class: 'pf-menu', role: 'menu', hidden: true });
  const zoomChip = el('div', { id: 'pfZoomChip', class: 'pf-zoom-chip', 'aria-live': 'polite', hidden: true });
  const toastBox = el('div', { id: 'pfToast', class: 'pf-toast', role: 'status', hidden: true });
  const cameraInput = el('input', { id: 'pfCameraInput', type: 'file', accept: 'image/*', capture: 'environment', hidden: true });

  pane.append(gallery, topLeft, topRight, bottomBar, penTray, colorPop, selectionBar, zoomChip, menu, toastBox, cameraInput);
  pane.classList.add('pf-enabled');
  if (read(PREF + 'dots', '1') === '0') pane.classList.add('pf-no-dots');

  let toastTimer = 0;
  const toast = message => {
    toastBox.textContent = message;
    toastBox.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toastBox.hidden = true; }, 2600);
  };

  /* ---------- controles originales ---------- */
  const setControl = (id, value) => {
    const control = $(id);
    if (!control) return;
    control.value = value;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    control.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const press = id => $(id)?.click();
  const paintMode = () => $('paintMode')?.value || 'draw';
  const setPaintMode = mode => { if (paintMode() !== mode) setControl('paintMode', mode); };

  /* ---------- modos ---------- */
  let view = 'gallery';
  let drawing = false;
  const isEditor = () => view === 'editor';
  const paneVisible = () => pane.classList.contains('active');

  function setView(next) {
    view = next;
    pane.classList.toggle('pf-gallery-mode', next === 'gallery');
    pane.classList.toggle('pf-editor-mode', next === 'editor');
    closeMenu();
    closeColorPop();
    if (next === 'gallery') {
      stopDrawing(false);
      setLayersOpen(false);
      selectionBar.hidden = true;
      renderGallery();
    } else {
      if ($('paintPanMode')?.classList.contains('export-primary')) press('paintPanMode');
      if ($('paintTool')?.value === 'text') setControl('paintTool', currentPen());
      setPaintMode('select');
      refreshSelection();
    }
  }

  function openBoard(id, { fresh = false } = {}) {
    if (id) studio().openPaintBoard(id);
    setView('editor');
    if (fresh) requestAnimationFrame(() => studio().resetPaintView?.());
  }

  function createBoard() {
    press('paintNew');
    openBoard(null, { fresh: true });
    toast('Lienzo nuevo. Toca el lápiz para dibujar.');
  }

  /* ---------- galería ---------- */
  const dateFormat = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'numeric', year: '2-digit', hour: 'numeric', minute: '2-digit' });
  const formatDate = time => (time ? dateFormat.format(new Date(time)) : 'Sin fecha');
  const galleryLayout = () => read(PREF + 'layout', 'icons');
  const gallerySort = () => read(PREF + 'sort', 'date');

  function renderGallery() {
    const query = searchInput.value.trim().toLocaleLowerCase('es');
    let boards = [];
    try { boards = studio().listPaintBoards(); } catch (_) { boards = []; }
    const total = boards.length;
    if (query) boards = boards.filter(b => b.name.toLocaleLowerCase('es').includes(query));
    if (gallerySort() === 'name') boards.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }));
    else boards.sort((a, b) => (b.updatedAt - a.updatedAt) || (b.index - a.index));
    boardList.classList.toggle('pf-list-layout', galleryLayout() === 'list');
    boardList.replaceChildren();
    for (const b of boards) {
      const card = el('div', { class: 'pf-board-card' + (b.active ? ' is-active' : ''), role: 'listitem' });
      card.dataset.boardId = b.id;
      const open = el('button', { type: 'button', class: 'pf-board-open', 'aria-label': 'Abrir ' + b.name });
      const thumb = el('span', { class: 'pf-board-thumb' });
      if (b.data) {
        const img = el('img', { alt: '', draggable: 'false', loading: 'lazy' });
        img.src = b.data;
        thumb.append(img);
      }
      const info = el('span', { class: 'pf-board-info' });
      const name = el('strong', { class: 'pf-board-name' });
      name.textContent = b.name;
      const date = el('span', { class: 'pf-board-date' });
      date.textContent = formatDate(b.updatedAt);
      info.append(name, date);
      open.append(thumb, info);
      const more = iconButton('', 'dots', 'Opciones de ' + b.name, 'pf-board-more');
      more.removeAttribute('id');
      open.addEventListener('click', () => { if (!card.dataset.longPress) openBoard(b.id); delete card.dataset.longPress; });
      more.addEventListener('click', event => { event.stopPropagation(); showBoardMenu(b, more); });
      open.addEventListener('contextmenu', event => { event.preventDefault(); showBoardMenu(b, card); });
      let pressTimer = 0;
      open.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch') return;
        pressTimer = setTimeout(() => { card.dataset.longPress = '1'; showBoardMenu(b, card); }, 550);
      });
      for (const type of ['pointerup', 'pointercancel', 'pointerleave', 'pointermove']) {
        open.addEventListener(type, event => { if (type !== 'pointermove' || Math.abs(event.movementY) + Math.abs(event.movementX) > 6) clearTimeout(pressTimer); });
      }
      card.append(open, more);
      boardList.append(card);
    }
    emptyText.hidden = boards.length > 0;
    emptyText.textContent = total ? 'Ningún lienzo coincide con «' + searchInput.value.trim() + '».' : 'Todavía no hay lienzos. Toca el botón de nuevo lienzo para empezar.';
  }

  function showBoardMenu(b, anchor) {
    showMenu(anchor, [
      { icon: 'pen', label: 'Abrir', action: () => openBoard(b.id) },
      { sep: true },
      { icon: 'rename', label: 'Renombrar', action: () => { studio().openPaintBoard(b.id); press('paintRenameBoard'); renderGallery(); } },
      { icon: 'copy', label: 'Duplicar', action: () => { studio().openPaintBoard(b.id); press('paintDuplicateBoard'); renderGallery(); } },
      { icon: 'node', label: 'Mandar a Node', action: () => { studio().openPaintBoard(b.id); press('paintSend'); } },
      { icon: 'embed', label: 'Incrustación automática', action: () => { studio().openPaintBoard(b.id); press('paintEmbed'); } },
      { sep: true },
      { icon: 'trash', label: 'Eliminar', danger: true, action: () => { studio().openPaintBoard(b.id); press('paintDeleteBoard'); renderGallery(); } }
    ], { header: b.name });
  }

  galleryMenuBtn.addEventListener('click', () => {
    showMenu(galleryMenuBtn, [
      { icon: 'grid', label: 'Íconos', checked: galleryLayout() === 'icons', action: () => { write(PREF + 'layout', 'icons'); renderGallery(); } },
      { icon: 'list', label: 'Lista', checked: galleryLayout() === 'list', action: () => { write(PREF + 'layout', 'list'); renderGallery(); } },
      { sep: true },
      { icon: 'sort', label: 'Ordenar por fecha', checked: gallerySort() === 'date', action: () => { write(PREF + 'sort', 'date'); renderGallery(); } },
      { icon: 'sort', label: 'Ordenar por nombre', checked: gallerySort() === 'name', action: () => { write(PREF + 'sort', 'name'); renderGallery(); } }
    ]);
  });
  searchInput.addEventListener('input', renderGallery);
  galleryNew.addEventListener('click', createBoard);

  /* ---------- menú emergente ---------- */
  let menuAnchor = null;
  function showMenu(anchor, items, { header = '', headerThumb = '' } = {}) {
    closeColorPop();
    menu.replaceChildren();
    if (header) {
      const head = el('div', { class: 'pf-menu-header' });
      if (headerThumb) {
        const img = el('img', { alt: '' });
        img.src = headerThumb;
        head.append(img);
      }
      const title = el('strong');
      title.textContent = header;
      head.append(title);
      menu.append(head);
    }
    for (const item of items) {
      if (item.sep) { menu.append(el('div', { class: 'pf-menu-sep', role: 'separator' })); continue; }
      const row = el('button', { type: 'button', role: item.checked === undefined ? 'menuitem' : 'menuitemradio', class: 'pf-menu-item' + (item.danger ? ' danger' : '') + (item.disabled ? ' disabled' : '') });
      if (item.checked !== undefined) row.setAttribute('aria-checked', String(!!item.checked));
      if (item.id) row.id = item.id;
      row.innerHTML = '<span class="pf-menu-check">' + (item.checked ? ICON.tick : '') + '</span><span class="pf-menu-icon">' + (ICON[item.icon] || '') + '</span><span class="pf-menu-label"></span>';
      row.querySelector('.pf-menu-label').textContent = item.label;
      row.addEventListener('click', () => { closeMenu(); if (!item.disabled) item.action?.(); });
      menu.append(row);
    }
    menu.hidden = false;
    menuAnchor = anchor;
    placeFloating(menu, anchor);
    menu.querySelector('.pf-menu-item')?.focus({ preventScroll: true });
  }
  function closeMenu() { menu.hidden = true; menuAnchor = null; }

  function placeFloating(box, anchor) {
    const paneRect = pane.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    // Zona visible del panel: por encima de la barra de pestañas del teléfono y del teclado.
    const vv = window.visualViewport;
    let bottomLimit = Math.min(paneRect.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight);
    const tabs = document.querySelector('.studio-tabs');
    if (tabs && getComputedStyle(tabs).position === 'fixed') {
      const t = tabs.getBoundingClientRect();
      if (t.height && t.top < bottomLimit) bottomLimit = t.top;
    }
    const topLimit = Math.max(paneRect.top, vv ? vv.offsetTop : 0);
    const room = Math.max(120, bottomLimit - topLimit - 16);
    box.style.left = '0px';
    box.style.top = '0px';
    box.style.maxHeight = room + 'px';
    const w = box.offsetWidth, h = Math.min(box.offsetHeight, room);
    let left = a.right - paneRect.left - w;
    if (a.left - paneRect.left < paneRect.width / 3) left = a.left - paneRect.left;
    left = Math.max(8, Math.min(left, paneRect.width - w - 8));
    const minTop = topLimit - paneRect.top + 8, maxTop = bottomLimit - paneRect.top - h - 8;
    const below = a.bottom - paneRect.top + 8;
    const above = a.top - paneRect.top - h - 8;
    const fitsBelow = below <= maxTop, fitsAbove = above >= minTop;
    let top = fitsBelow && !(a.top - paneRect.top > paneRect.height / 2 && fitsAbove) ? below : fitsAbove ? above : maxTop;
    top = Math.max(minTop, Math.min(top, maxTop));
    box.style.left = left + 'px';
    box.style.top = top + 'px';
  }

  document.addEventListener('pointerdown', event => {
    if (!menu.hidden && !menu.contains(event.target) && !(menuAnchor && menuAnchor.contains(event.target))) closeMenu();
    if (!colorPop.hidden && !colorPop.contains(event.target) && !colorPopAnchor?.contains(event.target)) closeColorPop();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && paneVisible()) {
      if (!menu.hidden) closeMenu();
      else if (!colorPop.hidden) closeColorPop();
      else if (drawing) stopDrawing(true);
    }
  });

  /* ---------- barra superior ---------- */
  backBtn.addEventListener('click', () => {
    try { studio().exportState(); } catch (_) {}
    setView('gallery');
  });
  undoBtn.addEventListener('click', () => studio().undoPaintAction?.());
  shareBtn.addEventListener('click', () => {
    // «Incrustación automática» (2026-12-30) lo pone en el guion, en la línea del último cambio. «Mandar a Node»: el lienzo pasa a Node como nodo de imagen, que se conecta a un
    // Merge o directo a una página. Exportar PNG y actualizar la copia están en «Más opciones».
    showMenu(shareBtn, [
      { icon: 'node', label: 'Mandar a Node', id: 'pfSendBoard', action: () => press('paintSend') },
      { icon: 'embed', label: 'Incrustación automática', id: 'pfEmbedBoard', action: () => press('paintEmbed') }
    ], { header: 'Compartir' });
  });
  moreBtn.addEventListener('click', () => {
    const current = (studio().listPaintBoards?.() || []).find(b => b.active);
    const dots = !pane.classList.contains('pf-no-dots');
    showMenu(moreBtn, [
      { icon: 'rename', label: 'Renombrar', action: () => press('paintRenameBoard') },
      { icon: 'copy', label: 'Duplicar lienzo', action: () => { press('paintDuplicateBoard'); toast('Lienzo duplicado.'); } },
      { icon: 'redo', label: 'Rehacer', action: () => studio().redoPaintAction?.() },
      { sep: true },
      { icon: 'layers', label: 'Capas y ajustes', action: () => setLayersOpen(true) },
      { icon: 'fit', label: 'Ver todo el lienzo', action: () => press('paintFit') },
      { icon: 'zoomIn', label: 'Acercar', action: () => press('paintZoomIn') },
      { icon: 'zoomOut', label: 'Alejar', action: () => press('paintZoomOut') },
      { icon: 'dotsGrid', label: dots ? 'Ocultar puntos' : 'Mostrar puntos', action: () => { pane.classList.toggle('pf-no-dots', dots); write(PREF + 'dots', dots ? '0' : '1'); } },
      { sep: true },
      { icon: 'refresh', label: 'Actualizar la copia en Node', action: () => press('paintUpdateNode') },
      { icon: 'download', label: 'Exportar imagen PNG', action: () => press('paintExport') },
      { sep: true },
      { icon: 'eraserAll', label: 'Limpiar capa activa', action: () => press('paintClear') },
      { icon: 'trash', label: 'Eliminar lienzo', danger: true, action: () => {
        const before = current?.id;
        const exists = () => (studio().listPaintBoards?.() || []).some(b => b.id === before);
        press('paintDeleteBoard');
        if (!exists()) setView('gallery');
      } }
    ], { header: current?.name || 'Lienzo', headerThumb: current?.data || '' });
  });

  /* ---------- barra inferior ---------- */
  drawBtn.addEventListener('click', () => startDrawing());
  textBtn.addEventListener('click', () => {
    stopDrawing(false);
    studio().addPaintTextBox?.();
  });
  attachBtn.addEventListener('click', () => {
    showMenu(attachBtn, [
      { icon: 'note', label: 'Nota adhesiva', id: 'pfAddNote', action: () => { stopDrawing(false); studio().addPaintStickyNote?.(read(PREF + 'noteColor', '#fde68a')); } },
      { icon: 'table', label: 'Tabla', id: 'pfAddTable', action: () => { stopDrawing(false); studio().addPaintTable?.(3, 3); toast('Toca dos veces una celda para escribir.'); } },
      { sep: true },
      { icon: 'photo', label: 'Foto o imagen', id: 'pfAddPhoto', action: () => press('paintImport') },
      { icon: 'camera', label: 'Tomar foto', action: () => cameraInput.click() }
    ]);
  });
  newBtn.addEventListener('click', createBoard);
  libraryBtn.addEventListener('click', () => {
    const tools = [...($('paintTool')?.options || [])].map(o => o.value);
    const items = [{ icon: 'line', label: 'Línea recta', action: () => startDrawing('line') }];
    if (tools.includes('rect')) items.push({ icon: 'rect', label: 'Rectángulo', action: () => startDrawing('rect') });
    if (tools.includes('ellipse')) items.push({ icon: 'ellipse', label: 'Elipse', action: () => startDrawing('ellipse') });
    items.push({ sep: true }, { icon: 'layers', label: 'Capas y objetos', action: () => setLayersOpen(true) });
    showMenu(libraryBtn, items, { header: 'Formas' });
  });

  cameraInput.addEventListener('change', () => {
    for (const file of [...(cameraInput.files || [])]) {
      if (!file.type.startsWith('image/')) continue;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => studio().addPaintImageData?.(String(reader.result), file.name || 'Foto', img.naturalWidth, img.naturalHeight);
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    }
    cameraInput.value = '';
  });

  /* ---------- lápices ---------- */
  const PENS = [
    { tool: 'pen', label: 'Lápiz', size: 4, shape: 'pencil' },
    { tool: 'fine', label: 'Rotulador fino', size: 6, shape: 'fineliner' },
    { tool: 'marker', label: 'Marcador', size: 18, shape: 'marker' },
    { tool: 'soft', label: 'Pincel suave', size: 14, shape: 'brush' },
    { tool: 'texture', label: 'Pincel texturizado', size: 10, shape: 'crayon' },
    ...(window.GuioneroBrushes?.list || []).map(b => ({ tool: b.tool, label: b.label, size: b.size, shape: b.tip, art: true })),
    { tool: 'eraser', label: 'Borrador', size: 24, shape: 'eraser' }
  ].filter(p => [...($('paintTool')?.options || [])].some(o => o.value === p.tool));
  const penSizes = (() => { try { return JSON.parse(read(PREF + 'sizes', '{}')) || {}; } catch (_) { return {}; } })();
  const sizeFor = tool => Number(penSizes[tool]) || PENS.find(p => p.tool === tool)?.size || 5;
  const currentPen = () => { const saved = read(PREF + 'pen', 'pen'); return PENS.some(p => p.tool === saved) ? saved : 'pen'; };

  const penSvg = shape => {
    const body = '<rect x="9" y="44" width="22" height="56" rx="3" fill="#202124"/><rect x="9" y="58" width="22" height="3" fill="#000"/>';
    const tips = {
      pencil: '<path d="M11 46 L20 6 L29 46 Z" fill="#2b2d31"/><path d="M17.5 17 L20 6 L22.5 17 Z" class="pf-tip"/>',
      fineliner: '<path d="M12 46 L16 30 L24 30 L28 46 Z" fill="#2b2d31"/><rect x="18.5" y="14" width="3" height="17" fill="#2b2d31"/><rect x="19" y="8" width="2" height="7" class="pf-tip"/>',
      marker: '<path d="M11 46 L13 26 L27 26 L29 46 Z" fill="#2b2d31"/><path d="M14 26 L14 14 L26 8 L26 26 Z" class="pf-tip"/><rect x="9" y="64" width="22" height="9" class="pf-tip"/>',
      brush: '<path d="M12 46 L14 30 L26 30 L28 46 Z" fill="#2b2d31"/><path d="M15 31 C15 18 18 10 20 6 C22 10 25 18 25 31 Z" class="pf-tip"/>',
      crayon: '<path d="M11 46 L13 22 L27 22 L29 46 Z" class="pf-tip"/><path d="M13 22 L20 6 L27 22 Z" class="pf-tip" opacity=".8"/>',
      stick: '<path d="M12 46 L13 12 L18 8 L27 13 L28 46 Z" fill="#17181a"/><path d="M13 12 L18 8 L27 13 L26 19 L14 17 Z" class="pf-tip"/>',
      nib: '<path d="M13 46 L15 30 L25 30 L27 46 Z" fill="#8d9299"/><path d="M14 31 L18 8 L25 5 L26 31 Z" class="pf-tip"/><path d="M20.5 30 L21 14" stroke="#fff" stroke-opacity=".7" stroke-width="1"/>',
      mop: '<path d="M14 46 L15 34 L25 34 L26 46 Z" fill="#8d9299"/><path d="M15 35 C9 26 12 16 20 5 C28 16 31 26 25 35 Z" class="pf-tip"/>',
      flat: '<path d="M11 46 L11 28 L29 28 L29 46 Z" fill="#8d9299"/><path d="M11 29 L12 9 L16 11 L20 8 L24 11 L28 9 L29 29 Z" class="pf-tip"/>',
      fan: '<path d="M16 46 L16 32 L24 32 L24 46 Z" fill="#8d9299"/><path d="M16 33 L5 13 M17.5 32 L11 8 M20 32 L20 6 M22.5 32 L29 8 M24 33 L35 13" class="pf-tip-line"/>',
      can: '<rect x="10" y="26" width="20" height="20" rx="3" fill="#8d9299"/><rect x="16" y="18" width="8" height="9" rx="2" fill="#2b2d31"/><g class="pf-tip"><circle cx="14" cy="11" r="2"/><circle cx="20" cy="7" r="2.4"/><circle cx="26" cy="11" r="2"/><circle cx="9" cy="5" r="1.3"/><circle cx="31" cy="5" r="1.3"/></g>',
      drops: '<path d="M14 46 L15 34 L25 34 L26 46 Z" fill="#8d9299"/><path d="M15 35 C14 27 17 21 20 16 C23 21 26 27 25 35 Z" class="pf-tip"/><g class="pf-tip"><circle cx="11" cy="14" r="2.6"/><circle cx="29" cy="17" r="2"/><circle cx="25" cy="7" r="2.8"/><circle cx="16" cy="6" r="1.5"/></g>',
      eraser: '<rect x="9" y="22" width="22" height="26" rx="5" fill="#e8a3a0"/>'
    };
    return '<svg viewBox="0 0 40 100" aria-hidden="true">' + (tips[shape] || tips.pencil) + body + '</svg>';
  };
  const penButtons = new Map();
  for (const pen of PENS) {
    const button = el('button', { type: 'button', class: 'pf-pen', 'data-pen-tool': pen.tool, 'aria-label': pen.label, title: pen.label, 'aria-pressed': 'false' }, penSvg(pen.shape) + '<span class="pf-pen-size"></span>');
    button.addEventListener('click', () => {
      if ($('paintTool')?.value === pen.tool && drawing) { openColorPop(button); return; }
      selectPen(pen.tool);
    });
    // El borrador queda fijo a la derecha: con más pinceles, la fila se desliza y se perdía de vista.
    if (pen.tool === 'eraser') penTray.insertBefore(button, colorBtn); else penScroller.append(button);
    penButtons.set(pen.tool, button);
  }

  /* Los pinceles artísticos juntos, cada uno con una muestra hecha con el propio pincel y el color elegido. */
  const ART = PENS.filter(p => p.art);
  const brushesBtn = el('button', { type: 'button', id: 'pfBrushes', class: 'pf-brushes-button', 'aria-label': 'Pinceles artísticos', title: 'Pinceles artísticos', 'aria-haspopup': 'true' }, svg('<path d="M9.5 14.5 19 4.500a1.8 1.8 0 0 1 2.5 2.500l-10 9.5"/><path d="M9.5 14.500c-3 0-3.5 2.500-3.7 4-.2 1.200-1 1.700-2.3 2 4 1.5 8.500.5 8.500-3.5"/>', 22));
  if (ART.length) penTray.prepend(brushesBtn);
  function openBrushPop() {
    closeMenu();
    const title = el('strong', { class: 'pf-pop-title' });
    title.textContent = 'Pinceles artísticos';
    const grid = el('div', { class: 'pf-brush-grid' }), jobs = [];
    const chosen = $('paintColor')?.value || '#202124', light = parseInt(chosen.slice(1, 3), 16) + parseInt(chosen.slice(3, 5), 16) + parseInt(chosen.slice(5, 7), 16) > 690;
    for (const pen of ART) {
      const active = $('paintTool')?.value === pen.tool;
      const card = el('button', { type: 'button', class: 'pf-brush-card' + (active ? ' is-active' : ''), 'data-brush': pen.tool, 'aria-pressed': String(active) });
      const shown = el('canvas', { width: '264', height: '104', 'aria-hidden': 'true' }), name = el('span');
      name.textContent = pen.label;
      card.append(shown, name);
      card.addEventListener('click', () => { selectPen(pen.tool); closeColorPop(); });
      grid.append(card);
      jobs.push(() => window.GuioneroBrushes.sample(shown.getContext('2d'), pen.tool, light ? '#202124' : chosen, 34, 14, 196, 76, Math.max(9, Math.min(30, pen.size * .8))));
    }
    colorPop.replaceChildren(title, grid);
    colorPop.classList.add('pf-brush-pop');
    colorPop.hidden = false;
    colorPopAnchor = brushesBtn;
    placeFloating(colorPop, brushesBtn);
    // Una muestra por cuadro: el menú abre al instante.
    const next = () => { const job = jobs.shift(); if (!job || !grid.isConnected) return; if (!window.GuioneroBrushes.active()) job(); requestAnimationFrame(next); };
    requestAnimationFrame(next);
  }
  brushesBtn.addEventListener('click', () => (!colorPop.hidden && colorPop.classList.contains('pf-brush-pop') ? closeColorPop() : openBrushPop()));

  function selectPen(tool) {
    write(PREF + 'pen', ['line', 'rect', 'ellipse'].includes(tool) ? read(PREF + 'pen', 'pen') : tool);
    setControl('paintTool', tool);
    setControl('paintSize', sizeFor(tool));
    syncTray();
    const button = penButtons.get(tool);
    if (button?.parentNode === penScroller) penScroller.scrollTo?.({ left: button.offsetLeft - (penScroller.clientWidth - button.offsetWidth) / 2, behavior: 'smooth' });
    setTimeout(() => window.GuioneroBrushes?.warm(tool), 60);
  }

  function syncTray() {
    const tool = $('paintTool')?.value;
    const color = $('paintColor')?.value || '#202124';
    pane.style.setProperty('--pf-current-color', color);
    for (const [penTool, button] of penButtons) {
      const active = penTool === tool;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
      button.querySelector('.pf-pen-size').textContent = active ? String(Number($('paintSize')?.value) || sizeFor(penTool)) : '';
    }
    colorBtn.querySelector('.pf-color-dot').style.background = color;
  }

  function startDrawing(tool) {
    closeMenu();
    if (!isEditor()) return;
    studio().clearPaintSelection?.();
    drawing = true;
    pane.classList.add('pf-drawing');
    penTray.hidden = false;
    doneBtn.hidden = false;
    selectionBar.hidden = true;
    setPaintMode('draw');
    selectPen(tool || currentPen());
  }

  function stopDrawing() {
    if (!drawing) return;
    drawing = false;
    pane.classList.remove('pf-drawing');
    penTray.hidden = true;
    doneBtn.hidden = true;
    closeColorPop();
    setPaintMode('select');
    refreshSelection();
  }
  doneBtn.addEventListener('click', () => stopDrawing(true));

  /* ---------- color y grosor ---------- */
  const SWATCHES = ['#202124', '#ffffff', '#868e96', '#e03131', '#f76707', '#fab005', '#ffd43b', '#2f9e44', '#12b886', '#1c7ed6', '#5ac8fa', '#7048e8', '#d6336c', '#8d5524'];
  let colorPopAnchor = null;
  function openColorPop(anchor, { mode = 'pen' } = {}) {
    closeMenu();
    colorPop.replaceChildren();
    colorPop.classList.remove('pf-brush-pop');
    const isText = mode === 'text' || mode === 'note' || mode === 'shape';
    const selected = isText ? studio().getSelectedPaintObject?.() : null;
    const current = mode === 'note' ? (selected?.fill || '#fde68a') : isText ? (selected?.color || '#202124') : ($('paintColor')?.value || '#202124');
    const title = el('strong', { class: 'pf-pop-title' });
    title.textContent = mode === 'note' ? 'Color de la nota' : mode === 'shape' ? 'Color de la línea' : isText ? 'Color del texto' : 'Color';
    const grid = el('div', { class: 'pf-swatches' });
    const palette = mode === 'note' ? ['#fde68a', '#fecaca', '#fbcfe8', '#ddd6fe', '#bfdbfe', '#bbf7d0', '#fed7aa', '#e5e7eb'] : SWATCHES;
    const apply = value => {
      if (mode === 'note') { studio().updateSelectedPaintObject?.({ fill: value }); write(PREF + 'noteColor', value); }
      else if (isText) studio().updateSelectedPaintObject?.({ color: value });
      else { setControl('paintColor', value); if ($('paintTool')?.value === 'eraser') selectPen(currentPen() === 'eraser' ? 'pen' : currentPen()); }
      grid.querySelectorAll('.pf-swatch').forEach(s => s.classList.toggle('is-active', s.dataset.color === value));
      custom.value = value;
      syncTray();
    };
    for (const value of palette) {
      const swatch = el('button', { type: 'button', class: 'pf-swatch' + (value.toLowerCase() === current.toLowerCase() ? ' is-active' : ''), 'data-color': value, 'aria-label': 'Color ' + value, title: value });
      swatch.style.background = value;
      swatch.addEventListener('click', () => apply(value));
      grid.append(swatch);
    }
    const custom = el('input', { type: 'color', class: 'pf-custom-color', 'aria-label': 'Otro color', title: 'Otro color' });
    custom.value = /^#[0-9a-f]{6}$/i.test(current) ? current : '#202124';
    custom.addEventListener('change', () => apply(custom.value));
    grid.append(custom);
    colorPop.append(title, grid);
    if (!isText) {
      const sizeRow = el('label', { class: 'pf-size-row' });
      const sizeLabel = el('span');
      const tool = $('paintTool')?.value || 'pen';
      const range = el('input', { type: 'range', min: '1', max: '64', id: 'pfSizeRange', 'aria-label': 'Grosor' });
      range.value = String(Number($('paintSize')?.value) || sizeFor(tool));
      const preview = el('span', { class: 'pf-size-preview' });
      const update = () => {
        sizeLabel.textContent = 'Grosor ' + range.value;
        const px = Math.max(2, Math.min(40, Number(range.value)));
        preview.style.width = preview.style.height = px + 'px';
      };
      range.addEventListener('input', () => {
        update();
        penSizes[tool] = Number(range.value);
        write(PREF + 'sizes', JSON.stringify(penSizes));
        setControl('paintSize', range.value);
        syncTray();
      });
      update();
      sizeRow.append(sizeLabel, range, preview);
      colorPop.append(sizeRow);
    }
    colorPop.hidden = false;
    colorPopAnchor = anchor;
    placeFloating(colorPop, anchor);
  }
  function closeColorPop() { colorPop.hidden = true; colorPopAnchor = null; }
  colorBtn.addEventListener('click', () => (colorPop.hidden ? openColorPop(colorBtn) : closeColorPop()));

  /* ---------- elemento seleccionado ---------- */
  const barButton = (icon, label, action, extra = '') => {
    const b = el('button', { type: 'button', class: 'pf-icon-button ' + extra, 'aria-label': label, title: label }, ICON[icon] || icon);
    b.addEventListener('click', action);
    return b;
  };
  const textButton = (text, label, action, extra = '') => {
    const b = el('button', { type: 'button', class: 'pf-icon-button pf-text-button ' + extra, 'aria-label': label, title: label });
    b.textContent = text;
    b.addEventListener('click', action);
    return b;
  };
  let selectionKey = '';
  function refreshSelection() {
    if (!isEditor() || drawing || !paneVisible()) { selectionBar.hidden = true; selectionKey = ''; return; }
    const o = studio().getSelectedPaintObject?.();
    if (!o) { selectionBar.hidden = true; selectionKey = ''; return; }
    const key = [o.id, o.kind, o.fill, o.color, o.fontSize, o.bold, o.italic, o.align, o.rows, o.cols, o.strokeWidth].join('|');
    if (key === selectionKey && !selectionBar.hidden) return;
    selectionKey = key;
    const parts = [];
    const update = patch => { studio().updateSelectedPaintObject?.(patch); refreshSelection(); };
    if (o.kind === 'text' || o.kind === 'table') {
      const size = Number(o.fontSize) || 36;
      parts.push(textButton('A−', 'Letra más pequeña', () => update({ fontSize: Math.max(8, Math.round(size / 1.15)) })));
      parts.push(textButton('A+', 'Letra más grande', () => update({ fontSize: Math.min(200, Math.round(size * 1.15)) })));
      const colorDot = el('button', { type: 'button', class: 'pf-icon-button', 'aria-label': 'Color del texto', title: 'Color del texto' }, '<span class="pf-color-dot pf-small-dot"></span>');
      colorDot.querySelector('span').style.background = o.color || '#202124';
      colorDot.addEventListener('click', () => openColorPop(colorDot, { mode: 'text' }));
      parts.push(colorDot);
    }
    if (o.kind === 'text') {
      parts.push(textButton('B', 'Negrita', () => update({ bold: !o.bold }), o.bold ? 'is-active pf-bold' : 'pf-bold'));
      parts.push(textButton('I', 'Cursiva', () => update({ italic: !o.italic }), o.italic ? 'is-active pf-italic' : 'pf-italic'));
      const nextAlign = { left: 'center', center: 'right', right: 'left' }[o.align || 'left'];
      parts.push(textButton({ left: '⇤', center: '↔', right: '⇥' }[o.align || 'left'], 'Alineación', () => update({ align: nextAlign })));
      if (o.fill) {
        const fillDot = el('button', { type: 'button', class: 'pf-icon-button', 'aria-label': 'Color de la nota', title: 'Color de la nota' }, '<span class="pf-color-dot pf-small-dot pf-square-dot"></span>');
        fillDot.querySelector('span').style.background = o.fill;
        fillDot.addEventListener('click', () => openColorPop(fillDot, { mode: 'note' }));
        parts.push(fillDot);
      }
    }
    if (o.kind === 'table') {
      parts.push(textButton('+ Fila', 'Añadir fila', () => update({ rows: (o.rows || 3) + 1 })));
      parts.push(textButton('+ Col', 'Añadir columna', () => update({ cols: (o.cols || 3) + 1 })));
      if ((o.rows || 3) > 1) parts.push(textButton('− Fila', 'Quitar la última fila', () => update({ rows: (o.rows || 3) - 1 })));
      if ((o.cols || 3) > 1) parts.push(textButton('− Col', 'Quitar la última columna', () => update({ cols: (o.cols || 3) - 1 })));
    }
    if (o.kind === 'shape') {
      const lineDot = el('button', { type: 'button', class: 'pf-icon-button', 'aria-label': 'Color de la línea', title: 'Color de la línea' }, '<span class="pf-color-dot pf-small-dot"></span>');
      lineDot.querySelector('span').style.background = o.color || '#202124';
      lineDot.addEventListener('click', () => openColorPop(lineDot, { mode: 'shape' }));
      parts.push(lineDot);
      const stroke = Number(o.strokeWidth) || 6;
      parts.push(textButton('−', 'Línea más fina', () => update({ strokeWidth: Math.max(1, Math.round(stroke / 1.4)) })));
      parts.push(textButton('+', 'Línea más gruesa', () => update({ strokeWidth: Math.min(120, Math.round(stroke * 1.4) + 1) })));
    }
    if (o.kind === 'image') {
      parts.push(barButton('flip', 'Voltear', () => press('paintFlipH')));
      parts.push(barButton('sliders', 'Recortar, girar y opacidad', () => setLayersOpen(true)));
    }
    parts.push(el('span', { class: 'pf-bar-sep', 'aria-hidden': 'true' }));
    parts.push(barButton('front', 'Traer al frente', () => press('paintObjectFront')));
    parts.push(barButton('back2', 'Enviar al fondo', () => press('paintObjectBack')));
    parts.push(barButton('copy', 'Duplicar', () => press('paintObjectDuplicate')));
    parts.push(barButton('trash', 'Eliminar', () => press('paintObjectDelete'), 'danger'));
    parts.push(barButton('node', 'Mandar a Node', () => press('paintSendSelected'), 'pf-node'));
    selectionBar.replaceChildren(...parts);
    selectionBar.hidden = false;
  }
  let selectionFrame = 0;
  const scheduleSelection = () => { cancelAnimationFrame(selectionFrame); selectionFrame = requestAnimationFrame(refreshSelection); };
  const board = $('paintBoard');
  if (board) new MutationObserver(scheduleSelection).observe(board, { childList: true });
  const inspector = $('paintObjectInspector');
  if (inspector) new MutationObserver(scheduleSelection).observe(inspector, { attributes: true, attributeFilter: ['hidden'] });

  /* ---------- capas (panel original) ---------- */
  function setLayersOpen(open) {
    closeMenu();
    pane.classList.toggle('pf-layers-open', !!open);
    if (open) $('paintLayersPanel')?.scrollTo?.(0, 0);
  }
  const layersPanel = $('paintLayersPanel');
  if (layersPanel && !$('pfLayersClose')) {
    const close = iconButton('pfLayersClose', '<span aria-hidden="true">×</span>', 'Cerrar capas', 'pf-layers-close');
    close.addEventListener('click', () => setLayersOpen(false));
    layersPanel.prepend(close);
  }

  /* ---------- mover y hacer zoom con los dedos ---------- */
  const pointers = new Map();
  let gesture = null;
  let chipTimer = 0;
  const showZoom = () => {
    const z = studio().getPaintView?.().zoom || 1;
    zoomChip.textContent = Math.round(z * 100) + ' %';
    zoomChip.hidden = false;
    clearTimeout(chipTimer);
    chipTimer = setTimeout(() => { zoomChip.hidden = true; }, 900);
  };
  const isEmptySpot = target => target === viewport || target.id === 'paintWorld' || target.id === 'paintBoard' || target.id === 'paintCanvas' || target.classList?.contains('paint-raster-layer');
  const midpoint = () => {
    const pts = [...pointers.values()];
    return { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2, d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
  };
  function beginPinch() {
    cancelHold();
    if (studio().isPaintStrokeActive?.()) studio().cancelPaintStroke?.();
    if (studio().isPaintObjectMoving?.()) studio().endPaintObjectMove?.();
    const v = studio().getPaintView();
    const m = midpoint();
    gesture = { type: 'pinch', zoom: v.zoom, pan: { ...v.pan }, mid: m };
  }

  /* Con el dedo: dos dedos mueven y acercan el lienzo; un dedo nunca lo mueve.
     Un dedo sobre un texto, nota, tabla, imagen o forma: tocar lo selecciona (tocar otra vez un texto
     lo edita) y mantener presionado un momento lo levanta para arrastrarlo. Las esquinas cambian el tamaño. */
  const HOLD_MS = 260;
  let hold = null;
  let emptyTap = null;
  function cancelHold() {
    if (hold) clearTimeout(hold.timer);
    hold = null;
  }
  const editableTarget = target => !!target.closest?.('[contenteditable="true"]');
  viewport.addEventListener('pointerdown', event => {
    if (!isEditor() || !pane.classList.contains('pf-enabled')) return;
    if (event.pointerType !== 'touch') {
      pointers.clear();
      // Ratón o lápiz: arrastrar un espacio vacío mueve el lienzo, como antes.
      const panAllowed = paintMode() === 'select' && event.button === 0 && isEmptySpot(event.target);
      if (panAllowed) {
        const v = studio().getPaintView();
        gesture = { type: 'pan', id: event.pointerId, start: { x: event.clientX, y: event.clientY }, pan: { ...v.pan }, zoom: v.zoom, moved: false };
        try { viewport.setPointerCapture(event.pointerId); } catch (_) {}
      }
      return;
    }
    // El primer dedo de un toque nuevo empieza de cero: si un dedo anterior no avisó que se levantó,
    // no debe contarse como segundo dedo.
    if (event.isPrimary) {
      pointers.clear();
      cancelHold();
      if (gesture?.type === 'pinch') gesture = null;
    }
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) {
      event.preventDefault();
      event.stopPropagation();
      emptyTap = null;
      beginPinch();
      return;
    }
    if (pointers.size > 2) return;
    emptyTap = null;
    if (paintMode() !== 'select') return; // dibujar con un dedo
    const objectEl = event.target.closest?.('.paint-image-object');
    if (!objectEl) {
      if (isEmptySpot(event.target)) emptyTap = { id: event.pointerId, x: event.clientX, y: event.clientY };
      return;
    }
    if (event.target.closest('.paint-transform-handle') || editableTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    cancelHold();
    const objectId = objectEl.dataset.paintObjectId;
    hold = { id: event.pointerId, objectId, x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY, active: false };
    hold.timer = setTimeout(() => {
      if (!hold || hold.objectId !== objectId) return;
      if (studio().beginPaintObjectMove?.(objectId, hold.id, hold.lastX, hold.lastY)) {
        hold.active = true;
        try { navigator.vibrate?.(12); } catch (_) {}
      } else cancelHold();
    }, HOLD_MS);
  }, true);
  viewport.addEventListener('pointermove', event => {
    if (gesture?.type === 'pan' && event.pointerId === gesture.id && event.pointerType !== 'touch') {
      const dx = event.clientX - gesture.start.x, dy = event.clientY - gesture.start.y;
      if (!gesture.moved && Math.hypot(dx, dy) < 4) return;
      gesture.moved = true;
      viewport.classList.add('pf-panning');
      studio().setPaintView(gesture.zoom, { x: gesture.pan.x + dx, y: gesture.pan.y + dy });
      return;
    }
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (emptyTap && event.pointerId === emptyTap.id && Math.hypot(event.clientX - emptyTap.x, event.clientY - emptyTap.y) > 10) emptyTap = null;
    if (hold && event.pointerId === hold.id) {
      hold.lastX = event.clientX; hold.lastY = event.clientY;
      if (!hold.active) {
        // Si el dedo se desliza antes de mantenerlo, no se mueve nada (ni el objeto ni el lienzo).
        if (Math.hypot(event.clientX - hold.x, event.clientY - hold.y) > 10) cancelHold();
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }
    if (gesture?.type === 'pinch' && pointers.size >= 2) {
      event.preventDefault();
      event.stopPropagation();
      const m = midpoint();
      const rect = viewport.getBoundingClientRect();
      const nextZoom = Math.max(0.04, Math.min(2, gesture.zoom * (m.d / Math.max(1, gesture.mid.d))));
      const wx = (gesture.mid.x - rect.left - gesture.pan.x) / gesture.zoom;
      const wy = (gesture.mid.y - rect.top - gesture.pan.y) / gesture.zoom;
      studio().setPaintView(nextZoom, { x: m.x - rect.left - wx * nextZoom, y: m.y - rect.top - wy * nextZoom });
      showZoom();
    }
  }, true);
  const endPointer = event => {
    pointers.delete(event.pointerId);
    if (hold && event.pointerId === hold.id) {
      const tap = !hold.active && event.type === 'pointerup' && Math.hypot(event.clientX - hold.x, event.clientY - hold.y) <= 10;
      const objectId = hold.objectId;
      cancelHold();
      if (tap) {
        const selected = studio().getSelectedPaintObject?.();
        if (selected?.id === objectId && (selected.kind === 'text' || selected.kind === 'table')) studio().editPaintObject?.(objectId);
        else studio().selectPaintObjectById?.(objectId);
      }
    }
    if (emptyTap && event.pointerId === emptyTap.id) {
      if (event.type === 'pointerup' && !gesture) studio().clearPaintSelection?.();
      emptyTap = null;
    }
    $('paintBoard')?.querySelectorAll('.paint-object-lifted').forEach(n => n.classList.remove('paint-object-lifted'));
    if (!gesture) return;
    if (gesture.type === 'pinch' && pointers.size < 2) { gesture = null; studio().savePaintView?.(); }
    else if (gesture.type === 'pan' && event.pointerId === gesture.id) {
      if (gesture.moved) studio().savePaintView?.();
      gesture = null;
      viewport.classList.remove('pf-panning');
    }
  };
  // Mantener presionado no debe abrir el menú del navegador ni arrastrar la imagen fuera del lienzo:
  // eso cancela el toque y el objeto dejaría de seguir al dedo.
  viewport.addEventListener('contextmenu', event => {
    if (isEditor() && pane.classList.contains('pf-enabled') && !editableTarget(event.target)) event.preventDefault();
  }, true);
  viewport.addEventListener('dragstart', event => {
    if (isEditor() && pane.classList.contains('pf-enabled')) event.preventDefault();
  }, true);
  viewport.addEventListener('pointerup', endPointer, true);
  viewport.addEventListener('pointercancel', endPointer, true);
  window.addEventListener('pointerup', event => { if (event.pointerType === 'touch' && !(event.target instanceof Node && viewport.contains(event.target))) endPointer(event); }, true);

  /* Que el navegador no desplace ni estire la página mientras se toca el lienzo
     (en iPhone, dibujar hacia abajo arrastraba toda la aplicación). */
  work.addEventListener('touchmove', event => {
    if (!isEditor() || !pane.classList.contains('pf-enabled')) return;
    if (event.target.closest?.('#paintLayersPanel') || editableTarget(event.target)) return;
    if (event.cancelable) event.preventDefault();
  }, { passive: false });

  // Rueda o trackpad: desplazar mueve el lienzo; pellizcar (o Ctrl + rueda) hace zoom.
  work.addEventListener('wheel', event => {
    if (!isEditor() || !pane.classList.contains('pf-enabled') || event.target.closest('#paintLayersPanel')) return;
    event.preventDefault();
    event.stopPropagation();
    const v = studio().getPaintView();
    if (event.ctrlKey || event.metaKey) {
      const rect = viewport.getBoundingClientRect();
      const nextZoom = Math.max(0.04, Math.min(2, v.zoom * Math.exp(-event.deltaY * 0.01)));
      const wx = (event.clientX - rect.left - v.pan.x) / v.zoom, wy = (event.clientY - rect.top - v.pan.y) / v.zoom;
      studio().setPaintView(nextZoom, { x: event.clientX - rect.left - wx * nextZoom, y: event.clientY - rect.top - wy * nextZoom });
      showZoom();
    } else {
      studio().setPaintView(v.zoom, { x: v.pan.x - event.deltaX, y: v.pan.y - event.deltaY });
    }
    clearTimeout(work.__pfWheelSave);
    work.__pfWheelSave = setTimeout(() => studio().savePaintView?.(), 250);
  }, { capture: true, passive: false });

  /* ---------- puntos que siguen al lienzo ---------- */
  const world = $('paintWorld');
  const syncDots = () => {
    if (!pane.classList.contains('pf-enabled')) return;
    const v = studio().getPaintView?.();
    if (!v) return;
    let step = 24 * v.zoom;
    while (step < 12) step *= 2;
    const vr = viewport.getBoundingClientRect(), wr = work.getBoundingClientRect();
    work.style.setProperty('background-size', step + 'px ' + step + 'px', 'important');
    work.style.setProperty('background-position', (v.pan.x + vr.left - wr.left) + 'px ' + (v.pan.y + vr.top - wr.top) + 'px', 'important');
    // Las asas de tamaño se ven igual de grandes con cualquier zoom.
    pane.style.setProperty('--pf-zoom', String(Math.max(0.04, v.zoom)));
  };
  if (world) new MutationObserver(syncDots).observe(world, { attributes: true, attributeFilter: ['style'] });

  /* ---------- sincronización ---------- */
  for (const id of ['paintTool', 'paintColor', 'paintSize']) $(id)?.addEventListener('change', syncTray);
  $('paintMode')?.addEventListener('change', () => {
    // Si otra parte de la app vuelve a modo selección (por ejemplo al crear un texto), se cierra la bandeja de lápices.
    if (drawing && paintMode() !== 'draw') stopDrawing(false);
  });
  $('tabPaint')?.addEventListener('click', () => setTimeout(() => {
    if (view === 'gallery') renderGallery();
    else refreshSelection();
  }, 0));
  window.addEventListener('guionero-project-activated', e => { if (!e?.detail?.live) setView('gallery'); });
  window.addEventListener('resize', () => { if (!menu.hidden && menuAnchor) placeFloating(menu, menuAnchor); });

  /* Toques en los botones flotantes. Después de dibujar con el dedo, Chrome para Android a veces
     no convierte el siguiente toque en un clic (llegan pointerdown y pointerup, pero no click),
     y el botón ✓ o los lápices parecían no responder. Si tras un toque corto y quieto sobre uno
     de estos botones no llega el clic, se activa el botón igualmente. */
  let touchTap = null;
  let pendingTap = null;
  const tapButton = target => {
    const button = target?.closest?.('button');
    if (!button || !pane.contains(button) || button.disabled) return null;
    if (button.closest('#paintWorkarea') || button.classList.contains('pf-board-open')) return null;
    return button;
  };
  pane.addEventListener('pointerdown', event => {
    touchTap = null;
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    const button = tapButton(event.target);
    if (button) touchTap = { button, id: event.pointerId, x: event.clientX, y: event.clientY, at: performance.now() };
  }, true);
  pane.addEventListener('pointerup', event => {
    const tap = touchTap;
    touchTap = null;
    if (!tap || event.pointerId !== tap.id) return;
    if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 12 || performance.now() - tap.at > 600) return;
    if (tapButton(event.target) !== tap.button) return;
    clearTimeout(pendingTap?.timer);
    const button = tap.button;
    pendingTap = { button, timer: setTimeout(() => {
      pendingTap = null;
      if (button.isConnected && !button.disabled && button.getClientRects().length) button.click();
    }, 380) };
  }, true);
  pane.addEventListener('pointercancel', () => { touchTap = null; }, true);
  pane.addEventListener('click', event => {
    if (pendingTap && event.isTrusted) { clearTimeout(pendingTap.timer); pendingTap = null; }
  }, true);

  window.GuioneroPaintFreeform = {
    showGallery: () => setView('gallery'),
    openBoard: id => openBoard(id),
    startDrawing: tool => startDrawing(tool),
    stopDrawing: () => stopDrawing(true),
    getView: () => ({ view, drawing, touches: pointers.size, holding: hold ? (hold.active ? 'moving' : 'waiting') : null, gesture: gesture?.type || null })
  };

  syncTray();
  setView('gallery');
  syncDots();
})();
