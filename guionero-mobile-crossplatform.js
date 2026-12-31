/* Guionero mobile-only experience bridge: Android and iPhone/iPad browsers. */
(() => {
  'use strict';
  if (window.__guioneroMobileTouchDevice !== true) return;

  const $ = (id) => document.getElementById(id);
  const body = document.body;
  body.classList.add('guionero-mobile-device');
  // El estilo se agrega al final de la cascada para que las reglas móviles anteriores
  // no puedan esconder la barra ni volver a insertar Gestión de guiones en el editor.
  if (!$('guioneroMobileScriptDrawerStyle')) {
    const mobileStyle = document.createElement('style');
    mobileStyle.id = 'guioneroMobileScriptDrawerStyle';
    mobileStyle.textContent = `
      body.guionero-mobile-device .sidebar {
        overflow-x:hidden; overflow-y:auto; overscroll-behavior:contain;
        -webkit-overflow-scrolling:touch;
      }
      body.guionero-mobile-device #projectManagementDock.project-management-mobile {
        flex:0 0 auto; max-height:none!important; overflow:visible!important;
        margin:9px 12px 13px; padding:10px; border:1px solid var(--line);
        border-radius:11px; background:var(--app);
      }
      body.guionero-mobile-device #projectManagementDock.project-management-mobile::before {
        content:"ADMINISTRACIÓN DEL PROYECTO"; display:block; margin:0 0 8px;
        color:var(--muted); font:800 9px/1.4 system-ui,sans-serif; letter-spacing:.1em;
      }
      body.guionero-mobile-device #projectManagementDock .script-project-toolbar {
        display:flex; flex-direction:column; align-items:stretch; flex-wrap:nowrap;
        gap:7px; width:100%; max-width:100%;
      }
      body.guionero-mobile-device #projectManagementDock .script-project-toolbar>* {
        width:100%; max-width:100%; min-width:0;
      }
      body.guionero-mobile-device #projectManagementDock #projectLibraryStatus {
        display:block; white-space:normal;
      }
      body.guionero-mobile-device #paneScript.active {
        display:flex; flex:1 1 auto; flex-direction:column;
        min-width:0; min-height:0; overflow:hidden;
      }
      body.guionero-mobile-device #paneScript>#workspace {
        flex:1 1 auto; min-width:0; min-height:0; overflow:auto;
        overscroll-behavior:contain; -webkit-overflow-scrolling:touch;
      }
      body.guionero-mobile-device #guioneroMobileScriptToolbar {
        position:relative; z-index:1005; display:flex!important; flex:0 0 auto;
        align-items:stretch; width:100%; max-width:100%;
        min-height:58px; max-height:60px; margin:0; padding:6px 8px;
        overflow-x:auto; overflow-y:hidden; flex-wrap:nowrap;
        border:0; border-bottom:1px solid var(--line); border-radius:0;
        background:var(--panel); box-shadow:0 4px 12px rgba(0,0,0,.06);
        -webkit-overflow-scrolling:touch; overscroll-behavior-x:contain;
        scrollbar-width:none; touch-action:pan-x; visibility:visible!important;
      }
      body.guionero-mobile-device #guioneroMobileScriptToolbar::-webkit-scrollbar {display:none}
      body.guionero-mobile-device #guioneroMobileScriptToolbar button {
        flex:0 0 auto; min-width:68px; min-height:44px; padding:4px 8px;
        touch-action:manipulation;
      }
      body.guionero-mobile-device.android-script-focus #guioneroMobileScriptToolbar,
      body.guionero-mobile-device.android-keyboard-visible #guioneroMobileScriptToolbar {
        display:flex!important; visibility:visible!important;
      }
      body.guionero-mobile-device #mobileMenuBtn {
        position:relative; z-index:1002;
      }
      body.guionero-mobile-device #mobileMenuBtn[aria-expanded="true"] {
        border-color:var(--accent); background:var(--accent-soft); color:var(--accent);
      }
      @media (orientation:landscape) and (max-height:520px) {
        body.guionero-mobile-device #guioneroMobileScriptToolbar {
          min-height:52px; max-height:54px; padding-top:4px; padding-bottom:4px;
        }
      }`;
    document.head.appendChild(mobileStyle);
  }

  // El menú de las tres rayitas abre el mismo drawer que contiene la gestión.
  const mobileMenu = $('mobileMenuBtn');
  const mobileSidebar = $('sidebar');
  if (mobileMenu && mobileSidebar) {
    // En móviles táctiles el menú queda en el extremo izquierdo de la cabecera,
    // fuera del grupo de acciones de la derecha. En escritorio este archivo no se ejecuta.
    const mobileTopbar = document.querySelector('.topbar');
    const documentHeading = mobileTopbar?.querySelector('.doc-heading');
    if (mobileTopbar && documentHeading && mobileMenu.parentElement !== mobileTopbar) {
      mobileTopbar.insertBefore(mobileMenu, documentHeading);
    }
    const syncMenuState = () => {
      const open = mobileSidebar.classList.contains('open');
      mobileMenu.setAttribute('aria-expanded', String(open));
      mobileMenu.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
      mobileMenu.title = open ? 'Cerrar menú' : 'Abrir menú';
    };
    mobileMenu.addEventListener('click', () => requestAnimationFrame(syncMenuState));
    if ('MutationObserver' in window) {
      const drawerObserver = new MutationObserver(syncMenuState);
      drawerObserver.observe(mobileSidebar, {attributes:true, attributeFilter:['class']});
    }
    const closeDrawer = () => {
      mobileSidebar.classList.remove('open');
      syncMenuState();
    };
    // Cerrar antes de que actúen los botones. New Script usa un listener de captura
    // que detiene el bubbling; por eso el cierre se delega en document en fase de captura.
    document.addEventListener('click', event => {
      const action = event.target.closest?.(
        '#newScriptBtn,#projectImportBtn,#projectSaveBtn,' +
        '#projectSaveAsBtn,#guioneroStructureBtn,#guioneroSettingsBtn,.nav-item:not([aria-expanded]),.nav-page'
      );
      if (action && mobileSidebar.contains(action)) closeDrawer();
    }, true);
    $('savedScriptSelect')?.addEventListener('change', closeDrawer);
    syncMenuState();
  }

  /* Teclado en pantalla.
     Chrome para Android y Safari en iPhone reducen solo el visualViewport cuando aparece el
     teclado: innerHeight y 100dvh no cambian, así que la parte baja del editor quedaba debajo
     del teclado. Mientras se escribe, la app se ajusta al área visible y el cursor se mantiene
     a la vista. Paint queda fuera para no cambiar el tamaño del lienzo. */
  const root = document.documentElement;
  const isEditable = el => !!(el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName || '') &&
    !/^(checkbox|radio|range|color|button|submit|file)$/i.test(el.type || '')));
  let fullHeight = window.innerHeight || 0;
  let fullWidth = window.innerWidth || 0;
  let viewportFrame = 0;
  const syncKeyboardViewport = () => {
    if (viewportFrame) cancelAnimationFrame(viewportFrame);
    viewportFrame = requestAnimationFrame(() => {
      viewportFrame = 0;
      const vv = window.visualViewport;
      const w = window.innerWidth || 0, h = window.innerHeight || 0;
      if (Math.abs(w - fullWidth) > 80) { fullWidth = w; fullHeight = h; }
      const active = document.activeElement;
      const editing = isEditable(active);
      if (!editing && h > fullHeight) fullHeight = h;
      const visibleHeight = vv ? vv.height : h;
      const keyboard = editing && fullHeight - Math.min(visibleHeight, h) > 120 &&
        !active.closest?.('#panePaint');
      body.classList.toggle('guionero-keyboard-open', keyboard);
      body.classList.toggle('guionero-keyboard-script', keyboard && !!active.closest?.('#script'));
      if (keyboard) {
        root.style.setProperty('--guionero-vv-top', Math.max(0, vv ? vv.offsetTop : 0) + 'px');
        root.style.setProperty('--guionero-vv-height', Math.max(160, visibleHeight) + 'px');
      }
      keepActiveScriptLineVisible();
    });
  };

  // Mantiene visible el cursor (no la línea completa, que puede ser más alta que la pantalla).
  let activeLineFrame = 0;
  function keepActiveScriptLineVisible() {
    if (activeLineFrame) cancelAnimationFrame(activeLineFrame);
    activeLineFrame = requestAnimationFrame(() => {
      activeLineFrame = 0;
      const workspace = $('workspace');
      const editor = $('script');
      if (!workspace || !editor || !$('paneScript')?.classList.contains('active')) return;
      if (!editor.contains(document.activeElement) && document.activeElement !== editor) return;
      const selection = window.getSelection?.();
      let node = selection?.anchorNode || document.activeElement;
      // Safari puede dejar el cursor en #script mismo (al tocar una línea vacía): la línea es la
      // de ese hijo. Antes se tomaba la línea marcada, que podía ser la última del guion, y la
      // pantalla saltaba al final.
      const betweenLines = node === editor && selection?.rangeCount;
      if (betweenLines) {
        const kids = editor.childNodes, at = selection.anchorOffset;
        node = [kids[at], kids[at - 1]].find(n => n?.nodeType === 1 && n.classList?.contains('script-line')) || null;
        if (!node) return;
      }
      if (node?.nodeType === Node.TEXT_NODE) node = node.parentElement;
      const selectionInEditor = !!selection?.rangeCount && editor.contains(selection.anchorNode);
      const line = node?.closest?.('#script .script-line') ||
        (selectionInEditor ? null : editor.querySelector('.script-line[data-active="true"]'));
      if (!line) return;
      let rect = null;
      if (selection?.rangeCount && editor.contains(selection.anchorNode) && !betweenLines) {
        const caret = selection.getRangeAt(0).cloneRange();
        caret.collapse(false);
        const box = caret.getClientRects?.()[0] || caret.getBoundingClientRect();
        if (box && (box.height || box.width)) rect = box;
      }
      if (!rect) rect = line.getBoundingClientRect();
      const view = workspace.getBoundingClientRect();
      const vv = window.visualViewport;
      const visibleTop = Math.max(view.top, vv ? vv.offsetTop : 0);
      const visibleBottom = Math.min(view.bottom, vv ? vv.offsetTop + vv.height : window.innerHeight);
      const margin = 28;
      if (rect.bottom > visibleBottom - margin) {
        workspace.scrollTop += rect.bottom - visibleBottom + margin;
      } else if (rect.top < visibleTop + 8) {
        workspace.scrollTop -= visibleTop - rect.top + 8;
      }
    });
  }
  document.addEventListener('focusin', syncKeyboardViewport, true);
  document.addEventListener('focusout', () => setTimeout(syncKeyboardViewport, 120), true);
  window.addEventListener('resize', syncKeyboardViewport, {passive:true});
  window.addEventListener('orientationchange', () => { fullHeight = 0; setTimeout(syncKeyboardViewport, 250); }, {passive:true});
  window.visualViewport?.addEventListener('resize', syncKeyboardViewport, {passive:true});
  window.visualViewport?.addEventListener('scroll', syncKeyboardViewport, {passive:true});
  // Al escribir o pulsar Intro cerca del borde inferior, la línea nueva no se esconde.
  $('script')?.addEventListener('input', keepActiveScriptLineVisible);
  // Al pasar una línea a la hoja siguiente (guionero-script-pages.js), el cursor baja con ella.
  window.addEventListener('guionero-script-paginated', keepActiveScriptLineVisible);
  $('script')?.addEventListener('keyup', event => {
    if (event.key === 'Enter' || event.key === 'Backspace') keepActiveScriptLineVisible();
  });
  syncKeyboardViewport();

  /* Final del guion en el teléfono (2026-12-20).
     Antes se podía bajar hasta que el papel desaparecía y solo quedaba fondo negro: el número
     de la última página se colocaba a la altura de una página entera (900 px) aunque el papel
     midiera menos, y ese número estiraba la zona de desplazamiento. Ahora el número se queda
     dentro del papel y debajo de la última línea hay papel en blanco justo para poder subirla
     hasta arriba de la pantalla, y no más. Así el teclado nunca tapa lo que se escribe.
     2026-12-26: ese papel tampoco pasa del final de la hoja. Antes, si la última línea quedaba
     cerca del final, debajo se veía un trozo de otra hoja que no existe. */
  const paper = $('paper');
  const workspace = $('workspace');
  const scriptEditor = $('script');
  const ROOM_TOP = 16; // la última línea puede subir hasta 16 px debajo del borde superior
  const PAGE_NUMBER_HEIGHT = 31; // el mismo desfase que usa updatePageNumbers en index.html
  function keepPageNumbersInsidePaper() {
    const layer = $('scriptPageNumbers');
    if (!paper || !layer) return;
    // El papel en blanco del final no cuenta como otra página: solo se numera lo que ocupa el guion.
    const raw = (getComputedStyle(paper).backgroundSize || '').match(/[0-9]+(?:\.[0-9]+)?px/g) || [];
    const size = raw.length ? parseFloat(raw[raw.length - 1]) : 0;
    const pageHeight = size > 300 ? size : (window.innerWidth <= 760 ? 900 : 1122);
    const scriptEnd = scriptEditor ? scriptEditor.offsetTop + scriptEditor.offsetHeight - (parseFloat(paper.style.getPropertyValue('--guionero-script-end-trim')) || 0) : paper.clientHeight;
    [...layer.children].forEach((item, index) => {
      item.style.display = index > 0 && index * pageHeight >= scriptEnd ? 'none' : '';
    });
    for (const item of layer.children) {
      const limit = Math.max(0, paper.clientHeight - Math.max(PAGE_NUMBER_HEIGHT, item.offsetHeight + 4));
      const top = parseFloat(item.style.top);
      if (Number.isFinite(top) && top > limit) item.style.top = limit + 'px';
    }
  }
  let roomFrame = 0;
  function syncScriptEndRoom() {
    if (roomFrame) return;
    roomFrame = requestAnimationFrame(() => {
      roomFrame = 0;
      if (!paper || !workspace || !scriptEditor) return;
      const clientHeight = workspace.clientHeight;
      if (!clientHeight || !$('paneScript')?.classList.contains('active')) return;
      const lines = scriptEditor.querySelectorAll(':scope > .script-line, :scope > .script-visual-reference');
      const last = lines[lines.length - 1];
      const references = $('scriptReferences');
      let room = 0;
      const sheetEnd = window.GuioneroScriptPages?.trimSheetEnd?.() ?? null;
      // Con imágenes de referencia debajo del papel, ellas ya son el final del guion.
      if (last && !(references && references.offsetHeight > 0)) {
        room = parseFloat(root.style.getPropertyValue('--guionero-script-end-room')) || 0;
        for (let i = 0; i < 4; i++) {
          const view = workspace.getBoundingClientRect();
          const lastTop = last.getBoundingClientRect().top - view.top - workspace.clientTop + workspace.scrollTop;
          const maxScroll = workspace.scrollHeight - workspace.clientHeight;
          const delta = lastTop - ROOM_TOP - maxScroll;
          // Lo que falta del papel (sin contar el espacio ya puesto) hasta el final de la hoja.
          const left = sheetEnd === null ? Infinity : Math.max(0, Math.floor(sheetEnd - (paper.clientHeight - room)));
          const next = Math.min(left, Math.max(0, Math.round(room + delta)));
          if (next === room) break;
          room = next;
          root.style.setProperty('--guionero-script-end-room', room + 'px');
        }
      }
      root.style.setProperty('--guionero-script-end-room', room + 'px');
      keepPageNumbersInsidePaper();
    });
  }
  if (paper && workspace && scriptEditor) {
    if (window.ResizeObserver) {
      const resize = new ResizeObserver(syncScriptEndRoom);
      resize.observe(scriptEditor);
      resize.observe(workspace);
    }
    const watchNumbers = new MutationObserver(keepPageNumbersInsidePaper);
    const watchLayer = () => {
      const layer = $('scriptPageNumbers');
      if (layer && !layer.__guioneroWatched) {
        layer.__guioneroWatched = true;
        watchNumbers.observe(layer, {childList: true});
        keepPageNumbersInsidePaper();
      }
    };
    new MutationObserver(watchLayer).observe(paper, {childList: true});
    watchLayer();
    // Tocar el papel en blanco del final lleva el cursor al final de la última línea, como en
    // el resto de la hoja.
    paper.addEventListener('click', event => {
      if (event.guioneroTapHandled) return; // el toque empezó en una línea del guion (index.html)
      if (event.target !== paper || event.clientY <= scriptEditor.getBoundingClientRect().bottom) return;
      const lines = scriptEditor.querySelectorAll(':scope > .script-line');
      const last = lines[lines.length - 1];
      if (!last) return;
      scriptEditor.focus({preventScroll: true});
      const range = document.createRange();
      range.selectNodeContents(last);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      keepActiveScriptLineVisible();
    });
    scriptEditor.addEventListener('input', syncScriptEndRoom);
    $('tabScript')?.addEventListener('click', () => setTimeout(syncScriptEndRoom, 0));
    window.addEventListener('resize', syncScriptEndRoom, {passive: true});
    window.visualViewport?.addEventListener('resize', syncScriptEndRoom, {passive: true});
    syncScriptEndRoom();
  }

  function mobileToast(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(mobileToast.timer);
    mobileToast.timer = setTimeout(() => toast.classList.remove('show'), 2400);
  }

  /* Script: los botones móviles convierten la línea activa sin abrir el selector de creación. */
  const scriptPane = $('paneScript');
  const script = $('script');
  const formatDetails = $('androidScriptFormatDetails');
  if (scriptPane && script && !$('guioneroMobileScriptToolbar')) {
    if (!$('guioneroMobileScriptToolbarStyle')) {
      const style = document.createElement('style');
      style.id = 'guioneroMobileScriptToolbarStyle';
      style.textContent = '.guionero-mobile-script-toolbar{position:relative;z-index:35;flex:0 0 auto;display:flex;align-items:stretch;gap:6px;width:100%;max-width:100%;box-sizing:border-box;overflow-x:auto;overflow-y:hidden;padding:7px 9px;border-bottom:1px solid var(--line);background:var(--panel);-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain;scrollbar-width:none}.guionero-mobile-script-toolbar::-webkit-scrollbar{display:none}.guionero-mobile-script-tool{display:flex;flex:0 0 auto;min-width:68px;min-height:44px;flex-direction:column;align-items:center;justify-content:center;gap:2px;padding:4px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel);color:var(--ink);font:700 10px/1.2 system-ui,sans-serif;touch-action:manipulation}.guionero-mobile-script-tool:active,.guionero-mobile-script-tool:focus-visible{border-color:var(--accent);background:var(--accent-soft);outline:none}.guionero-mobile-script-tool .mobile-tool-icon{font-size:15px;line-height:1}.guionero-mobile-script-tool .mobile-tool-label{white-space:nowrap}';
      document.head.appendChild(style);
    }
    const bar = document.createElement('div');
    bar.id = 'guioneroMobileScriptToolbar';
    bar.className = 'guionero-mobile-script-toolbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', 'Herramientas de formato del guion');
    const entries = [
      ['SCENE', 'Escena'],
      ['CHARACTER', 'Personaje'],
      ['DIALOGUE', 'Diálogo'],
      ['INTRO', 'Intro'],
      ['ACTION', 'Acción'],
      ['PARENTHETICAL', 'Parentética'],
      ['TRANSITION', 'Transición']
    ];
    function applyType(type) {
      const apply = window.GuioneroApplyScriptElementType;
      if (typeof apply !== 'function' || apply(type) !== true) {
        mobileToast('Coloca el cursor en la línea que quieres cambiar.');
      }
    }
    entries.forEach(([type, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'guionero-mobile-script-tool';
      button.dataset.scriptType = type;
      button.title = label;
      button.setAttribute('aria-label', label);
      const icon = document.createElement('span');
      icon.className = 'mobile-tool-icon';
      icon.setAttribute('aria-hidden', 'true');
      // El dibujo lo pone guionero-panel.css según data-script-type.
      const caption = document.createElement('span');
      caption.className = 'mobile-tool-label';
      caption.textContent = label;
      button.append(icon, caption);
      button.addEventListener('click', () => applyType(type));
      bar.appendChild(button);
    });
    // Agregar una imagen en la línea donde está el cursor, sin pasar por Node ni Paint.
    const picture = document.createElement('button');
    picture.type = 'button'; picture.className = 'guionero-mobile-script-tool'; picture.id = 'guioneroMobileScriptImage';
    picture.title = 'Agregar imagen'; picture.setAttribute('aria-label', 'Agregar imagen');
    picture.innerHTML = '<span class="mobile-tool-icon" aria-hidden="true"></span><span class="mobile-tool-label">Imagen</span>';
    picture.addEventListener('click', () => window.GuioneroStudio?.chooseScriptImage?.());
    bar.appendChild(picture);
    // La barra vive fuera del contenedor #workspace que desplaza el guion: permanece siempre a la vista.
    const reference = $('workspace') || formatDetails || $('scriptFormatToolbar')?.parentElement || $('scriptProjectToolbar');
    if (reference?.parentNode) reference.parentNode.insertBefore(bar, reference);
    else scriptPane.insertBefore(bar, scriptPane.firstChild);
  }

  /* «Formato y sombreado» y «Enfocar» comparten una fila: antes ocupaban dos filas
     completas encima del papel y dejaban poco espacio para escribir en teléfonos pequeños. */
  const focusButton = $('androidScriptFocusButton');
  const formatRowDetails = $('androidScriptFormatDetails');
  if (focusButton && formatRowDetails && formatRowDetails.parentNode === focusButton.parentNode &&
      !$('guioneroMobileScriptActions')) {
    const row = document.createElement('div');
    row.id = 'guioneroMobileScriptActions';
    row.className = 'guionero-mobile-script-actions';
    formatRowDetails.parentNode.insertBefore(row, formatRowDetails);
    row.append(formatRowDetails, focusButton);
  }

  /* Paint: surface common actions without replacing the original controls. */
  const paintPane = $('panePaint');
  const dock = $('androidPaintDock');
  if (paintPane && dock && !dock.dataset.mobileEnhanced) {
    dock.dataset.mobileEnhanced = 'true';
    const makeButton = (id, glyph, label, action) => {
      if ($(id)) return $(id);
      const button = document.createElement('button');
      button.type = 'button';
      button.id = id;
      button.title = label;
      button.setAttribute('aria-label', label);
      button.innerHTML = '<span class="dock-symbol" aria-hidden="true"></span><span></span>';
      button.children[0].textContent = glyph;
      button.children[1].textContent = label;
      button.addEventListener('click', action);
      dock.appendChild(button);
      return button;
    };
    makeButton('guioneroMobilePaintDraw', '✎', 'Dibujar', () => {
      const mode = $('paintMode'), tool = $('paintTool');
      if (mode) { mode.value = 'draw'; mode.dispatchEvent(new Event('change', { bubbles: true })); }
      if (tool) { tool.value = 'pen'; tool.dispatchEvent(new Event('change', { bubbles: true })); }
    });
    makeButton('guioneroMobilePaintText', 'T', 'Texto', () => $('paintTextBtn')?.click());
    makeButton('guioneroMobilePaintImage', '▧', 'Imagen', () => $('paintImport')?.click());
    makeButton('guioneroMobilePaintPan', '✋', 'Mover', () => $('paintPanMode')?.click());

    const gridButton = makeButton('guioneroMobilePaintGrid', '⠿', 'Cuadrícula', () => {
      const hidden = body.classList.toggle('guionero-paint-grid-hidden');
      gridButton.setAttribute('aria-pressed', String(!hidden));
      gridButton.children[1].textContent = hidden ? 'Sin puntos' : 'Cuadrícula';
      try { window.__guioneroSafeStorage?.setItem('guionero_mobile_paint_grid_hidden_v1', String(hidden)); } catch (_) {}
    });
    let gridHidden = false;
    try { gridHidden = window.__guioneroSafeStorage?.getItem('guionero_mobile_paint_grid_hidden_v1') === 'true'; } catch (_) {}
    body.classList.toggle('guionero-paint-grid-hidden', gridHidden);
    gridButton.setAttribute('aria-pressed', String(!gridHidden));
    gridButton.children[1].textContent = gridHidden ? 'Sin puntos' : 'Cuadrícula';

    if (!$('guioneroMobilePaintShapeMenu')) {
      const menu = document.createElement('div');
      menu.id = 'guioneroMobilePaintShapeMenu';
      menu.className = 'guionero-mobile-shape-menu';
      menu.hidden = true;
      const shapeEntries = [['rect', '▭', 'Rectángulo'], ['ellipse', '◯', 'Elipse']];
      shapeEntries.forEach(([value, glyph, label]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.paintShape = value;
        button.textContent = glyph + ' ' + label;
        button.addEventListener('click', () => {
          const mode = $('paintMode'), tool = $('paintTool');
          if (mode) { mode.value = 'draw'; mode.dispatchEvent(new Event('change', { bubbles: true })); }
          if (tool) { tool.value = value; tool.dispatchEvent(new Event('change', { bubbles: true })); }
          menu.hidden = true;
          mobileToast('Arrastra el dedo sobre el lienzo para crear la forma.');
        });
        menu.appendChild(button);
      });
      paintPane.appendChild(menu);
    }
    makeButton('guioneroMobilePaintShapes', '◇', 'Formas', () => {
      const menu = $('guioneroMobilePaintShapeMenu');
      if (menu) menu.hidden = !menu.hidden;
    });
    document.addEventListener('pointerdown', (event) => {
      const menu = $('guioneroMobilePaintShapeMenu');
      if (menu && !menu.hidden && !menu.contains(event.target) && !event.target.closest('#guioneroMobilePaintShapes')) menu.hidden = true;
    }, true);
  }
  /* Add real rectangle/ellipse drawing to the existing active raster layer.
     It uses the app's undo and save bridge; imported projects remain unchanged. */
  const paintTool = $('paintTool');
  if (paintTool) {
    [['rect', 'Rectángulo'], ['ellipse', 'Elipse']].forEach(([value, label]) => {
      if (![...paintTool.options].some(option => option.value === value)) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = label;
        paintTool.appendChild(option);
      }
    });
  }

  const shapeCanvas = $('paintCanvas');
  if (shapeCanvas && !shapeCanvas.dataset.mobileShapeHandlers) {
    shapeCanvas.dataset.mobileShapeHandlers = 'true';
    const shapeContext = shapeCanvas.getContext('2d');
    let shapeDrag = null;

    const getShapePoint = event => {
      const rect = shapeCanvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * shapeCanvas.width / Math.max(1, rect.width),
        y: (event.clientY - rect.top) * shapeCanvas.height / Math.max(1, rect.height)
      };
    };

    const drawShapePreview = event => {
      if (!shapeDrag || event.pointerId !== shapeDrag.pointerId) return;
      const current = getShapePoint(event);
      const left = Math.min(shapeDrag.start.x, current.x);
      const top = Math.min(shapeDrag.start.y, current.y);
      const width = Math.abs(current.x - shapeDrag.start.x);
      const height = Math.abs(current.y - shapeDrag.start.y);
      shapeContext.putImageData(shapeDrag.before, 0, 0);
      shapeContext.save();
      shapeContext.globalAlpha = Math.max(0.05, Math.min(1, Number($('guioneroMobilePaintShapeOpacity')?.value ?? 100) / 100));
      shapeContext.strokeStyle = $('paintColor')?.value || '#202124';
      shapeContext.lineWidth = Math.max(1, Number($('paintSize')?.value) || 5);
      shapeContext.lineJoin = 'round';
      shapeContext.lineCap = 'round';
      shapeContext.beginPath();
      if (shapeDrag.tool === 'ellipse') {
        shapeContext.ellipse(left + width / 2, top + height / 2, Math.max(0.5, width / 2), Math.max(0.5, height / 2), 0, 0, Math.PI * 2);
      } else {
        shapeContext.rect(left, top, width, height);
      }
      shapeContext.stroke();
      shapeContext.restore();
    };

    const finishShape = event => {
      if (!shapeDrag || event.pointerId !== shapeDrag.pointerId) return;
      if (event.type === 'pointercancel') {
        shapeContext.putImageData(shapeDrag.before, 0, 0);
      } else {
        const studio = window.GuioneroStudio;
        const current = getShapePoint(event);
        const box = {
          x: Math.min(shapeDrag.start.x, current.x),
          y: Math.min(shapeDrag.start.y, current.y),
          w: Math.abs(current.x - shapeDrag.start.x),
          h: Math.abs(current.y - shapeDrag.start.y)
        };
        if (studio?.addPaintShape && $('panePaint')?.classList.contains('pf-enabled')) {
          /* En la pizarra la forma es un objeto: se puede mover y cambiar de tamaño después. */
          shapeContext.putImageData(shapeDrag.before, 0, 0);
          if (box.w >= 4 || box.h >= 4) {
            studio.addPaintShape({
              shape: shapeDrag.tool, ...box,
              color: $('paintColor')?.value || '#202124',
              strokeWidth: Math.max(1, Number($('paintSize')?.value) || 5),
              opacity: Math.max(0.05, Math.min(1, Number($('guioneroMobilePaintShapeOpacity')?.value ?? 100) / 100))
            }, { undo: false });
          }
        } else {
          drawShapePreview(event);
          try { studio?.exportState?.(); } catch (_) {}
        }
      }
      shapeDrag = null;
      event.preventDefault();
      event.stopPropagation();
    };

    window.addEventListener('pointerdown', event => {
      if (!shapeCanvas.contains(event.target)) {
        if (shapeDrag && event.pointerType === 'touch' && event.pointerId !== shapeDrag.pointerId) {
          shapeContext.putImageData(shapeDrag.before, 0, 0);
          shapeDrag = null;
        }
        return;
      }
      const selectedTool = $('paintTool')?.value;
      if (!['rect', 'ellipse'].includes(selectedTool) || $('paintMode')?.value !== 'draw') return;
      if (shapeDrag) {
        shapeContext.putImageData(shapeDrag.before, 0, 0);
        shapeDrag = null;
        return;
      }
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      try { window.GuioneroStudio?.recordPaintUndo?.(); } catch (_) {}
      shapeDrag = {
        pointerId: event.pointerId,
        tool: selectedTool,
        start: getShapePoint(event),
        before: shapeContext.getImageData(0, 0, shapeCanvas.width, shapeCanvas.height)
      };
      try { shapeCanvas.setPointerCapture(event.pointerId); } catch (_) {}
    }, true);

    window.addEventListener('pointermove', event => {
      if (!shapeDrag || event.pointerId !== shapeDrag.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      drawShapePreview(event);
    }, true);
    window.addEventListener('pointerup', finishShape, true);
    window.addEventListener('pointercancel', finishShape, true);
  }

  const shapeMenu = $('guioneroMobilePaintShapeMenu');
  if (shapeMenu && !$('guioneroMobilePaintShapeOptions')) {
    const panel = document.createElement('div');
    panel.id = 'guioneroMobilePaintShapeOptions';
    panel.className = 'guionero-mobile-shape-options';
    panel.hidden = true;
    const label = document.createElement('label');
    label.textContent = 'Transparencia de la forma';
    const range = document.createElement('input');
    range.type = 'range';
    range.id = 'guioneroMobilePaintShapeOpacity';
    range.min = '5';
    range.max = '100';
    range.value = '100';
    range.setAttribute('aria-label', 'Transparencia de las formas');
    label.appendChild(range);
    panel.appendChild(label);
    paintPane.appendChild(panel);
    const syncShapeOptions = () => {
      panel.hidden = !['rect', 'ellipse'].includes($('paintTool')?.value);
    };
    $('paintTool')?.addEventListener('change', syncShapeOptions);
    syncShapeOptions();
  }

})();
