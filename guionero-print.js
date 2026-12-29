/* Guionero · imprimir y guardar como PDF (2026-12-27).
 *
 * En el papel sale solo el guion: hoja blanca, letra negra Courier de 12 puntos y el número de cada página arriba a
 * la derecha. Nada de la aplicación (barras, botones, pestañas) ni los colores elegidos para el Script.
 *
 * El guion se reparte aquí en hojas tamaño carta (54 líneas de 60 letras) con las reglas de siempre: el nombre no se
 * separa de su diálogo, una escena no se queda sola al final y un diálogo que sigue lleva (MORE) y (CONT'D).
 * Con esas hojas se hace:
 *   - En iPhone y iPad, un PDF de verdad que se abre en el menú de compartir (Imprimir, Guardar en Archivos…). Al
 *     imprimir la página web, Safari cortaba el texto a la derecha y añadía la dirección abajo.
 *   - En los demás, la ventana de impresión del navegador con esas mismas hojas (#guioneroPrint).
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const COLS = 60, ROWS = 54, PT = 12, CH = 7.2;             // Courier 12: 10 letras y 6 líneas por pulgada
  const PAGE_W = 612, PAGE_H = 792, LEFT = 108, TOP = 72;    // carta, en puntos: 1,5" a la izquierda y 1" arriba
  const FORMAT = { // columna, ancho y líneas en blanco antes y después (como guionero-script-page.css)
    SCENE: { col: 0, width: 60, before: 2, after: 1, upper: true },
    ACTION: { col: 0, width: 60, before: 0, after: 1 },
    CHARACTER: { col: 20, width: 38, before: 1, after: 0, upper: true },
    PARENTHETICAL: { col: 15, width: 25, before: 0, after: 0 },
    DIALOGUE: { col: 10, width: 35, before: 0, after: 1 },
    TRANSITION: { col: 0, width: 60, before: 1, after: 1, upper: true, align: 'right' },
    INTRO: { col: 0, width: 60, before: 1, after: 1, upper: true, align: 'center' }
  };
  // Guion de YouTube: lo que se dice ocupa el ancho de la hoja y lo que se ve va hacia adentro (guionero-youtube.css).
  const VIDEO = {
    ...FORMAT,
    ACTION: { col: 6, width: 50, before: 0, after: 1 },
    CHARACTER: { col: 0, width: 58, before: 1, after: 0, upper: true },
    PARENTHETICAL: { col: 0, width: 58, before: 0, after: 0 },
    DIALOGUE: { col: 0, width: 60, before: 0, after: 1 }
  };
  const PLAIN = { bold: false, italic: false, underline: false, strike: false, shade: null };

  /* ---------- texto → celdas de una letra ---------- */
  const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('es', { granularity: 'grapheme' }) : null;
  const letters = text => segmenter ? Array.from(segmenter.segment(text), s => s.segment) : Array.from(text);
  const WIDE = /\p{Extended_Pictographic}|[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\uff00-\uff60]/u;
  function cells(text, style, upper) {
    let value = String(text).normalize('NFC').replace(/[\u200b\u200c\ufeff\u00ad]/g, '').replace(/[\t\u00a0\u2000-\u200a\u202f]/g, ' ').replace(/\r/g, '');
    if (upper) value = value.toLocaleUpperCase('es');
    return letters(value).map(ch => ({ ch, w: ch.length > 1 || ch > '\u024f' ? (WIDE.test(ch) ? 2 : 1) : 1, style }));
  }
  const measure = list => list.reduce((n, c) => n + c.w, 0);
  function wrap(list, width) {
    const lines = [];
    let paragraph = [];
    const flush = () => {
      let line = [], word = [], used = 0;
      const push = () => { while (line.length && line[line.length - 1].ch === ' ') line.pop(); lines.push(line); line = []; used = 0; };
      const place = () => {
        if (!word.length) return;
        if (used + measure(word) > width && line.some(c => c.ch !== ' ')) push();
        for (const c of word) { if (used + c.w > width) push(); line.push(c); used += c.w; }
        word = [];
      };
      for (const c of paragraph) {
        if (c.ch !== ' ') { word.push(c); continue; }
        place();
        if (used < width) { line.push(c); used += 1; }
      }
      place(); push(); paragraph = [];
    };
    for (const c of list) { if (c.ch === '\n') flush(); else paragraph.push(c); }
    flush();
    return lines;
  }

  /* ---------- guion → bloques ---------- */
  function lineCells(el, upper, shading) {
    const out = [];
    const visit = (node, style) => {
      if (node.nodeType === 3) { out.push(...cells(node.nodeValue || '', style, upper)); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'BR') { out.push({ ch: '\n', w: 0, style }); return; }
      const next = { ...style };
      if (tag === 'B' || tag === 'STRONG') next.bold = true;
      if (tag === 'I' || tag === 'EM') next.italic = true;
      if (tag === 'U') next.underline = true;
      if (tag === 'S' || tag === 'DEL') next.strike = true;
      if (shading && (node.classList.contains('script-shade') || node.hasAttribute('data-script-shade'))) next.shade = pale(node.dataset.scriptShade || '#ffe58a');
      node.childNodes.forEach(child => visit(child, next));
    };
    el.childNodes.forEach(child => visit(child, PLAIN));
    while (out.length && /^\s$/.test(out[out.length - 1].ch)) out.pop();
    while (out.length && /^\s$/.test(out[0].ch)) out.shift();
    return out;
  }
  // El sombreado se ve al 34 % sobre blanco, igual que en la hoja.
  function pale(hex) {
    const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex) || [0, 'ff', 'e5', '8a'];
    return [1, 2, 3].map(i => Math.round(255 - (255 - parseInt(m[i], 16)) * .34));
  }
  function readScript({ shading = false } = {}) {
    const blocks = [];
    for (const el of $('script')?.children || []) {
      if (el.classList.contains('script-line')) {
        const type = FORMAT[el.dataset.type] ? el.dataset.type : 'ACTION', list = lineCells(el, FORMAT[type].upper, shading);
        if (list.length) blocks.push({ type, cells: list });
      } else if (el.classList.contains('script-visual-reference')) {
        const pictures = [...el.querySelectorAll('.script-visual-card img, .script-visual-card canvas')].map(node => ({ node, w: node.naturalWidth || node.width || 0, h: node.naturalHeight || node.height || 0 })).filter(p => p.w && p.h);
        for (let i = 0; i < pictures.length; i += 3) blocks.push({ type: 'IMAGES', pictures: pictures.slice(i, i + 3), columns: Math.min(3, pictures.length) });
      }
    }
    return blocks;
  }

  /* ---------- bloques → hojas ---------- */
  function paginate(blocks, format = FORMAT) {
    const rows = []; // cada fila ocupa `height` líneas
    let previousAfter = 0, speaker = null;
    blocks.forEach((block, b) => {
      if (block.type === 'IMAGES') {
        const gap = 10, cell = Math.min(216, (COLS * CH - gap * (block.columns - 1)) / block.columns);
        const sized = block.pictures.map((p, i) => { const k = Math.min(cell / p.w, 200 / p.h); return { ...p, x: i * (cell + gap), dw: p.w * k, dh: p.h * k }; });
        rows.push({ b, type: 'IMAGES', k: 0, n: 1, gap: rows.length ? Math.max(1, previousAfter) : 0, height: Math.ceil(Math.max(...sized.map(p => p.dh)) / PT), pictures: sized });
        previousAfter = 1; speaker = null; return;
      }
      const f = format[block.type], lines = wrap(block.cells, f.width);
      if (block.type === 'CHARACTER') speaker = block.cells; else if (block.type !== 'DIALOGUE' && block.type !== 'PARENTHETICAL') speaker = null;
      lines.forEach((line, k) => {
        const w = measure(line), col = f.align === 'right' ? COLS - w : f.align === 'center' ? Math.floor((COLS - w) / 2) : f.col;
        rows.push({ b, type: block.type, k, n: lines.length, gap: k || !rows.length ? 0 : Math.max(previousAfter, f.before), height: 1, col, cells: line, speaker });
      });
      previousAfter = f.after;
    });

    const speaks = row => row.type === 'DIALOGUE' || row.type === 'PARENTHETICAL';
    // ¿Puede empezar una hoja en la fila i?
    const canBreak = i => {
      const row = rows[i], prev = rows[i - 1];
      if (row.k) return (row.type === 'ACTION' || row.type === 'DIALOGUE') && row.k >= 2 && row.n - row.k >= 2;
      return !(prev.type === 'SCENE' || prev.type === 'CHARACTER' || (prev.type === 'PARENTHETICAL' && speaks(row)));
    };
    const continues = i => speaks(rows[i]) && !!rows[i].speaker && rows[i - 1].type !== 'CHARACTER' && speaks(rows[i - 1]);
    const pages = [];
    let start = 0;
    while (start < rows.length) {
      const items = [];
      let y = 0;
      if (start && continues(start)) {
        const name = rows[start].speaker, already = /\bCONT['’]?D\b|\bCONT\.\)/i.test(name.map(c => c.ch).join(''));
        const label = already ? name : [...name, ...cells(" (CONT'D)", PLAIN)];
        for (const line of wrap(label, format.CHARACTER.width)) items.push({ y: y++, col: format.CHARACTER.col, cells: line });
      }
      let i = start, at = y;
      const place = [];
      while (i < rows.length) {
        const top = at + (i === start ? 0 : rows[i].gap);
        if (top + rows[i].height > ROWS && i > start) break;
        place.push(top); at = top + rows[i].height; i++;
      }
      let stop = i;
      if (i < rows.length) {
        for (let j = i; j > start; j--) {
          if (!canBreak(j)) continue;
          if (continues(j) && place[j - 1 - start] + 1 >= ROWS) continue; // falta sitio para (MORE)
          stop = j; break;
        }
      }
      for (let j = start; j < stop; j++) items.push({ y: place[j - start], col: rows[j].col, cells: rows[j].cells, pictures: rows[j].pictures });
      if (stop < rows.length && continues(stop)) items.push({ y: place[stop - 1 - start] + 1, col: format.CHARACTER.col, cells: cells('(MORE)', PLAIN) });
      pages.push(items);
      start = stop;
    }
    return pages.length ? pages : [[]];
  }
  const pages = options => paginate(readScript(options), window.GuioneroYouTube?.active?.() ? VIDEO : FORMAT);
  const wantsShading = () => !!$('scriptShadeExport')?.checked;
  // Tramos seguidos con el mismo aspecto.
  function runs(line) {
    const out = [];
    let x = 0;
    for (const c of line) {
      const last = out[out.length - 1];
      if (last && last.style === c.style) { last.text += c.ch; last.w += c.w; last.cells.push(c); } else out.push({ style: c.style, text: c.ch, x, w: c.w, cells: [c] });
      x += c.w;
    }
    return out;
  }

  /* ---------- ventana de impresión ---------- */
  const CSS = `#guioneroPrint{display:none}
@media print{
  @page{size:letter;margin:0}
  html.guionero-print-ready,html.guionero-print-ready body{display:block!important;position:static!important;width:auto!important;min-width:0!important;height:auto!important;min-height:0!important;max-height:none!important;margin:0!important;padding:0!important;overflow:visible!important;background:#fff!important;transform:none!important}
  html.guionero-print-ready body>*:not(#guioneroPrint){display:none!important}
  html.guionero-print-ready body::before,html.guionero-print-ready body::after{content:none!important;display:none!important}
  html.guionero-print-ready #guioneroPrint{display:block!important;background:#fff;color:#000}
  #guioneroPrint .gpr-page{position:relative;box-sizing:border-box;width:612pt;height:791pt;overflow:hidden;background:#fff;break-after:page;page-break-after:always;break-inside:avoid}
  #guioneroPrint .gpr-page:last-child{break-after:auto;page-break-after:auto}
  #guioneroPrint .gpr-line,#guioneroPrint .gpr-number{position:absolute;height:12pt;white-space:pre;font:400 12pt/12pt "Courier New",Courier,monospace;letter-spacing:0;color:#000}
  #guioneroPrint .gpr-number{right:72pt;top:36pt}
  #guioneroPrint img{position:absolute;display:block}
  #guioneroPrint .gpr-shade{-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;
  function buildSheets() {
    let box = $('guioneroPrint');
    if (!box) {
      const style = document.createElement('style'); style.id = 'guioneroPrintStyle'; style.textContent = CSS; document.head.append(style);
      box = document.createElement('div'); box.id = 'guioneroPrint'; box.dataset.translationProtect = 'true'; box.setAttribute('aria-hidden', 'true');
      document.body.append(box);
    }
    const sheets = pages({ shading: wantsShading() }).map((items, i) => {
      const page = document.createElement('div'); page.className = 'gpr-page';
      const number = document.createElement('div'); number.className = 'gpr-number'; number.textContent = (i + 1) + '.'; page.append(number);
      for (const item of items) {
        const top = TOP + item.y * PT;
        for (const p of item.pictures || []) {
          const img = document.createElement('img'); img.alt = '';
          try { img.src = p.node.tagName === 'CANVAS' ? p.node.toDataURL() : p.node.currentSrc || p.node.src; } catch (_) { continue; }
          img.style.cssText = `left:${LEFT + p.x}pt;top:${top}pt;width:${p.dw}pt;height:${p.dh}pt`; page.append(img);
        }
        if (!item.cells) continue;
        const line = document.createElement('div'); line.className = 'gpr-line';
        line.style.left = LEFT + item.col * CH + 'pt'; line.style.top = top + 'pt';
        for (const run of runs(item.cells)) {
          if (run.style === PLAIN) { line.append(run.text); continue; }
          const span = document.createElement('span'), s = run.style; span.textContent = run.text;
          if (s.bold) span.style.fontWeight = '700';
          if (s.italic) span.style.fontStyle = 'italic';
          if (s.underline || s.strike) span.style.textDecoration = [s.underline && 'underline', s.strike && 'line-through'].filter(Boolean).join(' ');
          if (s.shade) { span.className = 'gpr-shade'; span.style.background = `rgb(${s.shade})`; }
          line.append(span);
        }
        page.append(line);
      }
      return page;
    });
    box.replaceChildren(...sheets);
    document.documentElement.classList.add('guionero-print-ready');
    return sheets.length;
  }
  function clearSheets() { document.documentElement.classList.remove('guionero-print-ready'); $('guioneroPrint')?.replaceChildren(); }

  /* ---------- PDF ---------- */
  const CP1252 = '\u20ac\u0081\u201a\u0192\u201e\u2026\u2020\u2021\u02c6\u2030\u0160\u2039\u0152\u008d\u017d\u008f\u0090\u2018\u2019\u201c\u201d\u2022\u2013\u2014\u02dc\u2122\u0161\u203a\u0153\u009d\u017e\u0178';
  function byteFor(ch) { // número de la letra en la fuente del PDF, o -1 si no la tiene (emojis, flechas…)
    if (ch.length !== 1) return -1;
    const code = ch.charCodeAt(0);
    if ((code >= 32 && code < 127) || (code >= 160 && code < 256)) return code;
    const at = CP1252.indexOf(ch);
    return at >= 0 && at !== 1 && at !== 13 && at !== 15 && at !== 16 && at !== 29 ? 128 + at : -1;
  }
  const num = n => String(Math.round(n * 100) / 100);
  function jpeg(source, w, h, max) {
    const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    source(g, c.width, c.height);
    return { w: c.width, h: c.height, data: atob(c.toDataURL('image/jpeg', .9).split(',')[1]) };
  }
  function buildPdf(title = '', options = { shading: wantsShading() }) {
    const objects = [], add = body => objects.push(body); // devuelve su número
    const stream = (dict, data) => add(`<<${dict}/Length ${data.length}>>\nstream\n${data}\nendstream`);
    add(''); add(''); // 1: catálogo, 2: lista de hojas
    const fonts = ['Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique'].map(name => add(`<</Type/Font/Subtype/Type1/BaseFont/${name}/Encoding/WinAnsiEncoding>>`));
    const images = [], glyphs = new Map();
    const image = picture => { const id = stream(`/Type/XObject/Subtype/Image/Width ${picture.w}/Height ${picture.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode`, picture.data); images.push(id); return id; };
    const show = (id, x, y, w, h) => `q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(y)} cm /I${id} Do Q\n`;
    // Una letra que la fuente no tiene se dibuja con la del dispositivo y entra como imagen.
    const drawn = c => {
      const key = c.ch + (c.style.bold ? 'b' : '') + (c.style.shade || '');
      if (!glyphs.has(key)) glyphs.set(key, image(jpeg((g, w, h) => {
        if (c.style.shade) { g.fillStyle = `rgb(${c.style.shade})`; g.fillRect(0, 0, w, h); }
        g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `${c.style.bold ? 700 : 400} ${h * .8}px "Courier New",Courier,monospace`; g.fillText(c.ch, w / 2, h * .78, w);
      }, CH * c.w * 6, PT * 6, 999)));
      return glyphs.get(key);
    };
    const text = (x, y, bytes, font) => `BT /F${font + 1} ${PT} Tf ${num(x)} ${num(y)} Td (${bytes.replace(/[\\()]/g, '\\$&')}) Tj ET\n`;
    const kids = pages(options).map((items, i) => {
      const number = (i + 1) + '.';
      let out = text(PAGE_W - 72 - number.length * CH, PAGE_H - 36 - 9.4, number, 0);
      for (const item of items) {
        const top = PAGE_H - TOP - item.y * PT, base = top - 9.4;
        for (const p of item.pictures || []) { try { out += show(image(jpeg((g, w, h) => g.drawImage(p.node, 0, 0, w, h), p.w, p.h, 1200)), LEFT + p.x, top - p.dh, p.dw, p.dh); } catch (_) {} }
        for (const run of runs(item.cells || [])) {
          const x = LEFT + (item.col + run.x) * CH, s = run.style, font = (s.bold ? 1 : 0) + (s.italic ? 2 : 0);
          if (s.shade) out += `${s.shade.map(v => num(v / 255)).join(' ')} rg ${num(x)} ${num(top - PT)} ${num(run.w * CH)} ${PT} re f 0 g\n`;
          let bytes = '', from = x, cx = x;
          const flush = () => { if (bytes.trim()) out += text(from, base, bytes, font); bytes = ''; };
          for (const c of run.cells) {
            const b = byteFor(c.ch);
            if (b >= 0) { if (!bytes) from = cx; bytes += String.fromCharCode(b); } else { flush(); out += show(drawn(c), cx, top - PT, CH * c.w, PT); }
            cx += c.w * CH;
          }
          flush();
          if (s.underline) out += `${num(x)} ${num(base - 1.6)} ${num(run.w * CH)} .7 re f\n`;
          if (s.strike) out += `${num(x)} ${num(base + 3)} ${num(run.w * CH)} .7 re f\n`;
        }
      }
      const content = stream('', out);
      return () => add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${PAGE_W} ${PAGE_H}]/Resources<</Font<<${fonts.map((id, n) => `/F${n + 1} ${id} 0 R`).join('')}>>/XObject<<${images.map(id => `/I${id} ${id} 0 R`).join('')}>>>>/Contents ${content} 0 R>>`);
    }).map(make => make());
    objects[0] = '<</Type/Catalog/Pages 2 0 R/Lang(es)>>';
    objects[1] = `<</Type/Pages/Count ${kids.length}/Kids[${kids.map(id => id + ' 0 R').join(' ')}]>>`;
    const hex = 'FEFF' + Array.from({ length: title.length }, (_, i) => title.charCodeAt(i).toString(16).padStart(4, '0')).join('').toUpperCase();
    const info = add(`<</Title<${hex}>/Creator(Guionero)>>`);
    let file = '%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n';
    const offsets = objects.map((body, i) => { const at = file.length; file += `${i + 1} 0 obj\n${body}\nendobj\n`; return at; });
    const xref = file.length;
    file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(at => String(at).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objects.length + 1}/Root 1 0 R/Info ${info} 0 R>>\nstartxref\n${xref}\n%%EOF`;
    const data = new Uint8Array(file.length);
    for (let i = 0; i < file.length; i++) data[i] = file.charCodeAt(i);
    return data;
  }

  /* ---------- botón PDF y Ctrl+P ---------- */
  const scriptTitle = () => $('mainTitle')?.value.trim() || 'Mi guion';
  let fromButton = false, timer = 0;
  function openDialog() { fromButton = true; try { window.print(); } finally { setTimeout(() => { fromButton = false; }, 1500); } }
  // Devuelve true si el PDF se abrió en el menú de compartir (iPhone y iPad).
  async function sharePdf() {
    if (!window.__guioneroIOSDevice || !navigator.canShare) return false;
    let file;
    try {
      const name = scriptTitle().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Guion';
      file = new File([buildPdf(scriptTitle())], name + '.pdf', { type: 'application/pdf' });
      if (!navigator.canShare({ files: [file] })) return false;
    } catch (error) { console.error('No se pudo hacer el PDF del guion', error); return false; }
    try { await navigator.share({ files: [file] }); return true; }
    catch (error) { return error?.name === 'AbortError'; } // cerrar el menú sin elegir nada no es un fallo
  }
  window.addEventListener('beforeprint', () => {
    clearTimeout(timer);
    // Con Ctrl+P desde Node o Paint se imprime lo que hay en pantalla, como antes.
    if (!fromButton && !$('paneScript')?.classList.contains('active')) { clearSheets(); return; }
    try { buildSheets(); } catch (error) { console.error('No se pudieron preparar las hojas', error); clearSheets(); }
  });
  // En el teléfono este aviso llega antes de que se dibuje la vista previa: se espera para quitar las hojas.
  window.addEventListener('afterprint', () => { clearTimeout(timer); timer = setTimeout(clearSheets, window.__guioneroMobileTouchDevice ? 60000 : 500); });
  $('script')?.addEventListener('input', () => { if ($('guioneroPrint')?.childElementCount) clearSheets(); });

  window.GuioneroPrint = Object.freeze({ pages, buildSheets, clearSheets, buildPdf, sharePdf, openDialog });
})();
