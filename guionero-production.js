/* Guionero · herramientas de grabación y edición.
 *
 * - Modo teleprompter: muestra lo que dicen los personajes en letra grande y lo desplaza solo.
 * - Lista de grabación y edición: junta todas las ACCIONES del guion, en orden, con su escena,
 *   para que el editor sepa qué pasa en cada parte. Se puede leer aquí, marcar, copiar y descargar.
 *
 * Las dos se activan y desactivan en Configuración → Herramientas de grabación. Cuando están
 * activas aparecen como botones en el menú (debajo de ESTRUCTURA / CONFIGURACIÓN).
 *
 * API pública (la usan otras partes de Guionero, por ejemplo compartir con el editor):
 *   window.GuioneroEditList.getItems()            → acciones del guion actual, en orden:
 *       [{number, key, text, scene, sceneNumber, done, note, next:{character,text,preview}|null, blockIndex}]
 *   window.GuioneroEditList.getSections()         → las mismas acciones agrupadas por escena
 *   window.GuioneroEditList.fromBlocks(blocks)    → lo mismo a partir de [{type,text}] cualquiera
 *   window.GuioneroEditList.toText(opts)          → la lista como texto plano (lo que se descarga)
 *   window.GuioneroEditList.download()            → descarga el .txt
 *   window.GuioneroEditList.open() / close()      → abre o cierra el panel
 *   window.GuioneroEditList.isEnabled()
 *   evento window 'guionero-edit-list-change'     → detail: {items, sections}
 *   window.GuioneroProduction.getSettings() / setEnabled('teleprompter'|'editList', bool)
 *   window.GuioneroTeleprompter.open() / close() / fromBlocks(blocks)
 *
 * La parte de datos (fromBlocks, toText) no usa el navegador y también se puede cargar en Node.
 */
(function (root, factory) {
  'use strict';
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  if (typeof window !== 'undefined' && typeof document !== 'undefined') core.installBrowser(window, document);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const clean = value => String(value == null ? '' : value).replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/\s+/g, ' ').trim();
  const normType = type => {
    const t = String(type || 'ACTION').toUpperCase();
    return ['SCENE', 'ACTION', 'CHARACTER', 'PARENTHETICAL', 'DIALOGUE', 'TRANSITION', 'INTRO'].includes(t) ? t : 'ACTION';
  };

  // Voces de un guion de YouTube: valen hasta el final de su parte (guionero-youtube.js).
  const VOICE = /^(?:VOZ EN OFF|VOICE OVER|A C[ÁA]MARA|EN C[ÁA]MARA|ON CAMERA)$/;

  function hash(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(36);
  }

  function snippet(text, maxWords) {
    const words = clean(text).split(' ').filter(Boolean);
    if (words.length <= maxWords) return words.join(' ');
    return words.slice(0, maxWords).join(' ') + '…';
  }

  /* Acciones del guion, en orden, con la escena en la que están y lo que se dice justo después. */
  function fromBlocks(blocks) {
    const list = Array.isArray(blocks) ? blocks : [];
    const items = [];
    const seen = Object.create(null);
    let scene = null, sceneNumber = 0, character = '';
    for (let i = 0; i < list.length; i++) {
      const type = normType(list[i] && list[i].type);
      const text = clean(list[i] && list[i].text);
      if (!text) continue;
      if (type === 'SCENE' || type === 'INTRO') { sceneNumber += 1; scene = { number: sceneNumber, heading: text, type }; if (VOICE.test(character)) character = ''; continue; }
      if (type === 'CHARACTER') { character = text.toLocaleUpperCase('es'); continue; }
      if (type !== 'ACTION') continue;
      let next = null, speaker = '';
      for (let j = i + 1; j < list.length; j++) {
        const t = normType(list[j] && list[j].type), x = clean(list[j] && list[j].text);
        if (!x) continue;
        if (t === 'ACTION' || t === 'SCENE' || t === 'INTRO' || t === 'TRANSITION') break;
        if (t === 'CHARACTER') { speaker = x.toLocaleUpperCase('es'); continue; }
        if (t === 'DIALOGUE') { next = { character: speaker || character || '', text: x, preview: snippet(x, 10) }; break; }
      }
      const base = hash(text.toLocaleLowerCase('es'));
      seen[base] = (seen[base] || 0) + 1;
      items.push({
        number: items.length + 1,
        key: base + '-' + seen[base],
        text,
        blockIndex: i,
        scene: scene ? scene.heading : '',
        sceneNumber: scene ? scene.number : 0,
        next,
        // Texto corto para quien edita: lo que se dice justo después de la acción.
        note: next ? 'Después ' + (next.character || 'alguien') + ' dice: «' + next.preview + '»' : ''
      });
    }
    return items;
  }

  function groupSections(items) {
    const sections = [];
    for (const item of items) {
      let last = sections[sections.length - 1];
      if (!last || last.sceneNumber !== item.sceneNumber) {
        last = { sceneNumber: item.sceneNumber, heading: item.scene, items: [] };
        sections.push(last);
      }
      last.items.push(item);
    }
    return sections;
  }

  // Lo que se dice después de una acción. En un guion de YouTube habla quien lo escribió.
  function saidNext(next, en, video) {
    const who = next.character || '', open = en ? '"' : '«', close = en ? '"' : '»', quote = open + next.preview + close;
    if (video && (!who || VOICE.test(who))) return (/OFF|OVER/.test(who) ? (en ? 'Then, voice over: ' : 'Después, en voz en off: ') : (en ? 'Then you say: ' : 'Después dices: ')) + quote;
    return en ? 'Then ' + (who || 'someone') + ' says: ' + quote : 'Después ' + (who || 'alguien') + ' dice: ' + quote;
  }

  /* Texto plano para descargar o copiar. Se abre en cualquier teléfono o PC (Notas, Bloc de notas, WhatsApp…). */
  function toText(items, opts) {
    const o = opts || {};
    const en = o.language === 'en';
    const done = o.done || {};
    const out = [];
    out.push(en ? 'GUIONERO · SHOOTING AND EDITING LIST' : 'GUIONERO · LISTA DE GRABACIÓN Y EDICIÓN');
    if (o.title) out.push((en ? 'Script: ' : 'Guion: ') + clean(o.title));
    if (o.date) out.push((en ? 'Date: ' : 'Fecha: ') + o.date);
    const n = items.length;
    out.push(en ? (n + (n === 1 ? ' action' : ' actions')) : (n + (n === 1 ? ' acción' : ' acciones')));
    out.push('');
    if (!n) {
      out.push(en ? 'The script has no action lines yet.' : 'El guion todavía no tiene líneas de acción.');
      return out.join('\r\n') + '\r\n';
    }
    for (const section of groupSections(items)) {
      const label = section.heading
        ? (o.video ? (en ? 'PART ' : 'PARTE ') : en ? 'SCENE ' : 'ESCENA ') + section.sceneNumber + ' · ' + section.heading
        : (en ? 'BEFORE THE FIRST SCENE' : 'ANTES DE LA PRIMERA ESCENA');
      out.push('== ' + label + ' ==');
      for (const item of section.items) {
        out.push((done[item.key] ? '[x] ' : '[ ] ') + item.number + '. ' + item.text);
        if (item.next) {
          out.push('      ' + saidNext(item.next, en, o.video));
        }
      }
      out.push('');
    }
    return out.join('\r\n');
  }

  // Indicaciones que no se dicen: «B-ROLL: …», [zoom], (música).
  const NOTE = /^(?:B[ -]?ROLL|TOMAS? DE APOYO|TEXTO(?: EN PANTALLA)?|ON[ -]SCREEN TEXT|R[ÓO]TULO|GR[ÁA]FICO|M[ÚU]SICA|MUSIC|SONIDO|SFX|EFECTO|VISUAL(?:ES)?|EDICI[ÓO]N|CORTE|ZOOM)\s*:|^\[.*\]$|^\(.*\)$/i;

  /* Lo que se lee en el teleprompter: diálogos, con el nombre cuando cambia quien habla. */
  function teleprompterFromBlocks(blocks) {
    let list = Array.isArray(blocks) ? blocks : [];
    // Sin ningún diálogo, personaje ni escena de cine (INT./EXT.), lo escrito de corrido es lo que se va a decir.
    if (!list.some(b => b && clean(b.text) && (/^(DIALOGUE|CHARACTER)$/.test(normType(b.type)) || normType(b.type) === 'SCENE' && /^(INT|EXT)\b/i.test(clean(b.text))))) {
      list = list.map(b => b && normType(b.type) === 'ACTION' && !NOTE.test(clean(b.text)) ? { type: 'DIALOGUE', text: b.text } : b);
    }
    const out = [];
    let speaker = '', lastShown = null;
    for (const block of list) {
      const type = normType(block && block.type), text = clean(block && block.text);
      if (!text) continue;
      if (type === 'CHARACTER') { speaker = text.toLocaleUpperCase('es'); continue; }
      if (type === 'SCENE' || type === 'INTRO') { out.push({ kind: 'section', text }); lastShown = null; if (VOICE.test(speaker)) speaker = ''; continue; }
      if (type === 'PARENTHETICAL' || type === 'DIALOGUE') {
        if (speaker && speaker !== lastShown) { out.push({ kind: 'speaker', text: speaker }); lastShown = speaker; }
        out.push({ kind: type === 'DIALOGUE' ? 'line' : 'cue', text });
      }
    }
    // Quita secciones que no tienen nada que leer después.
    const result = [];
    for (let i = 0; i < out.length; i++) {
      if (out[i].kind === 'section') {
        let hasLine = false;
        for (let j = i + 1; j < out.length && out[j].kind !== 'section'; j++) if (out[j].kind === 'line') { hasLine = true; break; }
        if (!hasLine) continue;
      }
      result.push(out[i]);
    }
    return result;
  }

  function installBrowser(win, doc) {
    if (win.GuioneroEditList && win.GuioneroEditList.__installed) return;
    const $ = id => doc.getElementById(id);
    const store = () => win.__guioneroSafeStorage || win.localStorage;
    const SETTINGS_KEY = 'guionero_production_tools_v1';
    const CHECKS_KEY = 'guionero_edit_list_checks_v1';
    const PROMPTER_KEY = 'guionero_teleprompter_view_v1';
    const readJSON = (key, fallback) => { try { const v = JSON.parse(store().getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch (_) { return fallback; } };
    const writeJSON = (key, value) => { try { store().setItem(key, JSON.stringify(value)); } catch (_) {} };
    const lang = () => { const p = readJSON('guionero_app_preferences_v1', {}); return p.language === 'en' ? 'en' : 'es'; };
    const T = (es, en) => (lang() === 'en' ? en : es);
    const isVideo = () => !!win.GuioneroYouTube?.active?.();
    const isPhone = () => win.matchMedia ? win.matchMedia('(max-width: 650px)').matches : false;

    let settings = Object.assign({ teleprompter: false, editList: false }, readJSON(SETTINGS_KEY, {}));

    /* ---------- datos del guion actual ---------- */
    function lineText(el) {
      let out = '';
      const walk = n => { if (n.nodeType === 3) out += n.nodeValue || ''; else if (n.nodeType === 1) { if (n.tagName === 'BR') out += ' '; else n.childNodes.forEach(walk); } };
      el.childNodes.forEach(walk);
      return out;
    }
    function currentBlocks() {
      const script = $('script');
      if (!script) return [];
      return Array.from(script.children).filter(el => el.classList && el.classList.contains('script-line'))
        .map(el => ({ type: el.dataset.type || 'ACTION', text: lineText(el) }));
    }
    function projectKey() {
      try { const id = win.GuioneroProjectLibraryAPI && win.GuioneroProjectLibraryAPI.activeId(); if (id) return String(id); } catch (_) {}
      return 'guion:' + clean(($('mainTitle') || {}).value || '');
    }
    function doneMap() { const all = readJSON(CHECKS_KEY, {}); return all[projectKey()] || {}; }
    function setDone(key, value) {
      const all = readJSON(CHECKS_KEY, {});
      const map = all[projectKey()] || {};
      if (value) map[key] = true; else delete map[key];
      all[projectKey()] = map;
      writeJSON(CHECKS_KEY, all);
    }
    function getItems() { const done = doneMap(); return fromBlocks(currentBlocks()).map(item => Object.assign({}, item, { done: !!done[item.key] })); }
    function title() { return clean(($('mainTitle') || {}).value || '') || T('Guion sin título', 'Untitled script'); }
    function today() { try { return new Date().toLocaleDateString(lang() === 'en' ? 'en-US' : 'es-DO'); } catch (_) { return new Date().toISOString().slice(0, 10); } }
    function listText() { return toText(fromBlocks(currentBlocks()), { title: title(), date: today(), language: lang(), done: doneMap(), video: isVideo() }); }
    function fileName() {
      const base = title().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'guion';
      return base + T(' - lista de edicion.txt', ' - editing list.txt');
    }
    function download() {
      const text = listText();
      const blob = new Blob(['\ufeff' + text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = doc.createElement('a');
      a.href = url; a.download = fileName(); a.rel = 'noopener'; a.style.display = 'none';
      doc.body.appendChild(a); a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
      return { fileName: a.download, text };
    }

    /* ---------- estilos ---------- */
    function ensureStyles() {
      if ($('guioneroProductionStyles')) return;
      const link = doc.createElement('link');
      link.id = 'guioneroProductionStyles'; link.rel = 'stylesheet'; link.href = './guionero-production.css';
      doc.head.appendChild(link);
    }

    /* ---------- ajustes en Configuración ---------- */
    function saveSettings() {
      writeJSON(SETTINGS_KEY, settings);
      syncMenuButtons();
      win.dispatchEvent(new CustomEvent('guionero-production-settings-change', { detail: Object.assign({}, settings) }));
    }
    function setEnabled(name, value) {
      if (!(name in settings)) return false;
      settings[name] = !!value;
      saveSettings();
      if (!value && name === 'teleprompter') closeTeleprompter();
      if (!value && name === 'editList') closeEditList();
      renderSettingsSection();
      return settings[name];
    }
    function renderSettingsSection() {
      const section = $('guioneroProductionSettings');
      if (!section) return;
      section.querySelector('h3').textContent = T('Herramientas de grabación', 'Recording tools');
      const rows = [
        ['prefTeleprompterEnabled', 'teleprompter', T('Modo teleprompter', 'Teleprompter mode'),
          T('Muestra lo que dices en letra grande y lo sube solo mientras grabas. Útil para Reels.', 'Shows what you say in large text and scrolls it while you record. Handy for Reels.')],
        ['prefEditListEnabled', 'editList', T('Lista de grabación y edición', 'Shooting and editing list'),
          T('Junta sola todas las acciones del guion para el editor. Se puede descargar.', 'Collects every action line for your editor. You can download it.')]
      ];
      for (const [id, key, label, hint] of rows) {
        const input = $(id);
        if (!input) continue;
        input.checked = !!settings[key];
        const row = input.closest('.guionero-production-toggle');
        row.querySelector('.guionero-production-toggle-label').textContent = label;
        row.querySelector('.setting-hint').textContent = hint;
      }
      const where = section.querySelector('.guionero-production-where');
      if (where) where.textContent = T('Al activarlas aparecen como botones en el menú, debajo de Configuración.', 'When on, they appear as buttons in the menu, under Settings.');
    }
    function injectSettingsSection() {
      const modal = $('guioneroSettingsModal');
      if (!modal) return false;
      const grid = modal.querySelector('.guionero-settings-sections');
      if (!grid) return false;
      if (!$('guioneroProductionSettings')) {
        const section = doc.createElement('section');
        section.className = 'guionero-settings-section guionero-production-settings';
        section.id = 'guioneroProductionSettings';
        section.innerHTML = '<h3></h3>' +
          '<label class="guionero-production-toggle"><input type="checkbox" id="prefTeleprompterEnabled"><span><span class="guionero-production-toggle-label"></span><span class="setting-hint"></span></span></label>' +
          '<label class="guionero-production-toggle"><input type="checkbox" id="prefEditListEnabled"><span><span class="guionero-production-toggle-label"></span><span class="setting-hint"></span></span></label>' +
          '<p class="setting-hint guionero-production-where"></p>';
        grid.appendChild(section);
        $('prefTeleprompterEnabled').addEventListener('change', e => setEnabled('teleprompter', e.target.checked));
        $('prefEditListEnabled').addEventListener('change', e => setEnabled('editList', e.target.checked));
      }
      renderSettingsSection();
      return true;
    }

    /* ---------- botones en el menú ---------- */
    function closeDrawer() { const s = $('sidebar'); if (s && s.classList.contains('open')) s.classList.remove('open'); }
    function syncMenuButtons() {
      const anchor = $('guioneroManagementActions');
      if (!anchor) return false;
      let row = $('guioneroProductionActions');
      if (!row) {
        row = doc.createElement('div');
        row.className = 'guionero-management-actions guionero-production-actions';
        row.id = 'guioneroProductionActions';
        const tp = doc.createElement('button');
        tp.type = 'button'; tp.className = 'outline-button'; tp.id = 'guioneroTeleprompterBtn';
        tp.addEventListener('click', () => { closeDrawer(); openTeleprompter(); });
        const el = doc.createElement('button');
        el.type = 'button'; el.className = 'outline-button'; el.id = 'guioneroEditListBtn';
        el.addEventListener('click', () => { closeDrawer(); openEditList(); });
        row.append(tp, el);
        anchor.insertAdjacentElement('afterend', row);
      } else if (row.previousElementSibling !== anchor) {
        anchor.insertAdjacentElement('afterend', row);
      }
      const tp = $('guioneroTeleprompterBtn'), el = $('guioneroEditListBtn');
      tp.textContent = T('Teleprompter', 'Teleprompter');
      el.textContent = T('Lista de edición', 'Editing list');
      // En un guion de YouTube el teleprompter y la lista están siempre a mano.
      const video = !!win.GuioneroYouTube?.active?.(), showTp = !!settings.teleprompter || video, showList = !!settings.editList || video;
      tp.hidden = !showTp;
      el.hidden = !showList;
      row.hidden = !showTp && !showList;
      row.classList.toggle('single', showTp !== showList);
      return true;
    }

    /* ---------- lista de grabación y edición ---------- */
    let listOverlay = null, listTimer = 0;
    function buildEditList() {
      if (listOverlay) return listOverlay;
      ensureStyles();
      listOverlay = doc.createElement('div');
      listOverlay.className = 'guionero-overlay guionero-edit-list-overlay';
      listOverlay.id = 'guioneroEditListModal';
      listOverlay.hidden = true;
      listOverlay.setAttribute('data-translation-protect', 'true');
      listOverlay.innerHTML =
        '<section class="guionero-dialog guionero-edit-list" role="dialog" aria-modal="true" aria-labelledby="guioneroEditListTitle">' +
        '<header class="guionero-dialog-header"><div><h2 class="guionero-dialog-title" id="guioneroEditListTitle"></h2><p class="guionero-edit-list-sub" id="guioneroEditListSub"></p></div>' +
        '<button type="button" class="guionero-dialog-close" id="guioneroEditListClose">×</button></header>' +
        '<div class="guionero-dialog-body guionero-edit-list-body" id="guioneroEditListBody"></div>' +
        '<footer class="guionero-edit-list-footer"><span class="guionero-edit-list-status" id="guioneroEditListStatus" role="status"></span>' +
        '<button type="button" class="outline-button" id="guioneroEditListCopy"></button>' +
        '<button type="button" class="outline-button export-primary" id="guioneroEditListDownload"></button></footer></section>';
      doc.body.appendChild(listOverlay);
      listOverlay.addEventListener('click', e => { if (e.target === listOverlay) closeEditList(); });
      $('guioneroEditListClose').addEventListener('click', closeEditList);
      $('guioneroEditListDownload').addEventListener('click', () => { const r = download(); setListStatus(T('Descargado: ', 'Downloaded: ') + r.fileName); });
      $('guioneroEditListCopy').addEventListener('click', copyList);
      $('guioneroEditListBody').addEventListener('change', e => {
        const box = e.target.closest && e.target.closest('input[data-edit-key]');
        if (!box) return;
        setDone(box.dataset.editKey, box.checked);
        box.closest('.guionero-edit-item').classList.toggle('done', box.checked);
        renderEditListCount();
      });
      doc.addEventListener('keydown', e => { if (e.key === 'Escape' && listOverlay && !listOverlay.hidden) { e.preventDefault(); closeEditList(); } });
      return listOverlay;
    }
    function setListStatus(msg) { const s = $('guioneroEditListStatus'); if (s) s.textContent = msg || ''; }
    async function copyList() {
      const text = listText();
      try {
        await navigator.clipboard.writeText(text);
        setListStatus(T('Lista copiada. Pégala donde quieras.', 'List copied. Paste it anywhere.'));
      } catch (_) {
        const ta = doc.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        doc.body.appendChild(ta); ta.select();
        let ok = false; try { ok = doc.execCommand('copy'); } catch (_) {}
        ta.remove();
        setListStatus(ok ? T('Lista copiada. Pégala donde quieras.', 'List copied. Paste it anywhere.') : T('No se pudo copiar. Usa Descargar.', 'Could not copy. Use Download.'));
      }
    }
    function renderEditListCount() {
      const items = getItems();
      const doneCount = items.filter(i => i.done).length;
      const sub = $('guioneroEditListSub');
      if (sub) sub.textContent = items.length
        ? T(items.length + (items.length === 1 ? ' acción' : ' acciones') + ' · ' + doneCount + (doneCount === 1 ? ' marcada' : ' marcadas'),
            items.length + (items.length === 1 ? ' action' : ' actions') + ' · ' + doneCount + ' checked')
        : T('Se llena sola con las acciones del guion.', 'It fills itself with the script\'s actions.');
    }
    function renderEditList() {
      if (!listOverlay) return;
      $('guioneroEditListTitle').textContent = T('Lista de grabación y edición', 'Shooting and editing list');
      $('guioneroEditListClose').setAttribute('aria-label', T('Cerrar lista', 'Close list'));
      $('guioneroEditListCopy').textContent = T('Copiar', 'Copy');
      $('guioneroEditListDownload').textContent = T('⇩ Descargar (.txt)', '⇩ Download (.txt)');
      const body = $('guioneroEditListBody');
      const items = getItems();
      body.textContent = '';
      if (!items.length) {
        const empty = doc.createElement('p');
        empty.className = 'guionero-edit-list-empty';
        empty.textContent = T('Todavía no hay acciones. Cada línea de ACCIÓN que escribas en Script aparece aquí sola, en orden.',
          'No actions yet. Every ACTION line you write in Script shows up here, in order.');
        body.appendChild(empty);
      }
      for (const section of groupSections(items)) {
        const group = doc.createElement('section');
        group.className = 'guionero-edit-section';
        const h = doc.createElement('h3');
        h.textContent = section.heading ? (isVideo() ? T('Parte ', 'Part ') : T('Escena ', 'Scene ')) + section.sceneNumber + ' · ' + section.heading : T('Antes de la primera escena', 'Before the first scene');
        group.appendChild(h);
        const ol = doc.createElement('ol');
        for (const item of section.items) {
          const li = doc.createElement('li');
          li.className = 'guionero-edit-item' + (item.done ? ' done' : '');
          li.dataset.editNumber = String(item.number);
          const label = doc.createElement('label');
          const box = doc.createElement('input');
          box.type = 'checkbox'; box.checked = item.done; box.dataset.editKey = item.key;
          box.setAttribute('aria-label', T('Marcar la acción ', 'Mark action ') + item.number + T(' como hecha', ' as done'));
          const num = doc.createElement('span'); num.className = 'guionero-edit-num'; num.textContent = item.number + '.';
          const text = doc.createElement('span'); text.className = 'guionero-edit-text'; text.textContent = item.text;
          label.append(box, num, text);
          li.appendChild(label);
          if (item.next) {
            const next = doc.createElement('div');
            next.className = 'guionero-edit-next';
            next.textContent = saidNext(item.next, lang() === 'en', isVideo());
            li.appendChild(next);
          }
          ol.appendChild(li);
        }
        group.appendChild(ol);
        body.appendChild(group);
      }
      renderEditListCount();
    }
    function openEditList() {
      buildEditList();
      setListStatus('');
      renderEditList();
      listOverlay.hidden = false;
      doc.body.classList.add('guionero-production-open');
      setTimeout(() => { const c = $('guioneroEditListClose'); if (c) c.focus({ preventScroll: true }); }, 0);
    }
    function closeEditList() {
      if (!listOverlay || listOverlay.hidden) return;
      listOverlay.hidden = true;
      if (!prompter || prompter.hidden) doc.body.classList.remove('guionero-production-open');
    }
    function scheduleListChange() {
      clearTimeout(listTimer);
      listTimer = setTimeout(() => {
        if (listOverlay && !listOverlay.hidden) renderEditList();
        try {
          const items = getItems();
          win.dispatchEvent(new CustomEvent('guionero-edit-list-change', { detail: { items, sections: groupSections(items) } }));
        } catch (_) {}
      }, 300);
    }

    /* ---------- teleprompter ---------- */
    let prompter = null, playing = false, pos = 0, lastTs = 0, raf = 0, wakeLock = null, countdownTimer = 0;
    const view = Object.assign({ speed: 40, size: 0, mirror: false }, readJSON(PROMPTER_KEY, {}));
    const fontSize = () => view.size || (isPhone() ? 34 : 48);
    function saveView() { writeJSON(PROMPTER_KEY, view); }
    function buildTeleprompter() {
      if (prompter) return prompter;
      ensureStyles();
      prompter = doc.createElement('div');
      prompter.className = 'guionero-teleprompter';
      prompter.id = 'guioneroTeleprompter';
      prompter.hidden = true;
      prompter.setAttribute('role', 'dialog');
      prompter.setAttribute('aria-modal', 'true');
      prompter.setAttribute('data-translation-protect', 'true');
      prompter.innerHTML =
        '<div class="gtp-scroll" id="guioneroTeleprompterScroll" tabindex="-1"><div class="gtp-text" id="guioneroTeleprompterText"></div></div>' +
        '<div class="gtp-guide" aria-hidden="true"></div>' +
        '<div class="gtp-countdown" id="guioneroTeleprompterCountdown" hidden></div>' +
        '<div class="gtp-bar" role="toolbar" id="guioneroTeleprompterBar">' +
        '<button type="button" class="gtp-btn gtp-play" id="gtpPlay"></button>' +
        '<button type="button" class="gtp-btn" id="gtpRestart">⟲</button>' +
        '<span class="gtp-group"><button type="button" class="gtp-btn" id="gtpSlower">−</button><span class="gtp-value" id="gtpSpeed"></span><button type="button" class="gtp-btn" id="gtpFaster">+</button></span>' +
        '<span class="gtp-group"><button type="button" class="gtp-btn" id="gtpSmaller">A−</button><button type="button" class="gtp-btn" id="gtpBigger">A+</button></span>' +
        '<button type="button" class="gtp-btn" id="gtpMirror">⇋</button>' +
        '<button type="button" class="gtp-btn gtp-close" id="gtpClose">✕</button>' +
        '</div>';
      doc.body.appendChild(prompter);
      const scroller = $('guioneroTeleprompterScroll');
      $('gtpPlay').addEventListener('click', togglePlay);
      $('gtpRestart').addEventListener('click', restart);
      $('gtpSlower').addEventListener('click', () => changeSpeed(-10));
      $('gtpFaster').addEventListener('click', () => changeSpeed(10));
      $('gtpSmaller').addEventListener('click', () => changeSize(-4));
      $('gtpBigger').addEventListener('click', () => changeSize(4));
      $('gtpMirror').addEventListener('click', () => { view.mirror = !view.mirror; saveView(); applyView(); });
      $('gtpClose').addEventListener('click', closeTeleprompter);
      scroller.addEventListener('click', togglePlay);
      scroller.addEventListener('scroll', () => { if (Math.abs(scroller.scrollTop - pos) > 3) pos = scroller.scrollTop; }, { passive: true });
      doc.addEventListener('keydown', e => {
        if (!prompter || prompter.hidden) return;
        const k = e.key;
        if (k === 'Escape') { e.preventDefault(); closeTeleprompter(); }
        else if (k === ' ' || k === 'Spacebar') { if (e.target.closest && e.target.closest('button')) return; e.preventDefault(); togglePlay(); }
        else if (k === 'ArrowUp') { e.preventDefault(); changeSpeed(10); }
        else if (k === 'ArrowDown') { e.preventDefault(); changeSpeed(-10); }
        else if (k === '+' || k === '=') { e.preventDefault(); changeSize(4); }
        else if (k === '-') { e.preventDefault(); changeSize(-4); }
        else if (k === 'Home') { e.preventDefault(); restart(); }
      });
      doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible' && playing) requestWakeLock(); });
      return prompter;
    }
    function applyView() {
      if (!prompter) return;
      const text = $('guioneroTeleprompterText');
      text.style.fontSize = fontSize() + 'px';
      text.classList.toggle('mirror', !!view.mirror);
      $('gtpSpeed').textContent = T('Velocidad ', 'Speed ') + Math.round(view.speed / 10);
      $('gtpMirror').setAttribute('aria-pressed', String(!!view.mirror));
      const labels = [['gtpRestart', T('Volver al inicio', 'Back to start')], ['gtpSlower', T('Más lento', 'Slower')], ['gtpFaster', T('Más rápido', 'Faster')],
        ['gtpSmaller', T('Letra más pequeña', 'Smaller text')], ['gtpBigger', T('Letra más grande', 'Bigger text')], ['gtpMirror', T('Modo espejo', 'Mirror mode')], ['gtpClose', T('Cerrar teleprompter', 'Close teleprompter')]];
      for (const [id, label] of labels) { $(id).setAttribute('aria-label', label); $(id).title = label; }
      const play = $('gtpPlay');
      play.textContent = playing ? '❚❚' : '▶';
      play.setAttribute('aria-label', playing ? T('Pausar', 'Pause') : T('Empezar', 'Start'));
      play.title = play.getAttribute('aria-label');
      prompter.classList.toggle('playing', playing);
      prompter.setAttribute('aria-label', T('Teleprompter', 'Teleprompter'));
    }
    function renderTeleprompter() {
      const box = $('guioneroTeleprompterText');
      box.textContent = '';
      const lines = teleprompterFromBlocks(currentBlocks());
      if (!lines.some(l => l.kind === 'line')) {
        const p = doc.createElement('p');
        p.className = 'gtp-empty';
        p.textContent = T('Todavía no hay diálogos. El teleprompter muestra lo que dicen los personajes.', 'No dialogue yet. The teleprompter shows what the characters say.');
        box.appendChild(p);
        return 0;
      }
      for (const line of lines) {
        const p = doc.createElement('p');
        p.className = 'gtp-' + line.kind;
        p.textContent = line.text;
        box.appendChild(p);
      }
      const end = doc.createElement('p');
      end.className = 'gtp-end'; end.textContent = T('— Fin —', '— End —');
      box.appendChild(end);
      return lines.filter(l => l.kind === 'line').length;
    }
    function step(ts) {
      if (!playing) return;
      const scroller = $('guioneroTeleprompterScroll');
      if (!lastTs) lastTs = ts;
      const dt = Math.min(0.1, (ts - lastTs) / 1000);
      lastTs = ts;
      pos += view.speed * dt;
      const max = scroller.scrollHeight - scroller.clientHeight;
      if (pos >= max) { pos = max; scroller.scrollTop = pos; pause(); return; }
      scroller.scrollTop = pos;
      raf = requestAnimationFrame(step);
    }
    async function requestWakeLock() {
      try { if (navigator.wakeLock && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (_) { wakeLock = null; }
    }
    function releaseWakeLock() { try { if (wakeLock) wakeLock.release(); } catch (_) {} wakeLock = null; }
    function play() {
      if (playing || countdownTimer) return;
      const scroller = $('guioneroTeleprompterScroll');
      if (scroller.scrollTop >= scroller.scrollHeight - scroller.clientHeight - 2) { pos = 0; scroller.scrollTop = 0; }
      const cd = $('guioneroTeleprompterCountdown');
      let n = 3;
      cd.hidden = false; cd.textContent = String(n);
      requestWakeLock();
      countdownTimer = setInterval(() => {
        n -= 1;
        if (n > 0) { cd.textContent = String(n); return; }
        clearInterval(countdownTimer); countdownTimer = 0; cd.hidden = true;
        playing = true; lastTs = 0; pos = scroller.scrollTop;
        applyView();
        raf = requestAnimationFrame(step);
      }, 700);
    }
    function pause() {
      if (countdownTimer) { clearInterval(countdownTimer); countdownTimer = 0; const cd = $('guioneroTeleprompterCountdown'); if (cd) cd.hidden = true; }
      playing = false; cancelAnimationFrame(raf); lastTs = 0;
      releaseWakeLock();
      applyView();
    }
    function togglePlay() { if (playing || countdownTimer) pause(); else play(); }
    function restart() { pause(); pos = 0; $('guioneroTeleprompterScroll').scrollTop = 0; }
    function changeSpeed(delta) { view.speed = Math.max(10, Math.min(200, view.speed + delta)); saveView(); applyView(); }
    function changeSize(delta) { view.size = Math.max(20, Math.min(96, fontSize() + delta)); saveView(); applyView(); }
    function openTeleprompter() {
      buildTeleprompter();
      pause();
      const count = renderTeleprompter();
      applyView();
      prompter.hidden = false;
      doc.body.classList.add('guionero-production-open');
      pos = 0; $('guioneroTeleprompterScroll').scrollTop = 0;
      setTimeout(() => { const b = $('gtpPlay'); if (b) b.focus({ preventScroll: true }); }, 0);
      return count;
    }
    function closeTeleprompter() {
      if (!prompter || prompter.hidden) return;
      pause();
      prompter.hidden = true;
      if (!listOverlay || listOverlay.hidden) doc.body.classList.remove('guionero-production-open');
    }

    /* ---------- arranque ---------- */
    function boot() {
      ensureStyles();
      syncMenuButtons();
      injectSettingsSection();
      // El menú y la ventana de Configuración se crean más tarde o al abrirse: se vigila el body.
      if ('MutationObserver' in win) {
        let queued = false;
        new MutationObserver(() => {
          if (queued) return; queued = true;
          requestAnimationFrame(() => {
            queued = false;
            if ($('guioneroSettingsModal') && !$('guioneroProductionSettings')) injectSettingsSection();
            const row = $('guioneroProductionActions'), anchor = $('guioneroManagementActions');
            if (anchor && (!row || row.previousElementSibling !== anchor)) syncMenuButtons();
          });
        }).observe(doc.body, { childList: true, subtree: true });
      }
      doc.addEventListener('click', e => {
        if (e.target.closest && e.target.closest('#guioneroSettingsBtn')) setTimeout(() => { injectSettingsSection(); }, 0);
      }, true);
      // Cambio de idioma en Configuración: renombra los botones.
      doc.addEventListener('change', e => { if (e.target && e.target.id === 'prefLanguage') setTimeout(() => { syncMenuButtons(); renderSettingsSection(); if (listOverlay && !listOverlay.hidden) renderEditList(); applyView(); }, 0); });
      const script = $('script');
      if (script) script.addEventListener('input', scheduleListChange);
      win.addEventListener('guionero-script-rendered', scheduleListChange);
      win.addEventListener('guionero-project-activated', () => { scheduleListChange(); syncMenuButtons(); });
      win.addEventListener('guionero-script-view', syncMenuButtons);
    }

    win.GuioneroEditList = Object.freeze({
      __installed: true,
      getItems,
      getSections: () => groupSections(getItems()),
      fromBlocks: blocks => fromBlocks(blocks),
      groupSections,
      toText: opts => (opts && opts.blocks)
        ? toText(fromBlocks(opts.blocks), Object.assign({ language: lang(), date: today() }, opts))
        : listText(),
      download,
      fileName,
      open: openEditList,
      close: closeEditList,
      isOpen: () => !!(listOverlay && !listOverlay.hidden),
      isEnabled: () => !!settings.editList,
      setDone: (key, value) => { setDone(key, value); scheduleListChange(); }
    });
    win.GuioneroTeleprompter = Object.freeze({
      open: openTeleprompter,
      close: closeTeleprompter,
      play, pause,
      isOpen: () => !!(prompter && !prompter.hidden),
      isPlaying: () => playing,
      isEnabled: () => !!settings.teleprompter,
      fromBlocks: blocks => teleprompterFromBlocks(blocks)
    });
    win.GuioneroProduction = Object.freeze({
      getSettings: () => Object.assign({}, settings),
      setEnabled,
      openTeleprompter,
      openEditList
    });

    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
  }

  return { fromBlocks, groupSections, toText, teleprompterFromBlocks, installBrowser };
});
