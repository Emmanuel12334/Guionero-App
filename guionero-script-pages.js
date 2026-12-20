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

  // Margen que se le quitó a una línea empujada, para volver a medir desde cero.
  function clearPushes(script) {
    for (const el of script.querySelectorAll(':scope > .script-line[data-page-push]')) {
      el.style.marginTop = el.dataset.pagePushOriginal || '';
      if (!el.getAttribute('style')) el.removeAttribute('style');
      delete el.dataset.pagePush;
      delete el.dataset.pagePushOriginal;
    }
  }

  function previousBlock(el) {
    let p = el.previousElementSibling;
    while (p && !(p.classList.contains('script-line') || p.classList.contains('script-visual-reference'))) p = p.previousElementSibling;
    return p;
  }

  function canRun(paper, script) {
    if (!paper || !script) return false;
    if (!$('paneScript')?.classList.contains('active') && $('paneScript')) return false;
    const r = paper.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && script.getBoundingClientRect().width > 0;
  }

  // Nombre del personaje que está hablando en la línea `index` (el más cercano hacia atrás).
  function speakerBefore(lines, index) {
    for (let i = index - 1; i >= 0; i--) {
      const t = lineType(lines[i]);
      if (t === 'CHARACTER') return lines[i];
      if (t !== 'DIALOGUE' && t !== 'PARENTHETICAL') return null;
    }
    return null;
  }

  function layout() {
    const paper = $('paper'), script = $('script');
    if (running || !canRun(paper, script)) return false;
    running = true;
    // Para medir se quitan un momento los márgenes de cambio de hoja y el guion se acorta: si
    // estabas al final, el navegador te subía y te dejaba arriba de la última hoja. Se guarda
    // dónde estabas y se vuelve ahí al terminar.
    const scroller = $('workspace');
    const keepScroll = scroller ? scroller.scrollTop : 0;
    const restoreScroll = () => { if (scroller && Math.abs(scroller.scrollTop - keepScroll) > 0.5) scroller.scrollTop = keepScroll; };
    try {
      const H = pageHeight(paper);
      const gap = cssPx(paper, '--guionero-page-gap', 0);
      const top = cssPx(paper, '--guionero-page-top', 0);
      const bottom = cssPx(paper, '--guionero-page-bottom', 0);
      clearPushes(script);
      const layer = labelLayer(paper);
      const labels = [];
      const lines = [...script.children].filter(el => el.classList?.contains('script-line'));
      if (!(H > 300) || !lines.length || gap + top + bottom >= H / 2) { layer.replaceChildren(); return false; }
      const sel = window.getSelection();
      const caretLine = sel?.rangeCount ? (sel.anchorNode?.nodeType === 1 ? sel.anchorNode : sel.anchorNode?.parentElement)?.closest?.('#script > .script-line') : null;
      let caretPushed = false;

      const origin = () => { const r = paper.getBoundingClientRect(); return r.top + paper.clientTop; };
      const contentBottom = band => (band + 1) * H - gap - bottom;
      const contentTop = band => band * H + top;
      const onPage = (el, band, y0) => { const r = el.getBoundingClientRect(); return Math.floor((r.top - y0) / H) === band; };
      const atPageTop = (el, band, y0) => el.getBoundingClientRect().top - y0 <= (band === 0 ? -Infinity : contentTop(band) + 1);

      function push(target, toY, y0) {
        const prev = previousBlock(target);
        if (!prev) return false;
        const prevBottom = prev.getBoundingClientRect().bottom - y0;
        const margin = Math.max(0, Math.round((toY - prevBottom) * 100) / 100);
        target.dataset.pagePushOriginal = target.style.marginTop || '';
        target.dataset.pagePush = '1';
        target.style.marginTop = margin + 'px';
        if (target === caretLine) caretPushed = true;
        return true;
      }

      let start = 0, guard = 0;
      outer: while (start < lines.length && guard++ < 4000) {
        const y0 = origin();
        for (let i = start; i < lines.length; i++) {
          const el = lines[i];
          const r = el.getBoundingClientRect();
          if (!(r.height > 0)) continue;
          const y = r.top - y0, yEnd = r.bottom - y0;
          const band = Math.max(0, Math.floor(y / H));
          // dest: hoja donde tiene que empezar la línea. Si empieza en el margen de arriba de una
          // hoja (por los espacios entre partes), baja al texto de esa hoja; si no cabe en lo que
          // queda de su hoja, pasa a la siguiente.
          let dest;
          if (band > 0 && y < contentTop(band) - 0.5) dest = band;
          else if (yEnd > contentBottom(band) + 0.5) {
            if (band > 0 && y <= contentTop(band) + 1) continue; // más alta que una hoja entera
            dest = band + 1;
          } else continue;
          const above = dest - 1; // hoja donde se quedaría lo anterior
          const type = lineType(el);
          const prev = lines[i - 1];
          const prevType = lineType(prev);
          let target = el, toY = contentTop(dest), split = null;
          if ((type === 'DIALOGUE' || type === 'PARENTHETICAL') && prevType === 'DIALOGUE' && prev && onPage(prev, above, y0)) {
            // El personaje sigue hablando en la hoja siguiente: (MORE) y NOMBRE (CONT'D).
            const speaker = speakerBefore(lines, i);
            if (speaker) split = { speaker, last: prev };
          } else if ((type === 'DIALOGUE' || type === 'PARENTHETICAL') && (prevType === 'CHARACTER' || prevType === 'PARENTHETICAL')) {
            // El nombre (y su paréntesis) bajan con el diálogo.
            let j = i - 1;
            while (j > 0 && lineType(lines[j]) === 'PARENTHETICAL') j--;
            if (lineType(lines[j]) === 'CHARACTER' && onPage(lines[j], above, y0) && !atPageTop(lines[j], above, y0)) target = lines[j];
          } else if ((prevType === 'SCENE' || prevType === 'CHARACTER') && prev && onPage(prev, above, y0) && !atPageTop(prev, above, y0)) {
            // La escena (o un nombre) no se queda sola al final de la hoja.
            target = prev;
          }
          if (!split) {
            // Una escena justo antes de lo que baja también baja: no se queda sola al final.
            let k = lines.indexOf(target) - 1;
            while (k >= 0 && lineType(lines[k]) === 'SCENE' && onPage(lines[k], above, y0) && !atPageTop(lines[k], above, y0)) { target = lines[k]; k--; }
          }
          if (split) toY += parseFloat(getComputedStyle(split.speaker).lineHeight) || r.height;
          if (split) {
            const lastBox = split.last.getBoundingClientRect();
            split.moreTop = lastBox.bottom - y0;
            split.contTop = contentTop(dest);
          }
          if (!push(target, toY, y0)) continue;
          if (split) labels.push(split);
          start = lines.indexOf(target) + 1;
          continue outer;
        }
        break;
      }

      // (MORE) y NOMBRE (CONT'D): en la columna del personaje, con su letra.
      const pr = paper.getBoundingClientRect();
      const nodes = [];
      for (const s of labels) {
        const cs = getComputedStyle(s.speaker), box = s.speaker.getBoundingClientRect();
        const left = box.left - pr.left - paper.clientLeft + (parseFloat(cs.paddingLeft) || 0);
        const name = text(s.speaker).toLocaleUpperCase('es');
        const make = (value, y, bold) => {
          const el = document.createElement('div');
          el.className = 'script-page-label' + (bold ? ' is-name' : '');
          el.textContent = value;
          el.style.left = Math.round(left) + 'px';
          el.style.top = Math.round(y) + 'px';
          el.style.fontFamily = cs.fontFamily;
          el.style.fontSize = cs.fontSize;
          el.style.lineHeight = cs.lineHeight;
          return el;
        };
        nodes.push(make(MORE, s.moreTop, false));
        nodes.push(make(/\bCONT['’]?D\b|\bCONT\.\)/i.test(name) ? name : name + ' ' + CONTD, s.contTop, true));
      }
      layer.replaceChildren(...nodes);
      restoreScroll();

      // En el teléfono, guionero-mobile-crossplatform.js mantiene el cursor encima del teclado
      // cuando llega guionero-script-paginated; en la computadora basta con que se vea la línea.
      if (caretPushed && caretLine && document.activeElement === script && !document.body.classList.contains('guionero-mobile-device')) {
        caretLine.scrollIntoView?.({ block:'nearest' });
      }
      window.dispatchEvent(new CustomEvent('guionero-script-paginated'));
      return true;
    } catch (error) {
      console.error('No se pudieron separar las hojas del guion', error);
      return false;
    } finally {
      restoreScroll();
      running = false;
    }
  }

  function schedule(delay = 90) {
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; layout(); }, delay);
  }

  window.GuioneroScriptPages = { layout, schedule };

  function install() {
    const script = $('script');
    if (!script) return;
    script.addEventListener('input', () => schedule(90));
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
