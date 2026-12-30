/* Guionero · Fountain (.fountain): el texto que abren Final Draft, Highland, Fade In, WriterDuet y otros programas de guion.
 *
 * toFountain(título, líneas) escribe el archivo y fromFountain(texto) lo lee. Lo que otro programa podría confundir
 * va con su marca de Fountain (., !, @, >), y así vuelve igual. Los dibujos y Node no van aquí: para eso está el
 * archivo de Guionero. Funciona también en Node (module.exports) para probarlo sin navegador.
 */
(root => {
  'use strict';
  const up = s => s.toLocaleUpperCase('es');
  const HEADING = /^(?:INT|EXT|EST|INT\.?\/EXT|EXT\.?\/INT|I\/E)[. ]/i;
  const clean = s => String(s ?? '').replace(/\u00a0/g, ' ').replace(/[\u200b\ufeff\r]/g, '').trim();
  const isCaps = s => /\p{L}/u.test(s) && s === up(s);

  function toFountain(title, blocks) {
    const out = [];
    let last = '';
    const list = (blocks || []).map(b => ({ type: b.type, text: clean(b.text) })).filter(b => b.text);
    for (const [i, { type, text }] of list.entries()) {
      const speaking = /^(?:CHARACTER|PARENTHETICAL|DIALOGUE)$/.test(last);
      let line, together = false;
      if (type === 'SCENE') line = HEADING.test(text) ? up(text) : '.' + up(text);
      else if (type === 'CHARACTER') line = (/^\p{L}/u.test(text) && !HEADING.test(text) && !/:$/.test(text) && /^(?:DIALOGUE|PARENTHETICAL)$/.test(list[i + 1]?.type) ? '' : '@') + up(text);
      else if (type === 'PARENTHETICAL' && speaking) { line = /^\(.*\)$/s.test(text) ? text : '(' + text + ')'; together = true; }
      else if (type === 'DIALOGUE' && speaking) { line = text; together = true; }
      else if (type === 'TRANSITION') line = '> ' + up(text);
      else if (type === 'INTRO') line = '> ' + text + ' <';
      else line = text.split('\n').map(l => isCaps(l) || /^[.!@>~=#(]/.test(l) || HEADING.test(l) || /:$/.test(l) ? '!' + l : l).join('\n');
      // Una línea en blanco cierra el diálogo: dentro de él va con dos espacios.
      if (together) line = line.split('\n').map(l => l.trim() ? l : '  ').join('\n');
      out.push((out.length && !together ? '\n' : '') + line);
      last = together || type === 'CHARACTER' ? type : 'OTHER';
    }
    return 'Title: ' + (clean(title).replace(/\n+/g, ' ') || 'Guion') + '\n\n' + out.join('\n') + '\n';
  }

  function fromFountain(source) {
    let text = String(source ?? '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
    let title = '';
    const page = /^(?:[A-Za-zÁÉÍÓÚáéíóúñÑ ]{2,30}:.*(?:\n[ \t]+\S.*)*\n)+(?=\s*\n|$)/.exec(text);
    if (page && /^(?:title|credit|author|authors|source|draft date|contact|copyright|notes)\s*:/im.test(page[0])) {
      title = clean((/^title\s*:\s*(.*(?:\n[ \t]+\S.*)*)/im.exec(page[0]) || [])[1] || '').replace(/\s*\n\s*/g, ' ').replace(/[*_]/g, '');
      text = text.slice(page[0].length);
    }
    const plain = s => s.replace(/\[\[[\s\S]*?\]\]/g, '').replace(/(\*{1,3}|_)(\S(?:.*?\S)?)\1/g, '$2').trim();
    const lines = text.split('\n'), blocks = [];
    const add = (type, value) => { const t = plain(value); if (t) blocks.push({ type, text: t }); };
    let talking = false;
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i], t = raw.trim(), before = i === 0 || !lines[i - 1].trim(), next = (lines[i + 1] || '').trim();
      if (!t) { if (raw.length < 2) talking = false; continue; }
      if (/^={3,}$/.test(t) || /^=(?!=)/.test(t) || /^#{1,6}\s/.test(t)) { talking = false; continue; } // Salto de página, sinopsis y secciones: notas del autor.
      if (talking) { add(/^\(.*\)$/.test(t) ? 'PARENTHETICAL' : 'DIALOGUE', t); continue; }
      if (/^\.(?!\.)/.test(t)) add('SCENE', t.slice(1).replace(/\s*#[^#]+#$/, ''));
      else if (t[0] === '!') add('ACTION', t.slice(1));
      else if (t[0] === '@') { add('CHARACTER', t.slice(1).replace(/\s*\^$/, '')); talking = true; }
      else if (/^>.*<$/.test(t)) add('INTRO', t.slice(1, -1));
      else if (t[0] === '>') add('TRANSITION', t.slice(1));
      else if (before && HEADING.test(t)) add('SCENE', t.replace(/\s*#[^#]+#$/, ''));
      else if (before && !next && isCaps(t) && /(?:\bTO| A):$/.test(t)) add('TRANSITION', t);
      else if (before && next && isCaps(t.replace(/\s*\([^)]*\)/g, '').replace(/\^$/, ''))) { add('CHARACTER', t.replace(/\s*\^$/, '')); talking = true; }
      else add('ACTION', t.replace(/^~/, ''));
    }
    return { title, blocks };
  }

  const api = { toFountain, fromFountain };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GuioneroFountain = api;
})(typeof window !== 'undefined' ? window : null);
