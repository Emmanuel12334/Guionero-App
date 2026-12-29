/* Guionero · guiones para video de YouTube (2026-12-29).
 *
 * Todo guion empieza en formato clásico, también los de YouTube. Quien quiera escribir por partes (gancho, a cámara,
 * voz en off, B-roll) lo elige: al crear el guion, en la hoja en blanco o en
 * Proyecto → Tipo de guion. Se guarda con el guion (GuioneroStudio.getGuionMode) y se puede cambiar sin perder nada.
 *
 * No hay tipos de línea nuevos: cada parte del video es una de las líneas de siempre, así que el PDF, el teleprompter,
 * la lista de edición, la cuenta y las versiones anteriores de Guionero entienden el guion:
 *   Parte del video → SCENE            A cámara → DIALOGUE
 *   Voz en off → CHARACTER «VOZ EN OFF» y DIALOGUE      Persona → CHARACTER
 *   B-roll y Texto en pantalla → ACTION con su nombre delante      Acción → ACTION
 * Cada parte empieza a cámara. El nombre («VOZ EN OFF», «A CÁMARA») se pone solo cuando cambia la voz.
 *
 * Las reglas de texto funcionan también en Node (module.exports) para probarlas sin navegador.
 */
(function (root) {
  'use strict';

  const VO = /^(?:VOZ EN OFF|VOICE[ -]?OVER|V\.?\s?O\.?|OFF|EN OFF|NARRADORA?|NARRACI[ÓO]N|NARRATOR)$/i;
  const CAMERA = /^(?:A C[ÁA]MARA|EN C[ÁA]MARA|FRENTE A C[ÁA]MARA|ON[ -]CAMERA|TO CAMERA)$/i;
  const NOTE = /^\s*(B[ -]?ROLL|TOMAS? DE APOYO|TEXTO EN PANTALLA|ON[ -]SCREEN TEXT|TEXTO|R[ÓO]TULO|GR[ÁA]FICO|M[ÚU]SICA|MUSIC|SONIDO|SFX|EFECTO|VISUAL(?:ES)?|EDICI[ÓO]N|CORTE|ZOOM)\s*[:：]/i;
  const HOOK = /^(?:EL )?(?:GANCHO|HOOK)\b/i;
  const PREFIX = { broll: ['B-ROLL: ', 'B-ROLL: '], text: ['TEXTO EN PANTALLA: ', 'ON-SCREEN TEXT: '] };
  const PREFIX_AT_START = /^\s*(?:B[ -]?ROLL|TEXTO EN PANTALLA|ON[ -]SCREEN TEXT)\s*:\s*/i;

  // ¿Es una indicación (no se dice)? Entre corchetes o paréntesis, o con su nombre delante.
  const isNote = text => { const t = String(text ?? '').trim(); return NOTE.test(t) || /^\[.*\]$/s.test(t) || /^\(.*\)$/s.test(t); };
  // 'vo', 'cam' o el nombre de la persona.
  const voiceOf = name => { const n = String(name ?? '').trim(); return VO.test(n) ? 'vo' : CAMERA.test(n) ? 'cam' : n.toLocaleUpperCase('es'); };

  // Con cada parte del video, qué conviene decir. Se ve en gris solo mientras la parte está vacía.
  const GUIDE = {
    'GANCHO': ['Una frase que haga quedarse. Lo más interesante, primero.', 'One line that makes people stay. Lead with the best part.'],
    'PROMESA': ['¿Qué se lleva quien vea el video hasta el final?', 'What does someone get by watching to the end?'],
    'DESARROLLO': ['Cuéntalo sin rodeos. Cada frase agrega algo nuevo.', 'Get to it. Every line adds something new.'],
    'REMATE': ['El resultado, el chiste o la respuesta que prometiste.', 'The result, the punchline or the answer you promised.'],
    'PASO 1': ['Lo primero que hay que hacer. Un paso, una acción.', 'The first thing to do. One step, one action.'],
    'PASO 2': ['Lo que sigue. ¿Dónde se equivoca la gente?', 'What comes next. Where do people go wrong?'],
    'PASO 3': ['El último paso antes del resultado.', 'The last step before the result.'],
    'RESULTADO': ['Muestra cómo quedó.', 'Show how it turned out.'],
    'EL COMIENZO': ['¿Dónde estás y qué va a pasar hoy?', 'Where are you and what happens today?'],
    'EL PROBLEMA': ['Lo que no salió como esperabas.', 'What didn’t go as planned.'],
    'EL MOMENTO': ['Lo mejor del día. Déjalo respirar.', 'The best part of the day. Let it breathe.'],
    'LLAMADA A LA ACCIÓN': ['Pide una sola cosa: comentar, suscribirse o ver otro video.', 'Ask for one thing: comment, subscribe or watch another video.'],
    'CIERRE': ['Despídete a tu manera.', 'Say goodbye your own way.']
  };
  const EN_PART = { 'GANCHO': 'HOOK', 'PROMESA': 'PROMISE', 'DESARROLLO': 'BUILD', 'REMATE': 'PAYOFF', 'PASO 1': 'STEP 1', 'PASO 2': 'STEP 2', 'PASO 3': 'STEP 3', 'RESULTADO': 'RESULT', 'EL COMIENZO': 'THE START', 'EL PROBLEMA': 'THE PROBLEM', 'EL MOMENTO': 'THE MOMENT', 'LLAMADA A LA ACCIÓN': 'CALL TO ACTION', 'CIERRE': 'CLOSING' };
  const ES_PART = Object.fromEntries(Object.entries(EN_PART).map(([es, en]) => [en, es]));
  const TEMPLATES = {
    youtube: ['GANCHO'],
    short: ['GANCHO', 'DESARROLLO', 'REMATE'],
    tutorial: ['GANCHO', 'PROMESA', 'PASO 1', 'PASO 2', 'PASO 3', 'RESULTADO', 'LLAMADA A LA ACCIÓN'],
    vlog: ['GANCHO', 'EL COMIENZO', 'EL PROBLEMA', 'EL MOMENTO', 'LLAMADA A LA ACCIÓN']
  };
  const guideFor = (heading, en) => { const h = String(heading ?? '').trim().toLocaleUpperCase('es'), g = GUIDE[h] || GUIDE[ES_PART[h]]; return g ? g[en ? 1 : 0] : ''; };
  function template(kind, en) {
    const parts = TEMPLATES[kind];
    return parts ? parts.flatMap(p => [{ type: 'SCENE', text: en ? EN_PART[p] : p }, { type: 'DIALOGUE', text: '' }]) : null;
  }

  /* Deja los nombres «VOZ EN OFF» y «A CÁMARA» solo donde cambia la voz. lines: [{type, text, voice?}] de una parte.
     voice manda sobre lo que se deduce del nombre de arriba. Devuelve la lista nueva; las líneas que siguen son las mismas. */
  function arrangeVoices(lines, en) {
    let current = 'cam';
    const kept = [];
    for (const line of lines) {
      if (line.type === 'CHARACTER') { const v = voiceOf(line.text); if (v) current = v; if (v === 'vo' || v === 'cam') continue; }
      if (line.type === 'DIALOGUE') line.voice = line.voice || current;
      kept.push(line);
    }
    const out = [];
    current = 'cam';
    for (const line of kept) {
      if (line.type === 'CHARACTER') { const v = voiceOf(line.text); if (v) current = v; }
      if (line.type === 'DIALOGUE' && line.voice !== current && (line.voice === 'vo' || line.voice === 'cam')) {
        let at = out.length;
        while (at && out[at - 1].type === 'PARENTHETICAL') at--;
        out.splice(at, 0, { type: 'CHARACTER', text: line.voice === 'vo' ? (en ? 'VOICE OVER' : 'VOZ EN OFF') : (en ? 'ON CAMERA' : 'A CÁMARA'), added: true });
        current = line.voice;
      }
      out.push(line);
    }
    return out;
  }

  const core = { isNote, voiceOf, isHook: t => HOOK.test(String(t ?? '').trim()), guideFor, template, arrangeVoices, TEMPLATES, GUIDE };
  if (typeof module === 'object' && module.exports) module.exports = core;
  if (!root || !root.document) return;

  /* ---------- navegador ---------- */
  const doc = root.document, $ = id => doc.getElementById(id);
  const en = () => doc.documentElement.lang === 'en';
  const T = (es, eng) => en() ? eng : es;
  const studio = () => root.GuioneroStudio;
  const active = () => studio()?.getGuionMode?.() === 'youtube';
  const script = () => $('script');
  const lines = () => [...(script()?.children || [])].filter(el => el.classList.contains('script-line'));
  const textOf = el => (el?.textContent || '').replace(/\u00a0/g, ' ');

  const PARTS = [
    { key: 'part', type: 'SCENE', es: 'Parte', en: 'Part', hintEs: 'Gancho, paso, cierre…', hintEn: 'Hook, step, closing…' },
    { key: 'camera', type: 'DIALOGUE', es: 'A cámara', en: 'On camera', hintEs: 'Lo que dices mirando a la cámara', hintEn: 'What you say to the camera' },
    { key: 'vo', type: 'DIALOGUE', es: 'Voz en off', en: 'Voice over', hintEs: 'Lo que dices sin salir en pantalla', hintEn: 'What you say off screen' },
    { key: 'broll', type: 'ACTION', es: 'B-roll', en: 'B-roll', hintEs: 'Tomas de apoyo', hintEn: 'Supporting shots' },
    { key: 'text', type: 'ACTION', es: 'Texto', en: 'Text', hintEs: 'Letras que salen en pantalla', hintEn: 'Words shown on screen' },
    { key: 'action', type: 'ACTION', es: 'Acción', en: 'Action', hintEs: 'Lo que haces o un efecto', hintEn: 'What you do, or an effect' },
    { key: 'person', type: 'CHARACTER', es: 'Persona', en: 'Person', hintEs: 'Otra persona que habla', hintEn: 'Someone else who talks' }
  ];
  const parts = () => PARTS.map(p => ({ key: p.key, type: p.type, label: T(p.es, p.en), hint: T(p.hintEs, p.hintEn) }));

  function selectionLine() {
    const sel = root.getSelection();
    let el = sel?.rangeCount ? (sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement) : null;
    while (el && el !== script() && el.parentElement !== script()) el = el.parentElement;
    return el && el !== script() && el.classList.contains('script-line') ? el : null;
  }
  function caretToEnd(line) {
    script().focus({ preventScroll: true });
    const range = doc.createRange(), walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
    let node, last = null;
    while ((node = walker.nextNode())) last = node;
    if (last) range.setStart(last, last.length); else range.selectNodeContents(line);
    range.collapse(true);
    const sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(range);
  }
  function newLine(type, text) {
    const el = doc.createElement('p');
    root.GuioneroSetScriptLineMeta(el, type);
    el.textContent = text;
    return el;
  }
  function changed() {
    const event = new Event('input', { bubbles: true });
    event.__guioneroWritingAids = true;
    script().dispatchEvent(event);
  }
  // Las líneas desde el título de la parte hasta la parte siguiente.
  function partLines(line) {
    const all = lines(), at = all.indexOf(line);
    let a = at, z = at + 1;
    while (a > 0 && !/^(SCENE|INTRO)$/.test(all[a].dataset.type)) a--;
    while (z < all.length && !/^(SCENE|INTRO)$/.test(all[z].dataset.type)) z++;
    return all.slice(a, z);
  }
  function setPrefix(line, prefix) {
    const now = PREFIX_AT_START.exec(textOf(line));
    if (now) {
      // Se quita solo el nombre; la negrita y el sombreado del resto se conservan.
      let left = now[0].length, node;
      const walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT), nodes = [];
      while ((node = walker.nextNode())) nodes.push(node);
      for (const n of nodes) { if (!left) break; const take = Math.min(left, n.length); n.deleteData(0, take); left -= take; }
    }
    if (prefix) { if (!textOf(line)) line.textContent = prefix; else line.insertBefore(doc.createTextNode(prefix), line.firstChild); }
  }
  function applyPart(key, target) {
    const part = PARTS.find(p => p.key === key), line = target?.isConnected ? target : selectionLine() || lines().at(-1);
    if (!part || !line) return false;
    // La voz de cada diálogo se anota antes de cambiar nada: las demás líneas siguen con la suya.
    const group = partLines(line), model = group.map(el => ({ type: el.dataset.type, text: textOf(el), el }));
    let voice = 'cam';
    for (const m of model) { if (m.type === 'CHARACTER') voice = voiceOf(m.text) || voice; else if (m.type === 'DIALOGUE') m.voice = voice; }
    const mine = model.find(m => m.el === line);
    setPrefix(line, PREFIX[key]?.[en() ? 1 : 0] || '');
    root.GuioneroSetScriptLineMeta(line, part.type);
    mine.type = part.type; mine.text = textOf(line);
    mine.voice = key === 'vo' ? 'vo' : key === 'camera' ? 'cam' : undefined;
    if (part.type !== 'SCENE') {
      const wanted = arrangeVoices(model, en()), keep = new Set(wanted.map(m => m.el));
      for (const m of model) if (!keep.has(m.el)) m.el.remove();
      wanted.forEach((m, i) => { if (m.added) { const next = wanted.slice(i + 1).find(x => x.el); next.el.before(newLine('CHARACTER', m.text)); } });
    }
    caretToEnd(line);
    changed();
    caretToEnd(line);
    if (key === 'part' || key === 'person') root.GuioneroWritingAids?.showSuggestions?.(line);
    return true;
  }

  // Enter: lo normal en un video es seguir hablando.
  function nextType(type) {
    if (!active()) return '';
    return type === 'TRANSITION' ? 'SCENE' : 'DIALOGUE';
  }

  /* «¿Qué vas a escribir?» (Enter en una línea vacía o Tab). */
  function renderPicker(picker, getLine, close) {
    if (!active()) return false;
    picker.innerHTML = '<button class="picker-close"></button><div class="picker-title"></div><div class="picker-grid"></div>';
    const x = picker.firstChild; x.textContent = '×'; x.setAttribute('aria-label', T('Cerrar', 'Close')); x.addEventListener('click', close);
    picker.querySelector('.picker-title').textContent = T('¿Qué sigue en el video?', 'What’s next in the video?');
    for (const p of parts()) {
      const b = doc.createElement('button'), key = doc.createElement('span'), label = doc.createElement('span');
      b.className = 'picker-option'; b.dataset.part = p.key; b.title = p.hint; key.className = 'key'; label.textContent = p.label;
      b.append(key, label);
      b.addEventListener('click', () => { const line = getLine(); close(); applyPart(p.key, line); });
      picker.querySelector('.picker-grid').append(b);
    }
    return true;
  }

  const seconds = blocks => root.GuioneroWritingAids?.estimateDuration?.(blocks)?.seconds || 0;
  const clock = s => root.GuioneroWritingAids?.formatDuration?.(s) || '';
  // Cuánto dura una parte del video, para su tarjeta.
  function partTime(all, index) {
    if (!active()) return '';
    const blocks = [];
    for (let i = index + 1; i < all.length && !/^(SCENE|INTRO)$/.test(all[i].dataset.type); i++) if (all[i].dataset.type === 'DIALOGUE') blocks.push({ type: 'DIALOGUE', text: textOf(all[i]) });
    const s = seconds(blocks);
    return s ? clock(s) : '';
  }
  // Para la barra de duración: «Gancho 0:06».
  function hookLabel(blocks) {
    if (!active()) return '';
    const at = blocks.findIndex(b => b.type === 'SCENE' && core.isHook(b.text));
    if (at < 0) return '';
    let end = at + 1;
    while (end < blocks.length && !/^(SCENE|INTRO)$/.test(blocks[end].type)) end++;
    const s = seconds(blocks.slice(at, end));
    return s ? T('Gancho ', 'Hook ') + clock(s) : '';
  }

  /* ---------- elegir el tipo de guion ---------- */
  const choices = () => [
    { label: T('Guion clásico', 'Classic script'), hint: T('Escenas, personajes y diálogos: YouTube, cortos, cine.', 'Scenes, characters and dialogue: YouTube, shorts, film.'), value: 'classic', primary: true, wide: true },
    { label: T('Por partes', 'By parts'), hint: T('Gancho, a cámara, voz en off y B-roll.', 'Hook, to camera, voice-over and B-roll.'), value: 'youtube' },
    { label: 'Short', hint: T('Gancho, desarrollo y remate.', 'Hook, build and payoff.'), value: 'short' },
    { label: 'Tutorial', hint: T('Promesa, pasos y resultado.', 'Promise, steps and result.'), value: 'tutorial' },
    { label: 'Vlog', hint: T('Un día con principio y final.', 'A day with a start and an end.'), value: 'vlog' }
  ];
  const localTemplate = kind => template(kind, en());
  const isBlank = () => { const all = lines(); return all.length === 1 && !textOf(all[0]).trim(); };

  // Cambia el guion abierto. Solo escribe las partes si la hoja está en blanco.
  function choose(kind) {
    const blank = isBlank(), blocks = kind !== 'classic' && blank ? localTemplate(kind) : null;
    dismiss();
    studio()?.setGuionMode?.(kind === 'classic' ? 'classic' : 'youtube');
    if (blocks) {
      const first = lines()[0], made = blocks.map(b => newLine(b.type, b.text));
      root.GuioneroSetScriptLineMeta(first, made[0].dataset.type); first.textContent = made[0].textContent;
      let after = first;
      for (const el of made.slice(1)) { after.after(el); after = el; }
      changed();
    }
    const line = lines().find(el => !textOf(el).trim()) || lines().at(-1);
    if (line && blank) caretToEnd(line);
    refresh();
  }

  // En la hoja en blanco se ofrece elegir. Se va al escribir o al elegir, y no vuelve en ese guion.
  const DISMISSED = 'guionero_start_seen_v1';
  const activeId = () => { try { return root.__guioneroSafeStorage.getItem('guionero_active_project_id') || ''; } catch (_) { return ''; } };
  function dismiss(id = activeId()) { try { root.__guioneroSafeStorage.setItem(DISMISSED, id || '-'); } catch (_) {} }
  const dismissed = () => { try { const v = root.__guioneroSafeStorage.getItem(DISMISSED); return !!v && v === (activeId() || '-'); } catch (_) { return false; } };
  let card = null;
  function syncCard() {
    const paper = $('paper');
    if (!paper || !script()) return;
    const show = !active() && isBlank() && script().isContentEditable && !dismissed();
    if (!show) { if (card) card.hidden = true; return; }
    if (!card) {
      card = doc.createElement('div');
      card.id = 'guionStart'; card.dataset.translationProtect = 'true';
      card.addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) choose(b.dataset.kind); });
      paper.append(card);
    }
    const language = en() ? 'en' : 'es';
    if (card.dataset.language !== language) {
      card.dataset.language = language;
      const title = doc.createElement('p'); title.textContent = T('¿Cómo quieres escribir?', 'How do you want to write?');
      const row = doc.createElement('div');
      for (const c of choices()) { const b = doc.createElement('button'); b.type = 'button'; b.dataset.kind = c.value; b.textContent = c.label; b.title = c.hint; if (c.primary) b.className = 'primary'; row.append(b); }
      card.replaceChildren(title, row);
    }
    card.hidden = false;
    const first = lines()[0].getBoundingClientRect(), box = paper.getBoundingClientRect();
    card.style.top = Math.round(first.bottom - box.top + 34) + 'px';
    card.style.left = Math.round(first.left - box.left) + 'px';
  }

  function buildSwitch() {
    const home = doc.querySelector('.project-card');
    if (!home || $('guionModeSwitch')) return;
    const box = doc.createElement('div');
    box.id = 'guionModeSwitch'; box.setAttribute('role', 'radiogroup'); box.dataset.translationProtect = 'true';
    box.innerHTML = '<button type="button" role="radio" data-mode="classic"></button><button type="button" role="radio" data-mode="youtube"></button>';
    box.addEventListener('click', e => { const b = e.target.closest('[data-mode]'); if (b && (b.dataset.mode === 'youtube') !== active()) choose(b.dataset.mode); });
    box.addEventListener('keydown', e => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); const other = box.querySelector('[aria-checked="false"]'); other.click(); other.focus(); });
    home.append(box);
  }
  function buildToolbar() {
    const bar = $('guioneroMobileScriptToolbar');
    if (!bar || bar.querySelector('[data-script-part]')) return;
    for (const p of PARTS) {
      const b = doc.createElement('button');
      b.type = 'button'; b.className = 'guionero-mobile-script-tool'; b.dataset.scriptPart = p.key;
      b.innerHTML = '<span class="mobile-tool-icon" aria-hidden="true"></span><span class="mobile-tool-label"></span>';
      b.addEventListener('click', () => applyPart(p.key));
      bar.append(b);
    }
  }

  /* ---------- pintar ---------- */
  let shown = null;
  function refresh() {
    const on = active(), language = en() ? 'en' : 'es', key = on + language;
    doc.body.dataset.guion = on ? 'youtube' : 'classic';
    buildSwitch(); buildToolbar();
    if (shown !== key) {
      const first = shown === null; shown = key;
      const box = $('guionModeSwitch');
      box?.setAttribute('aria-label', T('Tipo de guion', 'Script type'));
      box?.querySelectorAll('button').forEach(b => {
        const mine = (b.dataset.mode === 'youtube') === on;
        b.textContent = b.dataset.mode === 'youtube' ? T('Por partes', 'By parts') : T('Clásico', 'Classic');
        b.setAttribute('aria-checked', String(mine)); b.tabIndex = mine ? 0 : -1;
      });
      doc.querySelectorAll('[data-script-part]').forEach(b => { const p = parts().find(x => x.key === b.dataset.scriptPart); b.title = p.hint; b.setAttribute('aria-label', p.label); b.querySelector('.mobile-tool-label').textContent = p.label; });
      const label = on ? T('Partes', 'Parts') : T('Escenas', 'Scenes');
      for (const el of [doc.querySelector('#gpTabEscenas span'), doc.querySelector('.gp-head[data-gp-in="escenas"] span')]) if (el) el.textContent = label;
      if (!first || on) { root.dispatchEvent(new Event('guionero-script-view')); root.GuioneroScriptPages?.schedule?.(0); root.GuioneroWritingAids?.refreshDuration?.(); }
    }
    decorate();
  }
  // La guía de cada parte, en gris, mientras no se ha escrito nada en ella.
  function decorate() {
    const on = active();
    let heading = null;
    for (const el of lines()) {
      const guide = on && heading !== null && el.dataset.type === 'DIALOGUE' && !textOf(el).trim() ? guideFor(heading, en()) : '';
      if (guide) { if (el.dataset.guide !== guide) el.dataset.guide = guide; } else if (el.dataset.guide) delete el.dataset.guide;
      heading = on && el.dataset.type === 'SCENE' ? textOf(el) : null;
    }
    syncCard();
  }
  let frame = 0;
  const later = () => { if (!frame) frame = root.requestAnimationFrame(() => { frame = 0; refresh(); }); };

  function install() {
    if (!script()) return;
    script().addEventListener('input', later);
    // Lo pegado o puesto por la app no avisa con «input»: se mira la hoja misma para quitar los botones de elegir.
    new MutationObserver(later).observe(script(), { childList: true });
    root.addEventListener('guionero-script-dirty', later);
    root.addEventListener('guionero-script-rendered', later);
    root.addEventListener('guionero-project-activated', later);
    root.addEventListener('guionero-mode', later);
    root.addEventListener('resize', later);
    new MutationObserver(later).observe(doc.documentElement, { attributes: true, attributeFilter: ['lang'] });
    // La barra del teléfono y el resto de la interfaz terminan de armarse después.
    refresh(); root.setTimeout(refresh, 0); root.addEventListener('load', later);
    root.GuioneroProjectLibraryAPI?.ready?.().then(later, () => {});

    // Menú Exportar.
    const host = $('exportMenuHost'), button = $('exportBtn'), menu = $('exportMenu');
    if (host && button && menu) {
      const open = on => { menu.hidden = !on; button.setAttribute('aria-expanded', String(on)); if (on) menu.querySelector('button').focus({ preventScroll: true }); };
      button.addEventListener('click', () => open(menu.hidden));
      menu.addEventListener('click', e => { if (e.target.closest('button')) open(false); });
      $('exportFileBtn')?.addEventListener('click', () => $('projectSaveAsBtn')?.click());
      doc.addEventListener('pointerdown', e => { if (!menu.hidden && !host.contains(e.target)) open(false); }, true);
      host.addEventListener('keydown', e => {
        if (menu.hidden) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); open(false); button.focus(); return; }
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const items = [...menu.querySelectorAll('button')], at = items.indexOf(doc.activeElement);
        items[(at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
      });
    }
  }

  root.GuioneroYouTube = Object.freeze({
    ...core, active, parts, applyPart, nextType, renderPicker, partTime, hookLabel, choices, choose, refresh,
    template: localTemplate,
    partNames: () => Object.keys(GUIDE).map(p => en() ? EN_PART[p] : p),
    projectCreated: (kind, id) => { dismiss(id); refresh(); }
  });
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', install, { once: true }); else install();
})(typeof window !== 'undefined' ? window : null);
