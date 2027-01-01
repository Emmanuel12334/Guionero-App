/* Guionero · comentarios en las líneas del guion.
 *
 * - Junto a la línea donde escribes aparece un globito. Al tocarlo se abre un panel para escribir
 *   un comentario y pulsar Enter. Cada comentario tiene Resolver, Quitar y Responder.
 * - Las líneas con comentarios abiertos muestran el globito relleno.
 * - Los comentarios se guardan con el guion (localState.comments), así que van en la biblioteca,
 *   en los archivos .guionero, en Google Drive y en la cuenta de Google (Firebase) como el resto.
 * - Cada grupo de comentarios recuerda su línea por el elemento de la línea y, para cuando el guion
 *   se vuelve a dibujar, por su posición y su texto ({index, text}).
 * - No entra en el texto del guion: no sale en PDF, EPUB, teleprompter ni en la copia para el editor.
 */
(() => {
  'use strict';

  const MAX_TEXT = 2000;
  const MAX_ANCHOR = 500;

  /* ---------- Datos (sin navegador; se prueban con Node) ---------- */
  function makeId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }
  function cleanText(value) {
    return String(value ?? '').replace(/\r/g, '').replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff]/g, '').trim().slice(0, MAX_TEXT);
  }
  function normLine(value) {
    return String(value ?? '').replace(/[\u200b\ufeff]/g, '').replace(/\s+/g, ' ').trim().toLocaleLowerCase('es');
  }
  function cleanAuthor(a) {
    const name = cleanText(a && typeof a === 'object' ? a.name : a).slice(0, 80);
    return { name: name || 'Tú' };
  }
  function cleanStamp(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n) : Date.now(); }
  function cleanReply(r) {
    if (!r || typeof r !== 'object') return null;
    const text = cleanText(r.text);
    if (!text) return null;
    return { id: String(r.id || makeId('cr')).slice(0, 60), author: cleanAuthor(r.author), text, createdAt: cleanStamp(r.createdAt) };
  }
  function cleanComment(c) {
    if (!c || typeof c !== 'object') return null;
    const text = cleanText(c.text);
    if (!text) return null;
    const out = { id: String(c.id || makeId('cm')).slice(0, 60), author: cleanAuthor(c.author), text, createdAt: cleanStamp(c.createdAt), replies: (Array.isArray(c.replies) ? c.replies : []).map(cleanReply).filter(Boolean) };
    if (Number(c.resolvedAt) > 0) out.resolvedAt = Math.round(Number(c.resolvedAt));
    return out;
  }
  // Acepta lo que venga guardado (o nada) y devuelve una lista limpia de grupos de comentarios.
  function normalizeData(raw) {
    const list = raw && typeof raw === 'object' && Array.isArray(raw.threads) ? raw.threads : [];
    const seen = new Set();
    const threads = [];
    for (const t of list) {
      if (!t || typeof t !== 'object') continue;
      let id = String(t.id || '').replace(/\s+/g, '').slice(0, 60);
      if (!id || seen.has(id)) id = makeId('cl');
      seen.add(id);
      const comments = (Array.isArray(t.comments) ? t.comments : []).map(cleanComment).filter(Boolean);
      if (!comments.length) continue;
      const a = t.anchor && typeof t.anchor === 'object' ? t.anchor : {};
      const index = Number.isInteger(Number(a.index)) && Number(a.index) >= 0 ? Number(a.index) : 0;
      threads.push({ id, anchor: { index, text: String(a.text ?? '').slice(0, MAX_ANCHOR) }, comments });
    }
    return threads;
  }
  function serialize(threads) {
    const out = threads.filter(t => t.comments.length).map(t => ({ id: t.id, anchor: { index: t.anchor.index, text: t.anchor.text }, comments: t.comments }));
    return out.length ? { version: 1, threads: JSON.parse(JSON.stringify(out)) } : undefined;
  }
  function similarity(a, b) {
    a = normLine(a); b = normLine(b);
    if (!a && !b) return 1;
    if (!a || !b) return 0;
    if (a === b) return 1;
    let pre = 0; while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
    let suf = 0; while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
    const score = (pre + suf) / Math.max(a.length, b.length);
    // Se le agregó o quitó texto al final o al principio («Outro» → «Outro final»).
    if (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))) return Math.max(score, 0.6);
    return score;
  }
  /* Para cada grupo, la línea donde va (posición en `texts`), o -1 si no hay líneas.
   * `firm` dice si la línea es de verdad la suya (texto igual o parecido cerca de su sitio);
   * si no lo es, se muestra en la línea más cercana sin cambiar lo que recuerda. */
  function matchAnchors(anchors, texts, taken) {
    const used = new Set(taken || []);
    const result = anchors.map(() => ({ line: -1, firm: false }));
    if (!texts.length) return result;
    const order = anchors.map((a, i) => i).sort((x, y) => anchors[x].index - anchors[y].index);
    const normTexts = texts.map(normLine);
    for (const i of order) {
      const want = normLine(anchors[i].text);
      if (!want) continue;
      let best = -1;
      for (let j = 0; j < texts.length; j++) {
        if (used.has(j) || normTexts[j] !== want) continue;
        if (best < 0 || Math.abs(j - anchors[i].index) < Math.abs(best - anchors[i].index)) best = j;
      }
      if (best >= 0) { result[i] = { line: best, firm: true }; used.add(best); }
    }
    for (const i of order) {
      if (result[i].line >= 0) continue;
      const a = anchors[i];
      let best = -1, bestScore = -1;
      for (let j = Math.max(0, a.index - 3); j <= Math.min(texts.length - 1, a.index + 3); j++) {
        if (used.has(j)) continue;
        const sim = similarity(a.text, texts[j]);
        const enough = normLine(a.text) ? sim >= 0.5 : !normLine(texts[j]) && j === a.index;
        const score = sim - Math.abs(j - a.index) * 0.05;
        if (enough && score > bestScore) { best = j; bestScore = score; }
      }
      if (best >= 0) { result[i] = { line: best, firm: true }; used.add(best); }
    }
    for (const i of order) {
      if (result[i].line >= 0) continue;
      result[i] = { line: Math.max(0, Math.min(texts.length - 1, anchors[i].index)), firm: false };
    }
    return result;
  }
  function initials(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    if (words.length === 1) { const w = words[0]; return (w[0].toLocaleUpperCase('es') + (w[1] || '')).slice(0, 2); }
    return (words[0][0] + words[1][0]).toLocaleUpperCase('es');
  }
  function when(ts, now = Date.now()) {
    const d = Math.max(0, now - ts);
    if (d < 60e3) return 'ahora';
    if (d < 3600e3) return 'hace ' + Math.round(d / 60e3) + ' min';
    if (d < 86400e3) return 'hace ' + Math.round(d / 3600e3) + ' h';
    try { return new Date(ts).toLocaleDateString('es', { day: 'numeric', month: 'short' }); } catch (_) { return ''; }
  }
  const core = { normalizeData, serialize, matchAnchors, similarity, initials, when, cleanText };
  if (typeof module === 'object' && module && module.exports) module.exports = core;
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  /* ---------- Navegador ---------- */
  const LOCAL_KEY = 'guionero_local_v1';
  const ATTR = 'data-comment-line';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const storage = () => window.__guioneroSafeStorage || window.localStorage;

  let threads = [];
  try { threads = normalizeData(JSON.parse(storage().getItem(LOCAL_KEY) || '{}')?.comments); } catch (_) { threads = []; }

  let layer = null, panel = null, panelLine = null, activeLine = null;
  let showResolved = false, replyTo = null, confirmRemove = null;
  const bubbles = new Map(); // elemento de la línea -> botón
  let layoutQueued = false;

  const scriptEl = () => $('script');
  const switching = () => !!window.__guioneroProjectSwitchInProgress;
  function lineEls() { return window.GuioneroRapido.lineas(); }
  function lineText(el) {
    let out = '';
    const walk = node => { if (node.nodeType === 3) out += node.nodeValue || ''; else if (node.nodeType === 1) { if (node.tagName === 'BR') out += '\n'; else node.childNodes.forEach(walk); } };
    if (el) el.childNodes.forEach(walk);
    return out.replace(/\u00a0/g, ' ').replace(/\r/g, '').replace(/[\u200b\ufeff]/g, '').replace(/\n$/, '');
  }
  function idsOf(el) { return String(el?.getAttribute(ATTR) || '').split(/\s+/).filter(Boolean); }
  function setIds(el, ids) { if (!el) return; const v = [...new Set(ids)].join(' '); if (v) el.setAttribute(ATTR, v); else el.removeAttribute(ATTR); }
  function lineOf(node) {
    const s = scriptEl();
    let el = node && node.nodeType === 1 ? node : node?.parentElement;
    while (el && el.parentElement !== s) el = el.parentElement;
    return el && el.classList?.contains('script-line') ? el : null;
  }

  // Une cada grupo con su línea. No cambia lo que recuerda un grupo que solo se muestra en una línea cercana.
  function reattach() {
    if (switching()) return;
    const lines = lineEls();
    if (!lines.length) return;
    const byId = new Map(threads.map(t => [t.id, t]));
    const claimed = new Map(); // id -> [elementos]
    for (const el of lines) {
      const ids = idsOf(el);
      if (!ids.length) continue;
      const keep = ids.filter(id => byId.has(id));
      if (keep.length !== ids.length) setIds(el, keep);
      for (const id of keep) { if (!claimed.has(id)) claimed.set(id, []); claimed.get(id).push(el); }
    }
    const taken = new Set();
    for (const t of threads) {
      t.el = null; t.loose = false;
      const els = claimed.get(t.id);
      if (!els) continue;
      let best = els[0];
      if (els.length > 1) {
        // Una línea copiada con su marca: se queda la que más se parece a la línea recordada.
        best = els.slice().sort((a, b) => similarity(t.anchor.text, lineText(b)) - similarity(t.anchor.text, lineText(a)))[0];
        for (const el of els) if (el !== best) setIds(el, idsOf(el).filter(id => id !== t.id));
      }
      t.el = best; taken.add(lines.indexOf(best));
    }
    const missing = threads.filter(t => !t.el);
    if (missing.length) {
      const texts = lines.map(lineText);
      const found = matchAnchors(missing.map(t => t.anchor), texts, taken);
      missing.forEach((t, i) => {
        const m = found[i];
        if (m.line < 0) return;
        t.el = lines[m.line];
        t.loose = !m.firm;
        if (m.firm) setIds(t.el, idsOf(t.el).concat(t.id));
      });
    }
    for (const t of threads) if (t.el && !t.loose) t.anchor = { index: lines.indexOf(t.el), text: lineText(t.el).slice(0, MAX_ANCHOR) };
  }

  function exportState() {
    try { reattach(); } catch (_) {}
    return serialize(threads);
  }
  function importState(raw) {
    threads = normalizeData(raw);
    for (const el of lineEls()) el.removeAttribute(ATTR);
    replyTo = null; confirmRemove = null;
    reattach();
    if (panel && panelLine) {
      if (!panelLine.isConnected) {
        const idx = Number(panel.dataset.lineIndex);
        panelLine = lineEls()[idx] || null;
      }
      if (panelLine) renderPanel(); else closePanel(false);
    }
    scheduleLayout();
  }
  function threadsFor(el) { return threads.filter(t => t.el === el); }
  function commentsFor(el) {
    const all = [];
    for (const t of threadsFor(el)) for (const c of t.comments) all.push({ thread: t, comment: c });
    return all.sort((a, b) => a.comment.createdAt - b.comment.createdAt);
  }
  function openCount(el) { return commentsFor(el).filter(x => !x.comment.resolvedAt).length; }
  function me() {
    const u = window.GuioneroAccount?.user?.() || null;
    const name = cleanText(u?.name || (u?.email ? String(u.email).split('@')[0] : '')).slice(0, 80);
    return { name: name || 'Tú' };
  }
  function saveChange() {
    try { window.GuioneroSaveScriptState?.(); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent('guionero-comments-changed', { detail: { count: threads.reduce((n, t) => n + t.comments.length, 0) } })); } catch (_) {}
    scheduleLayout();
  }
  function firmThreadFor(el) {
    let t = threads.find(x => x.el === el && !x.loose);
    if (!t) {
      t = { id: makeId('cl'), anchor: { index: lineEls().indexOf(el), text: lineText(el).slice(0, MAX_ANCHOR) }, comments: [], el, loose: false };
      threads.push(t);
      setIds(el, idsOf(el).concat(t.id));
    }
    return t;
  }
  function addComment(el, text) {
    text = cleanText(text);
    if (!text || !el || !el.isConnected) return false;
    const t = firmThreadFor(el);
    t.comments.push({ id: makeId('cm'), author: me(), text, createdAt: Date.now(), replies: [] });
    saveChange();
    return true;
  }
  function findComment(id) {
    for (const t of threads) { const c = t.comments.find(x => x.id === id); if (c) return { t, c }; }
    return null;
  }
  function dropEmpty() {
    for (const t of threads.filter(x => !x.comments.length)) { if (t.el) setIds(t.el, idsOf(t.el).filter(id => id !== t.id)); }
    threads = threads.filter(t => t.comments.length);
  }
  function act(action, id, parentId) {
    if (action === 'reply-remove') {
      const hit = findComment(parentId);
      if (!hit) return;
      hit.c.replies = hit.c.replies.filter(r => r.id !== id);
    } else {
      const hit = findComment(id);
      if (!hit) return;
      if (action === 'resolve') hit.c.resolvedAt = Date.now();
      else if (action === 'reopen') delete hit.c.resolvedAt;
      else if (action === 'remove') { hit.t.comments = hit.t.comments.filter(c => c.id !== id); dropEmpty(); }
    }
    confirmRemove = null;
    saveChange();
    renderPanel();
  }
  function addReply(parentId, text) {
    text = cleanText(text);
    const hit = findComment(parentId);
    if (!text || !hit) return false;
    hit.c.replies.push({ id: makeId('cr'), author: me(), text, createdAt: Date.now() });
    replyTo = null;
    saveChange();
    renderPanel();
    return true;
  }

  /* ---------- Dibujo ---------- */
  function icon(kind, filled) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
    const p = document.createElementNS(SVG_NS, 'path');
    const paths = {
      bubble: 'M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17H10l-4.5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4z',
      check: 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19zm-1.4 13.4-4-4 1.4-1.4 2.6 2.6 5.4-5.4 1.4 1.4z',
      trash: 'M9 3h6l1 2h4v2H4V5h4zm-3 5h12l-1 13H7z',
      reply: 'M4 5h16v10H9l-5 4z',
      send: 'M3 20.5 21 12 3 3.5v6.6l12 1.9-12 1.9z',
      close: 'M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z'
    };
    p.setAttribute('d', paths[kind]);
    if (kind === 'bubble' || kind === 'reply') {
      p.setAttribute('fill', filled ? 'currentColor' : 'none');
      p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', kind === 'bubble' ? '2' : '1.8'); p.setAttribute('stroke-linejoin', 'round');
    } else p.setAttribute('fill', 'currentColor');
    svg.appendChild(p);
    return svg;
  }
  function ensureLayer() {
    const paper = $('paper');
    if (!paper) return null;
    if (layer && layer.parentElement === paper) return layer;
    layer = document.createElement('div');
    layer.id = 'scriptCommentLayer';
    layer.className = 'gcm-layer';
    paper.appendChild(layer);
    return layer;
  }
  function scheduleLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    requestAnimationFrame(() => { layoutQueued = false; try { layout(); } catch (e) { console.warn('Guionero comentarios:', e); } });
  }
  function bubbleFor(el) {
    let b = bubbles.get(el);
    if (b) return b;
    b = document.createElement('button');
    b.type = 'button';
    b.className = 'gcm-bubble';
    b.appendChild(icon('bubble', false));
    const count = document.createElement('span'); count.className = 'gcm-count'; b.appendChild(count);
    // Mantiene el cursor en el guion al pulsar con ratón; en pantallas táctiles el toque funciona igual.
    b.addEventListener('mousedown', e => e.preventDefault());
    b.addEventListener('click', e => {
      e.preventDefault(); e.stopPropagation();
      const line = b.__line;
      if (panel && panelLine === line) closePanel(false); else openPanel(line);
    });
    bubbles.set(el, b);
    return b;
  }
  function layout() {
    const paper = $('paper'), script = scriptEl();
    if (!paper || !script) return;
    if (!switching()) reattach();
    const host = ensureLayer();
    if (!host) return;
    const editable = script.getAttribute('contenteditable') !== 'false';
    const pr = paper.getBoundingClientRect(), sr = script.getBoundingClientRect();
    const cs = getComputedStyle(script);
    const contentLeft = sr.left - pr.left + (parseFloat(cs.paddingLeft) || 0);
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    // Un botón pequeño dentro de la hoja, pegado al borde y lejos del texto: casi nunca se usa y se tocaba sin querer. En el teléfono, el margen
    // izquierdo del guion le deja sitio (guionero-mobile-crossplatform.css).
    const w = 24, h = 24;
    const x = Math.max(3, Math.round(contentLeft - w - (touch ? 20 : 26)));
    const want = new Map();
    if (activeLine && !activeLine.isConnected) activeLine = null;
    for (const el of lineEls()) {
      if (el !== activeLine && el !== panelLine && !el.hasAttribute(ATTR)) continue;
      const open = openCount(el), total = commentsFor(el).length;
      const isActive = el === activeLine && editable;
      const isPanel = el === panelLine;
      if (!open && !isActive && !isPanel) continue;
      want.set(el, { open, total });
    }
    for (const [el, b] of bubbles) if (!want.has(el)) { b.remove(); bubbles.delete(el); }
    for (const [el, info] of want) {
      const b = bubbleFor(el);
      b.__line = el;
      const r = el.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(el).lineHeight) || 24;
      const y = Math.round(r.top - pr.top + (Math.min(lh, r.height || lh) - h) / 2);
      b.style.left = x + 'px'; b.style.top = y + 'px';
      b.style.width = w + 'px'; b.style.height = h + 'px';
      b.classList.toggle('has-comments', info.open > 0);
      b.classList.toggle('only-resolved', !info.open && info.total > 0);
      b.classList.toggle('is-open', el === panelLine);
      b.querySelector('path').setAttribute('fill', info.open > 0 ? 'currentColor' : 'none');
      b.querySelector('.gcm-count').textContent = info.open > 1 ? String(info.open) : '';
      const label = info.open ? (info.open === 1 ? '1 comentario en esta línea' : info.open + ' comentarios en esta línea') : 'Comentar esta línea';
      b.setAttribute('aria-label', label); b.title = label;
      b.setAttribute('aria-expanded', el === panelLine ? 'true' : 'false');
      if (b.parentElement !== host) host.appendChild(b);
    }
    if (panel) placePanel();
  }

  /* ---------- Panel ---------- */
  function button(cls, label, kind, onClick) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = cls;
    if (kind) b.appendChild(icon(kind, false));
    if (label) { const s = document.createElement('span'); s.textContent = label; b.appendChild(s); }
    b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onClick(e); });
    return b;
  }
  function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; }
  // Enter envía y Mayús+Enter hace un salto de línea. En teclados de Android que no mandan la tecla, sirve beforeinput.
  function wireEnter(ta, submit) {
    ta.addEventListener('keydown', e => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); submit(); }
      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (ta.classList.contains('gcm-reply-input')) { replyTo = null; renderPanel(); } else closePanel(true); }
    });
    ta.addEventListener('beforeinput', e => {
      if ((e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') && !e.isComposing) { e.preventDefault(); submit(); }
    });
    ta.addEventListener('input', () => {
      // Algunos teclados meten el salto de línea sin avisar antes: se envía igual.
      if (/\n$/.test(ta.value) && !ta.__shiftNewline) { ta.value = ta.value.replace(/\n+$/, ''); submit(); return; }
      autoGrow(ta);
    });
    ta.addEventListener('keydown', e => { ta.__shiftNewline = e.key === 'Enter' && e.shiftKey; });
  }
  function buildPanel() {
    const p = document.createElement('div');
    p.className = 'gcm-panel';
    p.id = 'scriptCommentPanel';
    p.setAttribute('role', 'dialog');
    p.setAttribute('aria-label', 'Comentarios de la línea');
    const head = document.createElement('div'); head.className = 'gcm-head';
    const ta = document.createElement('textarea');
    ta.className = 'gcm-input'; ta.rows = 1; ta.maxLength = MAX_TEXT;
    // En el teléfono la tecla de enviar del teclado hace de Enter; el texto corto cabe en una línea.
    ta.placeholder = window.matchMedia?.('(pointer: coarse)').matches ? 'Escribe un comentario…' : 'Escribe un comentario y pulsa Enter…';
    ta.setAttribute('aria-label', 'Nuevo comentario');
    ta.setAttribute('enterkeyhint', 'send');
    const submit = () => { if (panelLine && addComment(panelLine, ta.value)) { ta.value = ''; autoGrow(ta); renderPanel(true); } };
    wireEnter(ta, submit);
    head.append(ta, button('gcm-icon gcm-send', '', 'send', submit), button('gcm-icon gcm-close', '', 'close', () => closePanel(true)));
    head.querySelector('.gcm-send').setAttribute('aria-label', 'Agregar comentario');
    head.querySelector('.gcm-close').setAttribute('aria-label', 'Cerrar comentarios');
    const quote = document.createElement('div'); quote.className = 'gcm-quote';
    const list = document.createElement('div'); list.className = 'gcm-list';
    p.append(head, quote, list);
    p.addEventListener('mousedown', e => e.stopPropagation());
    p.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); closePanel(true); } });
    return p;
  }
  function authorRow(author, ts) {
    const row = document.createElement('div'); row.className = 'gcm-by';
    const av = document.createElement('span'); av.className = 'gcm-avatar'; av.textContent = initials(author.name); av.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span'); name.className = 'gcm-name'; name.textContent = author.name;
    const time = document.createElement('time'); time.className = 'gcm-time'; time.dateTime = new Date(ts).toISOString(); time.textContent = when(ts);
    row.append(av, name, time);
    return row;
  }
  function renderPanel(scrollToEnd) {
    if (!panel || !panelLine) return;
    const list = panel.querySelector('.gcm-list');
    const quote = panel.querySelector('.gcm-quote');
    const text = lineText(panelLine).trim();
    quote.textContent = text ? '“' + (text.length > 90 ? text.slice(0, 90) + '…' : text) + '”' : 'Línea vacía';
    panel.dataset.lineIndex = String(lineEls().indexOf(panelLine));
    const keepScroll = list.scrollTop;
    const focusedReply = document.activeElement?.classList?.contains('gcm-reply-input') ? document.activeElement.value : null;
    list.textContent = '';
    const all = commentsFor(panelLine);
    const resolved = all.filter(x => x.comment.resolvedAt).length;
    const shown = all.filter(x => showResolved || !x.comment.resolvedAt);
    if (!shown.length) {
      const empty = document.createElement('p'); empty.className = 'gcm-empty';
      empty.textContent = resolved ? 'No hay comentarios abiertos en esta línea.' : 'Todavía no hay comentarios en esta línea.';
      list.appendChild(empty);
    }
    for (const { comment: c } of shown) {
      const item = document.createElement('article');
      item.className = 'gcm-comment' + (c.resolvedAt ? ' is-resolved' : '');
      item.dataset.commentId = c.id;
      const body = document.createElement('div'); body.className = 'gcm-text'; body.textContent = c.text;
      item.append(authorRow(c.author, c.createdAt), body);
      if (confirmRemove === c.id) {
        const ask = document.createElement('div'); ask.className = 'gcm-confirm';
        const q = document.createElement('span'); q.textContent = c.replies.length ? '¿Quitar el comentario y sus respuestas?' : '¿Quitar este comentario?';
        ask.append(q, button('gcm-action gcm-danger', 'Sí, quitar', null, () => act('remove', c.id)), button('gcm-action', 'No', null, () => { confirmRemove = null; renderPanel(); }));
        item.appendChild(ask);
      } else {
        const actions = document.createElement('div'); actions.className = 'gcm-actions';
        actions.append(
          c.resolvedAt ? button('gcm-action', 'Reabrir', 'check', () => act('reopen', c.id)) : button('gcm-action', 'Resolver', 'check', () => act('resolve', c.id)),
          button('gcm-action', 'Quitar', 'trash', () => { confirmRemove = c.id; renderPanel(); }),
          button('gcm-action gcm-reply', 'Responder', 'reply', () => { replyTo = c.id; renderPanel(); })
        );
        item.appendChild(actions);
      }
      if (c.replies.length) {
        const replies = document.createElement('div'); replies.className = 'gcm-replies';
        for (const r of c.replies) {
          const ri = document.createElement('div'); ri.className = 'gcm-reply-item'; ri.dataset.replyId = r.id;
          const rb = document.createElement('div'); rb.className = 'gcm-text'; rb.textContent = r.text;
          ri.append(authorRow(r.author, r.createdAt), rb);
          if (confirmRemove === r.id) {
            const ask = document.createElement('div'); ask.className = 'gcm-confirm';
            const q = document.createElement('span'); q.textContent = '¿Quitar esta respuesta?';
            ask.append(q, button('gcm-action gcm-danger', 'Sí, quitar', null, () => act('reply-remove', r.id, c.id)), button('gcm-action', 'No', null, () => { confirmRemove = null; renderPanel(); }));
            ri.appendChild(ask);
          } else {
            const ra = document.createElement('div'); ra.className = 'gcm-actions';
            ra.appendChild(button('gcm-action', 'Quitar', 'trash', () => { confirmRemove = r.id; renderPanel(); }));
            ri.appendChild(ra);
          }
          replies.appendChild(ri);
        }
        item.appendChild(replies);
      }
      if (replyTo === c.id) {
        const box = document.createElement('div'); box.className = 'gcm-reply-box';
        const rt = document.createElement('textarea');
        rt.className = 'gcm-input gcm-reply-input'; rt.rows = 1; rt.maxLength = MAX_TEXT;
        rt.placeholder = 'Escribe tu respuesta y pulsa Enter…';
        rt.setAttribute('aria-label', 'Respuesta'); rt.setAttribute('enterkeyhint', 'send');
        if (focusedReply != null) rt.value = focusedReply;
        const send = () => addReply(c.id, rt.value);
        wireEnter(rt, send);
        box.append(rt, button('gcm-icon gcm-send', '', 'send', send));
        box.querySelector('.gcm-send').setAttribute('aria-label', 'Enviar respuesta');
        item.appendChild(box);
        requestAnimationFrame(() => { if (rt.isConnected) { rt.focus({ preventScroll: true }); autoGrow(rt); } });
      }
      list.appendChild(item);
    }
    if (resolved) {
      list.appendChild(button('gcm-toggle', showResolved ? 'Ocultar resueltos' : 'Ver resueltos (' + resolved + ')', null, () => { showResolved = !showResolved; renderPanel(); }));
    }
    list.scrollTop = scrollToEnd ? list.scrollHeight : keepScroll;
    scheduleLayout();
  }
  function placePanel() {
    if (!panel || !panelLine || !layer) return;
    if (!panelLine.isConnected) { closePanel(false); return; }
    const paper = $('paper'), script = scriptEl();
    const pr = paper.getBoundingClientRect(), sr = script.getBoundingClientRect(), r = panelLine.getBoundingClientRect();
    const contentLeft = sr.left - pr.left + (parseFloat(getComputedStyle(script).paddingLeft) || 0);
    const width = Math.min(400, Math.max(220, pr.width - 12));
    panel.style.width = width + 'px';
    const left = Math.max(6, Math.min(Math.round(contentLeft - 34), Math.round(pr.width - width - 6)));
    panel.style.left = left + 'px';
    const below = r.bottom - pr.top + 6;
    const h = panel.offsetHeight || 260;
    const spaceBelow = pr.height - below;
    const top = spaceBelow < h + 8 && r.top - pr.top > h + 8 ? r.top - pr.top - h - 6 : below;
    panel.style.top = Math.round(top) + 'px';
  }
  function openPanel(el, opts = {}) {
    if (!el || !el.isConnected) return;
    const host = ensureLayer();
    if (!host) return;
    if (!panel) { panel = buildPanel(); }
    if (panel.parentElement !== host) host.appendChild(panel);
    panelLine = el; activeLine = el; replyTo = null; confirmRemove = null; showResolved = false;
    panel.querySelector('.gcm-input').value = '';
    renderPanel(true);
    layout();
    placePanel();
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', escapeAnywhere, true);
    if (opts.focus !== false) requestAnimationFrame(() => {
      const ta = panel?.querySelector('.gcm-head .gcm-input');
      if (!ta) return;
      try { ta.focus({ preventScroll: true }); } catch (_) { ta.focus(); }
      // Que el panel quede a la vista, también por encima de la barra Script / Node / Paint del teléfono.
      const r = panel.getBoundingClientRect(), vh = window.visualViewport?.height || window.innerHeight;
      if (r.bottom > vh - 90 || r.top < 60) panel.scrollIntoView({ block: 'center' });
    });
  }
  function closePanel(returnFocus) {
    const line = panelLine;
    document.removeEventListener('pointerdown', outside, true);
    document.removeEventListener('keydown', escapeAnywhere, true);
    if (panel) panel.remove();
    panelLine = null; replyTo = null; confirmRemove = null;
    scheduleLayout();
    if (returnFocus && line && line.isConnected && !window.matchMedia?.('(pointer: coarse)').matches) {
      const s = scriptEl();
      try {
        s.focus({ preventScroll: true });
        const range = document.createRange(); range.selectNodeContents(line); range.collapse(false);
        const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(range);
      } catch (_) {}
    }
  }
  // Escape cierra el panel aunque el cursor todavía no esté en el cuadro (una respuesta abierta se cierra primero).
  function escapeAnywhere(e) {
    if (e.key !== 'Escape' || !panel) return;
    e.preventDefault(); e.stopPropagation();
    if (replyTo && e.target?.classList?.contains('gcm-reply-input')) { replyTo = null; renderPanel(); return; }
    closePanel(true);
  }
  function outside(e) {
    if (!panel) return;
    if (panel.contains(e.target)) return;
    if (e.target.closest?.('.gcm-bubble')) return;
    closePanel(false);
  }

  /* ---------- Arranque ---------- */
  function trackActive() {
    const sel = window.getSelection?.();
    if (!sel || !sel.rangeCount) return;
    const line = lineOf(sel.anchorNode);
    if (line && line !== activeLine) { activeLine = line; scheduleLayout(); }
  }
  function install() {
    const script = scriptEl(), paper = $('paper');
    if (!script || !paper) return;
    ensureLayer();
    // Al escribir, el botón de la línea no cambia de sitio: basta con repasarlo en la pausa.
    let typing = 0;
    script.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(scheduleLayout, 180); });
    document.addEventListener('selectionchange', trackActive);
    new MutationObserver(scheduleLayout).observe(script, { childList: true });
    if (window.ResizeObserver) new ResizeObserver(scheduleLayout).observe(paper);
    window.addEventListener('resize', scheduleLayout);
    window.addEventListener('guionero-script-rendered', scheduleLayout);
    window.addEventListener('guionero-project-activated', scheduleLayout);
    document.fonts?.ready?.then(scheduleLayout).catch(() => {});
    // Ctrl+Alt+M (o ⌘+Alt+M): comentar la línea donde está el cursor.
    // Se escucha antes que el editor, que maneja sus propios atajos con Ctrl.
    document.addEventListener('keydown', e => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && !e.shiftKey && (e.code === 'KeyM' || e.key === 'm' || e.key === 'M')) {
        const line = lineOf(window.getSelection?.()?.anchorNode) || activeLine;
        if (line) { e.preventDefault(); e.stopPropagation(); openPanel(line); }
      }
    }, true);
    scheduleLayout();
  }

  window.GuioneroComments = Object.freeze({
    exportState,
    importState,
    open: index => { const el = lineEls()[index]; if (el) openPanel(el); return !!el; },
    close: () => closePanel(false),
    add: (index, text) => addComment(lineEls()[index], text),
    count: () => threads.reduce((n, t) => n + t.comments.filter(c => !c.resolvedAt).length, 0),
    linesWithComments: () => { reattach(); const els = lineEls(); return threads.filter(t => t.el).map(t => els.indexOf(t.el)).sort((a, b) => a - b); },
    core
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();
