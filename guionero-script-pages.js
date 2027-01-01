/* Hojas separadas en el Script (2026-12-20).
 *
 * El guion sigue siendo un solo documento editable, pero se ve repartido en hojas como en un
 * programa de guiones: cada hoja tiene margen arriba y abajo, entre una hoja y otra hay una
 * franja oscura, y ninguna línea queda cortada por el cambio de hoja.
 *
 * Cómo: después de dibujar o escribir, se mide dónde cae cada línea. Si una línea no cabe en
 * lo que queda de la hoja, se le pone un margen arriba (solo de estilo, no cambia el texto)
 * para que empiece en la hoja siguiente. Reglas de un guion:
 *   - El nombre del personaje no se queda solo al final de la hoja: baja con su diálogo.
 *   - Un encabezado de escena no se queda solo al final de la hoja: baja con lo que sigue.
 *   - Si un personaje sigue hablando en la hoja siguiente (varios párrafos de diálogo), al
 *     final de la hoja aparece (MORE) y arriba de la siguiente «NOMBRE (CONT'D)».
 * (MORE) y (CONT'D) se dibujan en una capa aparte: no entran en el texto del guion.
 *
 * Las medidas de cada hoja vienen del CSS de #paper (guionero-script-page.css):
 *   --guionero-page-gap, --guionero-page-top y --guionero-page-bottom.
 * La altura de la hoja es la del fondo del papel, como en el resto de Guionero.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const MORE = "(MORE)";
  const CONTD = "(CONT'D)";
  let running = false;
  let timer = 0;

  function pageHeight(paper) {
    const sizes = (getComputedStyle(paper).backgroundSize || '').match(/[0-9]+(?:\.[0-9]+)?px/g) || [];
    const px = sizes.length ? parseFloat(sizes[sizes.length - 1]) : 0;
    return px > 300 ? px : (window.innerWidth <= 760 ? 900 : 1122);
  }

  function cssPx(el, name, fallback) {
    const value = parseFloat(getComputedStyle(el).getPropertyValue(name));
    return Number.isFinite(value) ? value : fallback;
  }

  function lineType(el) { return el ? String(el.dataset.type || 'ACTION') : ''; }
  function text(el) { return String(el?.textContent || '').replace(/\u00a0/g, ' ').trim(); }

  function labelLayer(paper) {
    let layer = $('scriptPageLabels');
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'scriptPageLabels';
      layer.setAttribute('aria-hidden', 'true');
      paper.appendChild(layer);
    }
    return layer;
  }





  function canRun(paper, script) {
    if (!paper || !script) return false;
    if (!$('paneScript')?.classList.contains('active') && $('paneScript')) return false;
    const r = paper.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && script.getBoundingClientRect().width > 0;
  }



  // Clave de lo que decide el espacio natural antes de una línea: si cambia (otro tipo de línea,
  // otro tamaño de letra), el espacio guardado ya no vale.
  function gapKey(el, prevEl) {
    return lineType(el) + '|' + (prevEl ? (prevEl.classList.contains('script-line') ? lineType(prevEl) : 'VISUAL') : '') + '|' + getComputedStyle(el).fontSize;
  }

  function unpush(el) {
    el.style.marginTop = el.dataset.pagePushOriginal || '';
    if (!el.getAttribute('style')) el.removeAttribute('style');
    delete el.dataset.pagePush;
    delete el.dataset.pagePushOriginal;
    delete el.dataset.pageNaturalGap;
    delete el.dataset.pageNaturalKey;
  }

  /* Se mide todo una sola vez, sin tocar nada, y se calcula en números dónde caería cada línea.
     Solo se cambia el margen de las líneas cuyo cambio de hoja es distinto del que ya tienen.
     Si nada cambió, no se toca la página: así deslizar hasta el final no hace parpadear ni
     mueve la pantalla (antes se quitaban todos los márgenes para medir, el guion se acortaba un
     instante y el iPhone se quedaba con la pantalla en negro o te subía). */
  function layout() {
    const paper = $('paper'), script = $('script');
    if (running || !canRun(paper, script)) return false;
    running = true;
    const scroller = $('workspace');
    const keepScroll = scroller ? scroller.scrollTop : 0;
    const restoreScroll = () => { if (scroller && Math.abs(scroller.scrollTop - keepScroll) > 0.5) scroller.scrollTop = keepScroll; };
    try {
      const H = pageHeight(paper);
      const gapPx = cssPx(paper, '--guionero-page-gap', 0);
      const top = cssPx(paper, '--guionero-page-top', 0);
      const bottom = cssPx(paper, '--guionero-page-bottom', 0);
      const layer = labelLayer(paper);
      const blocks = [...script.children].filter(el => el.classList?.contains('script-line') || el.classList?.contains('script-visual-reference'));
      if (!(H > 300) || !blocks.length || gapPx + top + bottom >= H / 2) {
        for (const el of script.querySelectorAll(':scope > .script-line[data-page-push]')) unpush(el);
        if (layer.childElementCount) layer.replaceChildren();
        restoreScroll();
        return false;
      }
      const pr = paper.getBoundingClientRect();
      const y0 = pr.top + paper.clientTop;
      const n = blocks.length;
      const isLine = blocks.map(el => el.classList.contains('script-line'));
      // Una sola medida para toda la app; solo se repite si algo se movió.
      const seen = window.GuioneroRapido.medidas(), h = seen.heights;
      const rects = seen.tops.map((t, k) => ({ top: pr.top + t, bottom: pr.top + t + h[k] }));
      const natural = new Array(n).fill(0);
      let stale = false;
      for (let k = 0; k < n; k++) {
        const current = k ? rects[k].top - rects[k - 1].bottom : 0;
        const el = blocks[k];
        if (isLine[k] && el.dataset.pagePush) {
          const saved = parseFloat(el.dataset.pageNaturalGap);
          if (Number.isFinite(saved) && el.dataset.pageNaturalKey === gapKey(el, blocks[k - 1])) natural[k] = saved;
          else { unpush(el); stale = true; }
        } else natural[k] = current;
      }
      // Una línea cambió de tipo o de letra: se le quita el margen y se vuelve a medir enseguida.
      if (stale) { restoreScroll(); schedule(0); return false; }

      const contentBottom = band => (band + 1) * H - gapPx - bottom;
      const contentTop = band => band * H + top;
      const used = natural.slice();
      const pushed = new Array(n).fill(false);
      const tops = new Array(n), bottoms = new Array(n);
      const place = from => {
        for (let k = from; k < n; k++) {
          tops[k] = k ? bottoms[k - 1] + used[k] : rects[0].top - y0;
          bottoms[k] = tops[k] + h[k];
        }
      };
      place(0);
      const bandOf = k => Math.max(0, Math.floor(tops[k] / H));
      const onPage = (k, band) => k >= 0 && bandOf(k) === band;
      const atPageTop = (k, band) => band > 0 && tops[k] <= contentTop(band) + 1;
      const type = k => (k >= 0 && isLine[k]) ? lineType(blocks[k]) : '';
      const labels = [];

      let i = 0, guard = 0;
      while (i < n && guard++ < 20000) {
        if (!isLine[i] || !(h[i] > 0) || i === 0) { i++; continue; }
        const y = tops[i], yEnd = bottoms[i];
        const band = bandOf(i);
        let dest;
        if (band > 0 && y < contentTop(band) - 0.5) dest = band;
        else if (yEnd > contentBottom(band) + 0.5) {
          if (band > 0 && y <= contentTop(band) + 1) { i++; continue; } // más alta que una hoja entera
          dest = band + 1;
        } else { i++; continue; }
        const above = dest - 1;
        const t = type(i), pt = type(i - 1);
        let target = i, toY = contentTop(dest), split = null;
        if ((t === 'DIALOGUE' || t === 'PARENTHETICAL') && pt === 'DIALOGUE' && onPage(i - 1, above)) {
          // El personaje sigue hablando en la hoja siguiente: (MORE) y NOMBRE (CONT'D).
          let s = i - 1;
          while (s >= 0 && (type(s) === 'DIALOGUE' || type(s) === 'PARENTHETICAL')) s--;
          if (type(s) === 'CHARACTER') split = { speaker:s, last:i - 1, dest };
        } else if ((t === 'DIALOGUE' || t === 'PARENTHETICAL') && (pt === 'CHARACTER' || pt === 'PARENTHETICAL')) {
          // El nombre (y su paréntesis) bajan con el diálogo.
          let j = i - 1;
          while (j > 0 && type(j) === 'PARENTHETICAL') j--;
          if (type(j) === 'CHARACTER' && onPage(j, above) && !atPageTop(j, above)) target = j;
        } else if ((pt === 'SCENE' || pt === 'CHARACTER') && onPage(i - 1, above) && !atPageTop(i - 1, above)) {
          // La escena (o un nombre) no se queda sola al final de la hoja.
          target = i - 1;
        }
        if (!split) {
          // Una escena justo antes de lo que baja también baja.
          let k = target - 1;
          while (k > 0 && type(k) === 'SCENE' && onPage(k, above) && !atPageTop(k, above)) { target = k; k--; }
        }
        if (target <= 0) { i++; continue; }
        if (split) toY += parseFloat(getComputedStyle(blocks[split.speaker]).lineHeight) || h[i];
        used[target] = Math.max(natural[target], toY - bottoms[target - 1]);
        pushed[target] = true;
        if (split) labels.push(split);
        place(target);
        i = target + 1;
      }

      // Solo se escriben los márgenes que cambian.
      const sel = window.getSelection();
      const caretLine = sel?.rangeCount ? (sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest?.('#script > .script-line') : null;
      let caretPushed = false;
      for (let k = 0; k < n; k++) {
        if (!isLine[k]) continue;
        const el = blocks[k];
        if (pushed[k]) {
          const margin = Math.round(used[k] * 100) / 100;
          if (el.dataset.pagePush && Math.abs((parseFloat(el.style.marginTop) || 0) - margin) < 0.5) continue;
          if (!el.dataset.pagePush) el.dataset.pagePushOriginal = el.style.marginTop || '';
          el.dataset.pagePush = '1';
          el.dataset.pageNaturalGap = String(Math.round(natural[k] * 100) / 100);
          el.dataset.pageNaturalKey = gapKey(el, blocks[k - 1]);
          el.style.marginTop = margin + 'px';
          if (el === caretLine) caretPushed = true;
        } else if (el.dataset.pagePush) unpush(el);
      }

      // (MORE) y NOMBRE (CONT'D): en la columna del personaje, con su letra.
      const nodes = [];
      const keyParts = [];
      for (const lab of labels) {
        const speaker = blocks[lab.speaker], cs = getComputedStyle(speaker);
        const left = speaker.getBoundingClientRect().left - pr.left - paper.clientLeft + (parseFloat(cs.paddingLeft) || 0);
        const name = text(speaker).toLocaleUpperCase('es');
        const items = [[MORE, bottoms[lab.last], false], [/\bCONT['’]?D\b|\bCONT\.\)/i.test(name) ? name : name + ' ' + CONTD, contentTop(lab.dest), true]];
        for (const [value, y, bold] of items) {
          keyParts.push(value + '@' + Math.round(left) + ',' + Math.round(y) + '|' + cs.fontSize);
          const el = document.createElement('div');
          el.className = 'script-page-label' + (bold ? ' is-name' : '');
          el.textContent = value;
          el.style.left = Math.round(left) + 'px';
          el.style.top = Math.round(y) + 'px';
          el.style.fontFamily = cs.fontFamily;
          el.style.fontSize = cs.fontSize;
          el.style.lineHeight = cs.lineHeight;
          nodes.push(el);
        }
      }
      const labelKey = keyParts.join(';');
      if (layer.dataset.labelKey !== labelKey) { layer.replaceChildren(...nodes); layer.dataset.labelKey = labelKey; }
      trimSheetEnd();
      restoreScroll();
      window.dispatchEvent(new CustomEvent('guionero-hojas-listas')); // La lista de personajes dice en qué hojas sale cada uno.

      // Solo si la línea donde escribes pasó a la hoja siguiente, la pantalla la sigue. En el
      // teléfono lo hace guionero-mobile-crossplatform.js (encima del teclado) con este aviso.
      if (caretPushed && caretLine && document.activeElement === script) {
        if (document.body.classList.contains('guionero-mobile-device')) window.dispatchEvent(new CustomEvent('guionero-script-paginated'));
        else caretLine.scrollIntoView?.({ block:'nearest' });
      }
      return true;
    } catch (error) {
      console.error('No se pudieron separar las hojas del guion', error);
      return false;
    } finally {
      running = false;
    }
  }

  /* Dónde termina la hoja de la última línea, medido desde arriba del papel. Lo que quede más
     abajo sería un trozo de una hoja que no existe. */
  function sheetEnd() {
    const paper = $('paper'), script = $('script');
    if (!paper || !script) return null;
    let last = script.lastElementChild;
    while (last && !last.classList.contains('script-line') && !last.classList.contains('script-visual-reference')) last = last.previousElementSibling;
    const H = pageHeight(paper), gapPx = cssPx(paper, '--guionero-page-gap', 0);
    if (!last || !(H > 300)) return null;
    const lastBottom = last.getBoundingClientRect().bottom - paper.getBoundingClientRect().top - paper.clientTop;
    const band = Math.max(0, Math.floor((lastBottom - 1) / H));
    return Math.max((band + 1) * H - gapPx, lastBottom);
  }

  /* El margen de abajo del guion puede pasar unos píxeles del final de la hoja y asomar la
     siguiente: esos píxeles se quitan. Devuelve el final de la hoja. */
  function trimSheetEnd() {
    const paper = $('paper'), script = $('script'), end = sheetEnd();
    if (end === null) return null;
    const contentEnd = script.getBoundingClientRect().bottom - paper.getBoundingClientRect().top - paper.clientTop +
      (parseFloat(getComputedStyle(paper).paddingBottom) || 0);
    const trim = Math.max(0, Math.ceil(contentEnd - end)) + 'px';
    if (paper.style.getPropertyValue('--guionero-script-end-trim') !== trim) paper.style.setProperty('--guionero-script-end-trim', trim);
    return end;
  }

  function schedule(delay = 90) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; layout(); }, delay);
  }

  /* En qué hoja está cada línea (1, 2, 3…), con la misma cuenta que los números que se ven en el papel.
     null si el guion no está a la vista y no se puede medir. */
  function pagesOf(lines) {
    const paper = $('paper'), script = $('script');
    if (!canRun(paper, script)) return null;
    const H = pageHeight(paper), y0 = paper.getBoundingClientRect().top + paper.clientTop;
    const m = window.GuioneroRapido.medidas(), top = paper.getBoundingClientRect().top;
    return lines.map(el => { const k = m.at.get(el), y = k === undefined ? el.getBoundingClientRect().top : top + m.tops[k]; return Math.max(0, Math.floor((y - y0 + 1) / H)) + 1; });
  }

  window.GuioneroScriptPages = { layout, schedule, trimSheetEnd, pagesOf };

  function install() {
    const script = $('script');
    if (!script) return;
    // Una letra que no cambia el alto de su línea no mueve nada: se comprueba más tarde. Si la línea crece o hay una nueva, enseguida.
    let typed = null, typedHeight = 0, count = 0;
    script.addEventListener('input', event => {
      const node = window.getSelection()?.anchorNode, line = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('.script-line');
      const same = !!line && line === typed && line.offsetHeight === typedHeight && script.childElementCount === count && /^(insertText|insertCompositionText|deleteContent)/.test(event.inputType || '');
      typed = line || null; typedHeight = line ? line.offsetHeight : 0; count = script.childElementCount;
      schedule(same ? 320 : 60);
    });
    window.addEventListener('guionero-script-rendered', () => schedule(0));
    // En el teléfono la barra del navegador aparece y desaparece al deslizar y cambia el alto de
    // la ventana: eso no cambia las hojas. Solo se vuelve a repartir si cambia el ancho.
    let lastWidth = window.innerWidth;
    window.addEventListener('resize', () => {
      if (Math.abs(window.innerWidth - lastWidth) < 1) return;
      lastWidth = window.innerWidth;
      schedule(120);
    }, { passive:true });
    document.querySelectorAll('.studio-tab').forEach(b => b.addEventListener('click', () => schedule(30)));
    document.fonts?.ready?.then(() => schedule(0)).catch(() => {});
    window.addEventListener('beforeprint', () => { clearTimeout(timer); });
    schedule(0);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once:true });
  else install();
})();
