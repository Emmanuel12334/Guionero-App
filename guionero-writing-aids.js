/*
 * Guionero: ayudas al escribir en Script.
 *
 * 1. Personajes: al escribir un nombre, sugiere los personajes que ya están en el
 *    guion (y los del historial del proyecto).
 * 2. Escenas: sugiere INT. / EXT. / INT./EXT. al empezar un encabezado y, después,
 *    los encabezados que ya se usaron.
 * 3. Punto automático: al pulsar Enter al final de un DIÁLOGO o una ACCIÓN que no
 *    termina en puntuación, se añade el punto. Personajes, parentéticas, escenas,
 *    transiciones e intro no se tocan.
 * 4. Mayúscula inicial: la primera letra que se escribe en una ACCIÓN, un DIÁLOGO o una
 *    PARENTÉTICA pasa a mayúscula. Solo esa letra y solo al escribirla: lo pegado, lo que
 *    ya estaba escrito y los demás tipos de línea no se tocan.
 * 5. Duración estimada: cuenta las palabras habladas (diálogos) y calcula cuánto
 *    dura el video a un ritmo de YouTube. También cuenta el texto corrido (las acciones) de las
 *    partes donde nadie tiene diálogo y que no son una escena de cine: es lo que escribe quien no
 *    eligió tipos de línea (ver spokenBlocks). Las indicaciones con nombre («B-ROLL: …») o entre
 *    corchetes no se cuentan. El teleprompter usa la misma regla.
 *
 * Las funciones de texto funcionan también en Node (module.exports) para probarlas
 * sin navegador. La parte del navegador se engancha al editor #script sin cambiar
 * su manejo de Enter: escucha en fase de captura y deja que el editor siga.
 */
(function (root) {
  'use strict';

  const WORDS_PER_MINUTE = 150;
  const SCENE_PREFIXES = [
    { value: 'INT. ', label: 'INT.', hint: 'Interior' },
    { value: 'EXT. ', label: 'EXT.', hint: 'Exterior' },
    { value: 'INT./EXT. ', label: 'INT./EXT.', hint: 'Interior y exterior' }
  ];
  const PERIOD_TYPES = new Set(['DIALOGUE', 'ACTION']);
  const CAPITAL_TYPES = new Set(['DIALOGUE', 'ACTION', 'PARENTHETICAL']);
  const MAX_SUGGESTIONS = 8;

  // ---------- Texto (sin navegador) ----------

  function fold(value) {
    return String(value ?? '')
      .replace(/\u00a0/g, ' ')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLocaleUpperCase('es')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const TERMINAL = /[.!?…:;,¡¿\-–—]$/u;
  const CLOSERS = /[)"'»”’\]}]+$/u;
  const PICTOGRAPH = /\p{Extended_Pictographic}$/u;

  /* Al cerrar una pregunta o exclamación sin haberla abierto: dónde iría el signo que falta.
     before: el texto de la línea hasta el cursor, que está justo después de ? o !.
     Devuelve [{ at, mark }], el más probable primero: al empezar la frase o, si tras una coma viene
     una palabra de pregunta («Enma, cómo estás?»), ahí. [] si ya está abierta o la frase está en inglés. */
  const ABBREVIATION = /(?:^|[\s(«"“])(?:sra?|srta|dra?|ud|uds|prof|sto|sta|etc|ej|av|núm|no|vs)\.$/iu;
  const ENGLISH = /(?<![\p{L}'’])(?:the|what|how|why|who|where|when|is|are|do|does|did|you|your|can|will|would|it|this|that|my|we|they|don['’]t|i['’]m|it['’]s|let['’]s|of|and|to)(?![\p{L}])/giu;
  const SPANISH = /[ñáéíóú]|(?<!\p{L})(?:el|la|los|las|que|de|en|es|y|un|una|por|con|para|se|te|me|lo|mi|tu|si|su|como|del|al|muy|pero|hola)(?!\p{L})/giu;
  const ASKING = /^(?:(?:a|de|en|con|por|para|y)\s+)?(?:qu[eé]|c[oó]mo|qui[eé]n(?:es)?|cu[aá]ndo|d[oó]nde|cu[aá]l(?:es)?|cu[aá]nt[oa]s?|verdad|no|s[ií])(?!\p{L})/iu;
  function missingOpening(before) {
    const text = String(before ?? ''), run = /[?!]+$/u.exec(text)?.[0];
    if (!run) return [];
    const body = text.slice(0, -run.length);
    // La frase empieza después del último punto, signo de cierre (también «?,») o salto de línea.
    let start = 0;
    for (const m of body.matchAll(/[.!?…]+["»”’')\]]*[,;:]?\s+|\n+/gu)) {
      const head = body.slice(0, m.index + 1);
      if (m[0][0] === '.' && ABBREVIATION.test(head)) continue;
      start = m.index + m[0].length;
    }
    const lead = /^[\s"«“‘'(\[—–-]*/u.exec(body.slice(start))[0].length;
    start += lead;
    const sentence = body.slice(start);
    if (!/[\p{L}\p{N}]/u.test(sentence) || /[¿¡]/u.test(sentence)) return [];
    if ((sentence.match(ENGLISH) || []).length > (sentence.match(SPANISH) || []).length) return [];
    // «?!» se abre con «¡¿» y «!!» con «¡¡».
    const mark = [...run.slice(-3)].reverse().map(c => c === '?' ? '¿' : '¡').join('');
    // Puede empezar en la frase o después de cualquier coma (varias preguntas seguidas: «vienes?, te quedas?»). Una pregunta casi siempre
    // empieza en la coma más cercana; una exclamación, al principio.
    const whole = { at: start, mark }, parts = [];
    for (const m of sentence.matchAll(/[,;:]\s+/gu)) if (/[\p{L}\p{N}]/u.test(sentence.slice(0, m.index)) && /[\p{L}\p{N}]/u.test(sentence.slice(m.index + m[0].length))) parts.unshift({ at: start + m.index + m[0].length, mark });
    const near = parts.slice(0, 3), last = parts.length ? body.slice(parts[0].at) : '';
    const called = /^\p{Lu}\S*$/u.test(last) && !ASKING.test(last); // «Ya terminaste, Jeff?»: Jeff es a quien se le pregunta.
    const out = run.includes('?') && !called ? [...near, whole] : [whole, ...near];
    return out;
  }

  // ¿Le falta el punto final a esta línea?
  function needsPeriod(text) {
    const t = String(text ?? '').replace(/[\s\u00a0\u200b-\u200d\u2060\ufeff]+$/u, ''); // También letras invisibles: «¡Mira!» no lleva punto.
    if (!t || !/[\p{L}\p{N}]/u.test(t)) return false;
    if (TERMINAL.test(t) || PICTOGRAPH.test(t.replace(/[\uFE0F\u200D]+$/u, ''))) return false;
    // Una nota de producción entre corchetes, o una línea entera entre paréntesis, no lleva punto.
    if (/\]$/u.test(t)) return false;
    if (/^\(.*\)$/su.test(t) || /^\[.*\]$/su.test(t)) return false;
    const core = t.replace(CLOSERS, '');
    if (core !== t) {
      if (!core) return false;
      if (/[.!?…]$/u.test(core)) return false;
    }
    return true;
  }

  // Devuelve el texto con el punto puesto (sin espacios al final).
  function withPeriod(text) {
    const t = String(text ?? '').replace(/[\s\u00a0]+$/u, '');
    return needsPeriod(t) ? t + '.' : String(text ?? '');
  }

  // Palabras que se dicen: se quitan las notas entre corchetes y paréntesis.
  function spokenWords(text) {
    const clean = String(text ?? '')
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/\([^)]*\)/g, ' ');
    const m = clean.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu);
    return m ? m.length : 0;
  }

  // Indicaciones de producción escritas como acción: no se dicen.
  const NOTE = /^\s*(?:B[ -]?ROLL|TOMAS? DE APOYO|TEXTO(?: EN PANTALLA)?|ON[ -]SCREEN TEXT|R[ÓO]TULO|GR[ÁA]FICO|M[ÚU]SICA|MUSIC|SONIDO|SFX|EFECTO|VISUAL(?:ES)?|EDICI[ÓO]N|CORTE|ZOOM)\s*:/iu;

  const BRACKETS = /^\s*(?:\[.*\]|\(.*\))\s*$/s;
  const FILM = /^\s*(?:INT|EXT)\b|\s[-–—]\s*\p{L}+(?:\s+\p{L}+)?\s*$/iu; // «INT. CASA», «COCINA - DÍA»
  const VIDEO_PART = /^\s*(?:GANCHO|HOOK|INTRO|DESARROLLO|PASO|PARTE|PUNTO|TEMA|TRUCO|CONSEJO|CIERRE|CONCLUSI[ÓO]N|DESPEDIDA|OUTRO|CTA|LLAMADA)/iu;
  const MIN_LOOSE = 8, MIN_OFFER = 15;
  const isLoose = b => b.type === 'ACTION' && !NOTE.test(b.text || '') && !BRACKETS.test(b.text || '') && spokenWords(b.text) > 0;

  /* Las partes del guion, separadas por escenas: de dónde a dónde, su encabezado y si alguien tiene diálogo. */
  function parts(blocks) {
    const out = [{ from: 0, to: 0, heading: null, voices: false }];
    (blocks || []).forEach((b, i) => {
      if (b?.type === 'SCENE' && String(b.text || '').trim()) out.push({ from: i, to: i, heading: b.text, voices: false });
      const part = out[out.length - 1]; part.to = i + 1;
      if (b && /^(?:DIALOGUE|CHARACTER)$/.test(b.type) && String(b.text || '').trim()) part.voices = true;
    });
    return out;
  }
  /* Lo que se dice: los diálogos y, en las partes que no son de cine y donde nadie tiene diálogo, el texto corrido. */
  function spokenBlocks(blocks) {
    const list = blocks || [], all = parts(list), voices = all.some(p => p.voices || p.heading && /^\s*(?:INT|EXT)\b/i.test(p.heading)), out = list.slice();
    for (const p of all) {
      if (p.voices || p.heading && FILM.test(p.heading) && voices) continue;
      if (voices && p.heading && !VIDEO_PART.test(p.heading)) continue;
      const mine = []; for (let i = p.from; i < p.to; i++) if (list[i] && isLoose(list[i])) mine.push(i);
      if (voices && !p.heading && mine.reduce((n, i) => n + spokenWords(list[i].text), 0) < MIN_LOOSE) continue;
      for (const i of mine) out[i] = { ...list[i], type: 'DIALOGUE', loose: true };
    }
    return out;
  }
  /* Texto corrido antes del primer diálogo de una parte que no es de cine: puede ser lo que se dice o acción. No se
     adivina: se ofrece pasarlo a diálogo. Devuelve sus posiciones. */
  function looseBeforeDialogue(blocks) {
    const list = blocks || [], found = [];
    for (const p of parts(list)) {
      if (!p.voices || p.heading && !VIDEO_PART.test(p.heading)) continue;
      for (let i = p.from; i < p.to && !/^(?:DIALOGUE|CHARACTER)$/.test(list[i]?.type); i++) if (list[i] && isLoose(list[i])) found.push(i);
    }
    return found.reduce((n, i) => n + spokenWords(list[i].text), 0) >= MIN_OFFER ? found : [];
  }

  // blocks: [{type, text}] → {words, seconds, label}
  function estimateDuration(blocks, wpm = WORDS_PER_MINUTE) {
    let words = 0;
    for (const b of spokenBlocks(blocks)) if (b?.type === 'DIALOGUE') words += spokenWords(b.text);
    const seconds = words ? Math.max(1, Math.round(words * 60 / wpm)) : 0;
    return { words, seconds, label: formatDuration(seconds) };
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(seconds || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    const two = n => String(n).padStart(2, '0');
    return h ? h + ':' + two(m) + ':' + two(r) : m + ':' + two(r);
  }

  // Nombres ya usados que encajan con lo escrito.
  // used: lista de nombres en orden de aparición (con repeticiones); history: nombres extra.
  function characterSuggestions(typed, used, history) {
    const q = fold(typed);
    const counts = new Map(), first = new Map(), shown = new Map();
    const add = (name, weight) => {
      const raw = String(name ?? '').replace(/\u00a0/g, ' ').trim();
      const key = fold(raw);
      if (!key) return;
      if (!shown.has(key)) { shown.set(key, raw.toLocaleUpperCase('es')); first.set(key, first.size); }
      counts.set(key, (counts.get(key) || 0) + weight);
    };
    (used || []).forEach(n => add(n, 1));
    (history || []).forEach(n => add(n, 0));
    const keys = [...shown.keys()].filter(key => {
      if (!q) return true;
      if (key === q) return false;
      return key.startsWith(q) || key.split(/[\s.\-]+/).some(w => w && w.startsWith(q));
    });
    keys.sort((a, b) => {
      const pa = q && a.startsWith(q) ? 0 : 1, pb = q && b.startsWith(q) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const ca = counts.get(a) || 0, cb = counts.get(b) || 0;
      if (ca !== cb) return cb - ca;
      return first.get(a) - first.get(b);
    });
    return keys.slice(0, MAX_SUGGESTIONS).map(key => ({ value: shown.get(key), label: shown.get(key) }));
  }

  // INT./EXT. mientras se escribe el principio; después, encabezados ya usados.
  function sceneSuggestions(typed, usedHeadings) {
    const raw = String(typed ?? '').replace(/\u00a0/g, ' ');
    const q = fold(raw);
    const out = [];
    const qNoSpace = q.replace(/\s+/g, '');
    // Con INT., EXT. o INT./EXT. ya elegido (seguido de espacio) solo se ofrecen lugares.
    const prefixChosen = /^\s*(INT\.\/EXT\.|INT\.|EXT\.)\s/i.test(raw);
    if (qNoSpace.length <= 9 && !prefixChosen) {
      for (const p of SCENE_PREFIXES) {
        const key = fold(p.value).replace(/\s+/g, '');
        if (!qNoSpace || (key.startsWith(qNoSpace) && key !== qNoSpace)) out.push({ value: p.value, label: p.label, hint: p.hint, prefix: true });
      }
    }
    if (q) {
      const seen = new Set();
      for (const h of usedHeadings || []) {
        const text = String(h ?? '').replace(/\u00a0/g, ' ').trim();
        const key = fold(text);
        if (!key || seen.has(key) || key === q) continue;
        seen.add(key);
        if (key.startsWith(q)) out.push({ value: text.toLocaleUpperCase('es'), label: text.toLocaleUpperCase('es') });
        if (out.length >= MAX_SUGGESTIONS) break;
      }
    }
    const unique = [];
    const keys = new Set();
    for (const item of out) { const k = fold(item.value); if (!keys.has(k)) { keys.add(k); unique.push(item); } }
    return unique.slice(0, MAX_SUGGESTIONS);
  }

  const api = { needsPeriod, withPeriod, spokenWords, spokenBlocks, looseBeforeDialogue, missingOpening, estimateDuration, formatDuration, characterSuggestions, sceneSuggestions, fold, WORDS_PER_MINUTE };

  if (typeof module === 'object' && module.exports) module.exports = api;
  if (!root || typeof root.document === 'undefined') return;

  // ---------- Navegador ----------

  const doc = root.document;
  root.GuioneroWritingAids = api;

  function install() {
    const script = doc.getElementById('script');
    if (!script || script.__guioneroWritingAids) return;
    script.__guioneroWritingAids = true;

    const isLine = el => !!el && el.nodeType === 1 && el.parentElement === script && el.classList.contains('script-line');
    function lineOf(node) {
      let el = node && node.nodeType === 1 ? node : node && node.parentElement;
      while (el && el !== script && el.parentElement !== script) el = el.parentElement;
      return isLine(el) ? el : null;
    }
    function lineText(el) {
      let out = '';
      const walk = n => {
        if (n.nodeType === 3) out += n.nodeValue || '';
        else if (n.nodeType === 1) { if (n.tagName === 'BR') out += '\n'; else n.childNodes.forEach(walk); }
      };
      if (el) el.childNodes.forEach(walk);
      return out.replace(/\u00a0/g, ' ').replace(/\r/g, '');
    }
    function lines() { return [...script.children].filter(isLine); }
    function caretInfo() {
      const sel = root.getSelection();
      if (!sel || !sel.rangeCount) return null;
      const line = lineOf(sel.anchorNode);
      if (!line) return null;
      let offset = 0;
      try { const r = doc.createRange(); r.selectNodeContents(line); r.setEnd(sel.anchorNode, sel.anchorOffset); offset = r.toString().length; } catch (_) { offset = lineText(line).length; }
      return { sel, line, offset, collapsed: sel.isCollapsed };
    }
    // Rango DOM entre dos posiciones de texto de la línea.
    function rangeForOffsets(line, start, end) {
      const range = doc.createRange();
      const walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let pos = 0, node, startSet = false, last = null;
      while ((node = walker.nextNode())) {
        const len = node.nodeValue.length; last = node;
        if (!startSet && start <= pos + len) { range.setStart(node, start - pos); startSet = true; }
        if (startSet && end <= pos + len) { range.setEnd(node, end - pos); return range; }
        pos += len;
      }
      if (!last) { range.selectNodeContents(line); range.collapse(false); return range; }
      if (!startSet) range.setStart(last, last.nodeValue.length);
      range.setEnd(last, last.nodeValue.length);
      return range;
    }
    function setCaretEnd(line) {
      const r = rangeForOffsets(line, lineText(line).length, lineText(line).length);
      r.collapse(false);
      const sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    }
    function notifyEdit() {
      const ev = new Event('input', { bubbles: true });
      ev.__guioneroWritingAids = true;
      script.dispatchEvent(ev);
    }

    // ----- Punto automático -----
    let shiftHeld = false;

    // Pone el punto directamente en el DOM (la línea ya no tiene el cursor).
    function addPeriodToLine(line) {
      const text = lineText(line);
      if (!needsPeriod(text)) return false;
      const walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      const nodes = []; let n;
      while ((n = walker.nextNode())) nodes.push(n);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const value = nodes[i].nodeValue;
        const trimmed = value.replace(/[\s\u00a0]+$/u, '');
        if (trimmed.length) { nodes[i].nodeValue = trimmed + '.'; return true; }
        nodes[i].nodeValue = '';
      }
      return false;
    }

    function qualifies(info) {
      if (!info || !info.collapsed) return false;
      const type = info.line.dataset.type;
      if (!PERIOD_TYPES.has(type)) return false;
      const text = lineText(info.line);
      const trimmedLen = text.replace(/[\s\u00a0]+$/u, '').length;
      return trimmedLen > 0 && info.offset >= trimmedLen && needsPeriod(text);
    }

    // Escritorio e iPhone: Enter llega como tecla. Se escribe el punto como si lo tecleara
    // la persona (queda en Deshacer) y el editor continúa con su salto de línea.
    script.addEventListener('keydown', event => {
      if (event.key === 'Shift') shiftHeld = true;
      if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.isComposing || event.keyCode === 229 || event.defaultPrevented) return;
      if (popupVisible() && activeIndex >= 0) return; // lo maneja la lista de sugerencias
      const info = caretInfo();
      root.GuioneroProseToAction?.(info?.line);
      if (!qualifies(info)) return;
      const text = lineText(info.line);
      const trimmedLen = text.replace(/[\s\u00a0]+$/u, '').length;
      const sel = info.sel;
      const range = rangeForOffsets(info.line, trimmedLen, text.length);
      sel.removeAllRanges(); sel.addRange(range);
      let ok = false;
      try { ok = doc.execCommand('insertText', false, '.'); } catch (_) { ok = false; }
      if (!ok || lineText(info.line).replace(/[\s\u00a0]+$/u, '').slice(-1) !== '.') {
        if (!ok) addPeriodToLine(info.line);
        setCaretEnd(info.line);
      }
    }, true);
    script.addEventListener('keyup', event => { if (event.key === 'Shift' || event.key === 'Enter') shiftHeld = event.shiftKey && event.key !== 'Shift'; }, true);

    // Android (teclado táctil, tecla 229): el salto llega como beforeinput. El punto se pone
    // en la línea anterior justo después de que el editor haya creado la línea nueva.
    script.addEventListener('beforeinput', event => {
      const t = event.inputType;
      if (t !== 'insertParagraph' && t !== 'insertLineBreak') return;
      if (event.isComposing || shiftHeld) return;
      const info = caretInfo();
      root.GuioneroProseToAction?.(info?.line);
      if (!qualifies(info)) return;
      const line = info.line, before = lineText(line), type = line.dataset.type;
      root.setTimeout(() => {
        if (!line.isConnected || line.dataset.type !== type) return;
        const now = lineText(line);
        if (now.replace(/[\s\u00a0]+$/u, '') !== before.replace(/[\s\u00a0]+$/u, '')) return;
        if (!line.nextElementSibling) return; // no se creó línea nueva
        if (addPeriodToLine(line)) notifyEdit();
      }, 0);
    }, true);

    // ----- Mayúscula inicial -----
    // El teclado del teléfono no siempre la pone (al cambiar de línea no se entera de que empieza
    // otra). Se cambia solo la primera letra, justo al escribirla.
    let typing = null;
    function firstLetter(text) {
      const m = /^[^\p{L}\p{N}]*(\p{L})/u.exec(text);
      return m ? { index: m[0].length - m[1].length, value: m[1] } : null;
    }
    function capitalizeStart(line) {
      const letter = firstLetter(lineText(line));
      if (!letter) return false;
      const upper = letter.value.toLocaleUpperCase('es');
      if (upper === letter.value || upper.length !== letter.value.length) return false;
      const info = caretInfo();
      const walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      let pos = 0, node;
      while ((node = walker.nextNode())) {
        const at = letter.index - pos;
        if (at < node.nodeValue.length) {
          node.replaceData(at, upper.length, upper);
          if (info && info.line === line && info.collapsed) {
            const r = rangeForOffsets(line, info.offset, info.offset); r.collapse(true);
            info.sel.removeAllRanges(); info.sel.addRange(r);
          }
          return true;
        }
        pos += node.nodeValue.length;
      }
      return false;
    }
    script.addEventListener('beforeinput', event => {
      if (event.isComposing && typing) return; // una palabra que se está formando cuenta entera
      const info = caretInfo(), letter = info && firstLetter(lineText(info.line));
      typing = info ? { line: info.line, started: !!letter, upper: !!letter && letter.value !== letter.value.toLocaleLowerCase('es') } : null;
    }, true);
    function capitalizeTyped(event, data) {
      const before = typing; typing = null;
      const info = caretInfo();
      if (!info || !info.collapsed || !CAPITAL_TYPES.has(info.line.dataset.type)) return false;
      const letter = firstLetter(lineText(info.line));
      if (!letter || letter.index >= info.offset) return false;
      const sameLine = !!before && before.line === info.line;
      // La letra es la que se acaba de escribir, o el corrector cambió la palabra y le quitó la mayúscula.
      const justTyped = data ? letter.index >= info.offset - data.length : sameLine && !before.started;
      const corrected = event.inputType === 'insertReplacementText' && sameLine && before.upper;
      return (justTyped || corrected) && capitalizeStart(info.line);
    }
    // En captura: guardar, deshacer y las hojas ya reciben la línea con su mayúscula.
    script.addEventListener('input', event => {
      if (event.__guioneroWritingAids || applying || event.isComposing) return;
      if (!/^insert(Text|ReplacementText|DictationResult)$/.test(event.inputType || '')) { typing = null; return; }
      capitalizeTyped(event, event.data);
    }, true);
    // Android forma la palabra antes de darla por escrita: tocarla en medio la rompería.
    script.addEventListener('compositionend', event => {
      const data = event.data;
      if (data && capitalizeTyped(event, data)) notifyEdit();
      typing = null;
    }, true);

    // ----- Sugerencias -----
    let popup = null, items = [], activeIndex = -1, popupLine = null, popupCaret = -1, applying = false, lastPressAt = 0;

    function popupVisible() { return !!popup && !popup.hidden; }
    function closePopup() {
      if (popup) { popup.hidden = true; popup.classList.remove('visible'); popup.replaceChildren(); }
      items = []; activeIndex = -1; popupLine = null; popupCaret = -1;
    }
    function history() {
      try { return root.GuioneroStudio?.getScriptHistory?.() || {}; } catch (_) { return {}; }
    }
    function usedOfType(type, except) {
      return lines().filter(el => el !== except && el.dataset.type === type).map(el => lineText(el).trim()).filter(Boolean);
    }
    function suggestionsFor(line) {
      const type = line.dataset.type, typed = lineText(line);
      const h = history();
      if (type === 'CHARACTER') {
        if (/\(/.test(typed)) return [];
        const used = usedOfType('CHARACTER', line).map(n => n.replace(/\s*\([^)]*\)\s*$/, ''));
        return characterSuggestions(typed, used, Array.isArray(h.characters) ? h.characters.slice().reverse() : []);
      }
      if (type === 'SCENE') {
        const used = usedOfType('SCENE', line).reverse();
        const extra = Array.isArray(h.scenes) ? h.scenes.slice().reverse() : [];
        return sceneSuggestions(typed, used.concat(extra));
      }
      return [];
    }
    function placePopup(line) {
      // El signo que falta se ofrece al lado de donde iría; lo demás, debajo de la línea.
      const at = items[0]?.mark ? rangeForOffsets(line, items[0].at, items[0].at + 1)?.getClientRects()[0] : null;
      const box = line.getBoundingClientRect(), rect = at ? { left: at.left, top: box.top, bottom: box.bottom } : box;
      const vv = root.visualViewport;
      const viewTop = vv ? vv.offsetTop : 0, viewHeight = vv ? vv.height : root.innerHeight;
      const viewLeft = vv ? vv.offsetLeft : 0, viewWidth = vv ? vv.width : root.innerWidth;
      const width = Math.min(at ? 240 : 300, viewWidth - 24);
      popup.style.width = width + 'px';
      const left = Math.max(viewLeft + 12, Math.min(rect.left, viewLeft + viewWidth - width - 12));
      popup.style.left = left + 'px';
      const h = popup.offsetHeight || 160;
      let top = rect.bottom + 6;
      if (top + h > viewTop + viewHeight - 8 && rect.top - h - 6 >= viewTop + 4) top = rect.top - h - 6;
      top = Math.max(viewTop + 4, Math.min(top, viewTop + viewHeight - h - 4));
      popup.style.top = top + 'px';
    }
    // La línea va con cada lista: aunque el iPhone cambie la selección al tocar, lo elegido
    // se escribe en la línea donde se abrió la lista y el cursor queda al final para seguir.
    function apply(item, target, toDialogue = true) {
      const line = target || popupLine;
      if (!line || !line.isConnected || !item) { closePopup(); return; }
      if (item.mark) { insertOpening(line, item); return; }
      applying = true;
      try {
        line.textContent = item.value;
        closePopup();
        script.focus({ preventScroll: true });
        setCaretEnd(line);
        notifyEdit();
      } finally { applying = false; }
      // Tras elegir INT./EXT. se ofrecen los lugares que ya se usaron con ese principio.
      if (item.prefix) showFor(line);
      else if (toDialogue && line.dataset.type === 'CHARACTER') goToDialogue(line);
    }
    // Elegido el nombre, lo que sigue es lo que dice: el cursor pasa a su diálogo, como con un Enter más.
    function goToDialogue(line) {
      let next = line.nextElementSibling; while (next && !isLine(next)) next = next.nextElementSibling;
      if (next && /^(DIALOGUE|PARENTHETICAL)$/.test(next.dataset.type || '')) { setCaretEnd(next); next.scrollIntoView({ block: 'nearest' }); return; } // Se cambió el nombre de un diálogo ya escrito.
      script.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }));
    }
    // Pone ¿ o ¡ en su sitio y deja el cursor donde estaba, para seguir escribiendo.
    function insertOpening(line, item) {
      const caret = popupCaret < 0 ? lineText(line).length : popupCaret;
      closePopup();
      applying = true;
      try {
        root.GuioneroScriptUndo?.mark();
        const r = rangeForOffsets(line, item.at, item.at);
        r.startContainer.nodeType === 3 ? r.startContainer.insertData(r.startOffset, item.mark) : r.insertNode(doc.createTextNode(item.mark));
        script.focus({ preventScroll: true });
        const c = rangeForOffsets(line, caret + item.mark.length, caret + item.mark.length); c.collapse(true);
        const sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(c);
        notifyEdit();
      } finally { applying = false; }
    }
    function offerOpening(info) {
      const text = lineText(info.line), list = missingOpening(text.slice(0, info.offset)).map(o => {
        const words = text.slice(o.at, info.offset), short = words.length > 22 ? words.slice(0, 20).trim() + '…' : words;
        const lead = text.slice(Math.max(0, o.at - 12), o.at).replace(/^.*[.!?…]\s+/su, '');
        return { ...o, value: o.mark, label: lead + o.mark + short };
      });
      if (!list.length) { closePopup(); return false; }
      return showList(info.line, list, list[0].mark.includes('¿') ? 'Abrir la pregunta' : 'Abrir la exclamación', () => { popupCaret = info.offset; highlight(0); });
    }
    function highlight(index) {
      activeIndex = index;
      [...popup.querySelectorAll('[data-aid-index]')].forEach((b, i) => { b.classList.toggle('active', i === index); b.setAttribute('aria-selected', String(i === index)); });
    }
    /* Personajes: el primero de la lista ya sale elegido, así basta Enter. No si el nombre escrito ya es de alguien
       (JEFF, aunque exista JEFFERSON) ni al borrar letras: así se puede dejar LUIS aunque exista LUISA. */
    function preselect(line, deleting) {
      if (line.dataset.type !== 'CHARACTER' || deleting) return;
      const typed = lineText(line).trim().toLocaleUpperCase('es');
      if (typed && usedOfType('CHARACTER', line).some(n => n.toLocaleUpperCase('es') === typed)) return;
      highlight(0);
    }
    function showFor(line, deleting) {
      if (!isLine(line)) { closePopup(); return false; }
      const list = suggestionsFor(line);
      if (!list.length) { closePopup(); return false; }
      return showList(line, list, line.dataset.type === 'SCENE' ? 'Escena' : 'Personajes que ya usaste', () => preselect(line, deleting));
    }
    function showList(line, list, heading, choose) {
      if (!popup) {
        popup = doc.createElement('div');
        popup.id = 'writingAidSuggestions';
        popup.className = 'history-suggestions writing-aid-suggestions';
        popup.setAttribute('role', 'listbox');
        popup.hidden = true;
        // Tocar la lista no debe quitar el teclado ni el foco del guion.
        popup.addEventListener('pointerdown', e => { lastPressAt = Date.now(); e.preventDefault(); });
        popup.addEventListener('mousedown', e => e.preventDefault());
        popup.addEventListener('touchstart', () => { lastPressAt = Date.now(); }, { passive: true });
        doc.body.appendChild(popup);
      }
      popup.replaceChildren();
      items = list; activeIndex = -1; popupLine = line; popupCaret = -1;
      const title = doc.createElement('div');
      title.className = 'history-suggestions-title';
      title.textContent = heading;
      popup.appendChild(title);
      list.forEach((item, index) => {
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'history-suggestion writing-aid-suggestion';
        b.dataset.aidIndex = String(index);
        b.dataset.value = item.value;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', 'false');
        b.tabIndex = -1;
        const main = doc.createElement('span'); main.className = 'writing-aid-label'; main.textContent = item.label;
        b.appendChild(main);
        if (item.hint) { const hint = doc.createElement('span'); hint.className = 'writing-aid-hint'; hint.textContent = item.hint; b.appendChild(hint); }
        // Solo cuenta un toque que empezó en este mismo botón: así el clic que el iPhone
        // genera después del toque no elige otra opción ni mueve el cursor a otra línea.
        let done = false, pressed = false, startX = 0, startY = 0, moved = false;
        const press = e => { if (e.button !== undefined && e.button > 0) return; pressed = true; moved = false; const p = e.touches ? e.touches[0] : e; startX = p.clientX; startY = p.clientY; };
        const pick = e => {
          if (e.button !== undefined && e.button > 0) return;
          e.preventDefault(); e.stopPropagation();
          if (done || !pressed || moved) return;
          done = true; apply(item, line);
        };
        b.addEventListener('pointerdown', press);
        b.addEventListener('touchstart', press, { passive: true });
        b.addEventListener('touchmove', e => { const t = e.touches[0]; if (t && Math.hypot(t.clientX - startX, t.clientY - startY) > 10) moved = true; }, { passive: true });
        b.addEventListener('pointerup', pick);
        b.addEventListener('click', pick);
        // Sin esto el iPhone simula ratón y clic tras el toque: cerraba el teclado o ponía el cursor debajo de la lista.
        b.addEventListener('touchend', e => { if (e.cancelable) e.preventDefault(); pick(e); }, { passive: false });
        popup.appendChild(b);
      });
      choose();
      popup.hidden = false; popup.classList.add('visible');
      placePopup(line);
      return true;
    }

    script.addEventListener('input', event => {
      if (event.__guioneroWritingAids || applying) return;
      const info = caretInfo();
      if (info?.collapsed && /^(?:DIALOGUE|ACTION|PARENTHETICAL|INTRO)$/.test(info.line.dataset.type || '') && /^insert/.test(event.inputType || '') && /[?!]$/.test(event.data || '') && /[?!]/.test(lineText(info.line)[info.offset - 1] || '')) { offerOpening(info); return; }
      if (!info || !info.collapsed || !/^(CHARACTER|SCENE)$/.test(info.line.dataset.type || '')) { closePopup(); return; }
      const text = lineText(info.line);
      if (info.offset < text.replace(/[\s\u00a0]+$/u, '').length) { closePopup(); return; }
      showFor(info.line, /^delete/.test(event.inputType || ''));
    });

    // Teclado: flechas para elegir, Enter o Tab para aceptar, Escape para cerrar.
    script.addEventListener('keydown', event => {
      if (!popupVisible()) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); event.stopImmediatePropagation();
        const n = items.length; if (!n) return;
        highlight(activeIndex < 0 ? (event.key === 'ArrowDown' ? 0 : n - 1) : (activeIndex + (event.key === 'ArrowDown' ? 1 : -1) + n) % n);
        return;
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && activeIndex >= 0 && !event.shiftKey) {
        event.preventDefault(); event.stopImmediatePropagation();
        apply(items[activeIndex], null, event.key === 'Enter'); // Con Tab se completa el nombre y se sigue en él, para añadir (V.O.).
        return;
      }
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closePopup(); return; }
      // Enter sin elegir nada en una línea con texto: se cierra la lista y el editor pasa de línea.
      // En una línea vacía el editor la cierra él mismo y abre una línea nueva.
      if (event.key === 'Enter' && popupLine && lineText(popupLine).trim()) closePopup();
    }, true);

    // Android: el Enter del teclado de la pantalla llega aquí, sin tecla.
    script.addEventListener('beforeinput', event => {
      if (event.inputType !== 'insertParagraph' || event.isComposing || !popupVisible() || activeIndex < 0) return;
      event.preventDefault(); event.stopImmediatePropagation();
      apply(items[activeIndex]);
    }, true);

    doc.addEventListener('selectionchange', () => {
      if (!popupVisible() || applying) return;
      const sel = root.getSelection();
      // Solo se cierra si el cursor pasa a otra línea del guion; tocar la lista puede vaciar la selección un momento.
      if (!sel || !sel.rangeCount || !sel.anchorNode || !script.contains(sel.anchorNode)) return;
      const line = lineOf(sel.anchorNode);
      if (line && line !== popupLine) closePopup();
      else if (line && popupCaret >= 0 && caretInfo()?.offset !== popupCaret) closePopup(); // Movió el cursor: ya no se ofrece el signo.
    });
    doc.addEventListener('pointerdown', e => { if (popupVisible() && !popup.contains(e.target) && !script.contains(e.target)) closePopup(); });
    script.addEventListener('blur', () => root.setTimeout(() => { if (doc.activeElement !== script && Date.now() - lastPressAt > 800) closePopup(); }, 150));
    root.addEventListener('resize', () => { if (popupVisible() && popupLine?.isConnected) placePopup(popupLine); });
    root.visualViewport?.addEventListener('resize', () => { if (popupVisible() && popupLine?.isConnected) placePopup(popupLine); });

    // El editor llama aquí al elegir ESCENA o PERSONAJE en el selector de tipos.
    api.showSuggestions = line => {
      const target = isLine(line) ? line : caretInfo()?.line;
      return target ? showFor(target) : false;
    };
    api.closeSuggestions = closePopup;
    api.isOpen = line => popupVisible() && (!line || line === popupLine);

    // ----- Duración estimada -----
    const bar = doc.createElement('div');
    bar.id = 'scriptDuration';
    bar.className = 'script-duration';
    bar.setAttribute('role', 'status');
    bar.innerHTML = '<span class="script-duration-icon" aria-hidden="true">⏱</span><span class="script-duration-text"></span><button type="button" class="script-duration-loose" hidden></button>';
    const offer = bar.querySelector('.script-duration-loose');
    offer.title = 'Lo que escribiste antes del primer diálogo pasa a Diálogo: cuenta en la duración y sale en el teleprompter. Ctrl+Z lo deshace.';
    offer.addEventListener('click', () => {
      const all = lines(), blocks = all.map(el => ({ type: el.dataset.type, text: lineText(el) })), list = looseBeforeDialogue(blocks);
      root.GuioneroScriptUndo?.mark();
      list.forEach(i => root.GuioneroSetScriptLineMeta(all[i], 'DIALOGUE'));
      if (list.length) notifyEdit();
    });
    const paper = doc.getElementById('paper');
    if (paper && paper.parentNode) paper.parentNode.insertBefore(bar, paper);
    const side = doc.createElement('span');
    side.id = 'sidebarDuration';
    doc.getElementById('sidebarWordCount')?.parentNode?.appendChild(side);
    let durationFrame = 0;
    function refreshDuration() {
      durationFrame = 0;
      const blocks = lines().map(el => ({ type: el.dataset.type, text: lineText(el) }));
      const d = estimateDuration(blocks);
      const words = d.words === 1 ? '1 palabra hablada' : d.words + ' palabras habladas';
      bar.querySelector('.script-duration-text').textContent = 'Duración estimada: ' + d.label + ' · ' + words;
      bar.title = 'Calculada con las palabras que se dicen, a unas ' + WORDS_PER_MINUTE + ' palabras por minuto. No cuenta lo que va entre corchetes o paréntesis.';
      const loose = looseBeforeDialogue(blocks).reduce((n, i) => n + spokenWords(blocks[i].text), 0);
      offer.hidden = !loose;
      if (loose) offer.textContent = '¿El texto suelto también se dice? Contarlo (' + loose + ' palabras)';
      bar.dataset.seconds = String(d.seconds);
      bar.dataset.words = String(d.words);
      side.textContent = '⏱ ' + d.label;
      side.title = bar.title;
    }
    // En un guion largo se cuenta en la pausa, no con cada letra.
    const schedule = () => {
      if (script.children.length < 120) { if (!durationFrame) durationFrame = root.requestAnimationFrame(refreshDuration); return; }
      root.clearTimeout(durationFrame); durationFrame = root.setTimeout(refreshDuration, 280);
    };
    new MutationObserver(schedule).observe(script, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['data-type'] });
    root.addEventListener('guionero-script-rendered', schedule);
    refreshDuration();
    api.refreshDuration = refreshDuration;

    if (!doc.getElementById('guioneroWritingAidsStyle')) {
      const style = doc.createElement('style');
      style.id = 'guioneroWritingAidsStyle';
      style.textContent = [
        '.script-duration{display:flex;align-items:center;justify-content:flex-end;gap:6px;max-width:880px;margin:0 auto 8px;padding:0 4px;color:var(--muted);font:700 11px/1.3 system-ui,sans-serif;box-sizing:border-box}',
        '.script-duration{flex-wrap:wrap}.script-duration-icon{font-size:12px}',
        '.script-duration-loose{order:3;flex:0 0 auto;min-height:32px;margin-left:auto;padding:4px 10px;border:1px solid var(--accent);border-radius:16px;background:var(--accent-soft);color:var(--accent);font:inherit}.script-duration-loose[hidden]{display:none}',
        '.writing-aid-suggestion{display:flex!important;align-items:center;justify-content:space-between;gap:10px;min-height:40px!important;font-weight:700}',
        '.writing-aid-hint{color:var(--muted);font-weight:500;font-size:11px;white-space:nowrap}',
        '@media(max-width:650px){.script-duration{font-size:10px;margin-bottom:6px}.writing-aid-suggestion{min-height:44px!important;font-size:14px}}',
        'body.guionero-mobile-device .script-duration-loose{min-height:44px}',
        '@media print{.script-duration,.writing-aid-suggestions{display:none!important}}'
      ].join('\n');
      doc.head.appendChild(style);
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})(typeof window !== 'undefined' ? window : null);
