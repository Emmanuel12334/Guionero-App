/*
 * Guionero: ordenar guiones pegados.
 *
 * Cuando se pega un guion copiado de un chat (Claude, ChatGPT, Gemini…) llega como
 * texto plano, Markdown o HTML. Este módulo reconoce cada parte y la convierte en
 * líneas de Guionero: SCENE, ACTION, CHARACTER, PARENTHETICAL, DIALOGUE,
 * TRANSITION e INTRO.
 *
 * Solo se ordena lo que de verdad parece un guion (ver looksLikeScript). Si no,
 * parse() devuelve null y el editor pega el texto como siempre.
 *
 * Funciona en el navegador (window.GuioneroScriptPaste) y en Node (module.exports),
 * para poder probar el reconocimiento sin navegador.
 */
(function (root) {
  'use strict';

  const L = '\\p{L}';
  const UPPER_LOCALE = 'es';

  // Extensiones que forman parte del nombre: ANA (V.O.), PEDRO (CONT'D)…
  const EXTENSION = /^(?:V\.?\s?O\.?|O\.?\s?S\.?|O\.?\s?C\.?|OFF|EN OFF|VOZ EN OFF|VOZ|CONT['’]?D|CONT\.?|CONTINÚA|CONTINUA|CONTINUED|PRE-?LAP|FILTERED|FILTRADA|AL TEL[ÉE]FONO|POR TEL[ÉE]FONO|TEL[ÉE]FONO|ON THE PHONE|ON SCREEN|EN PANTALLA|SUBTITLED|SUBTITULADO|EN LA RADIO|RADIO|TV)$/i;

  // Etiquetas que van con dos puntos pero no son personajes.
  const LABELS = new Set([
    'TÍTULO', 'TITULO', 'TITLE', 'SUBTÍTULO', 'SUBTITULO', 'LOGLINE', 'SINOPSIS', 'SYNOPSIS', 'RESUMEN', 'SUMMARY',
    'NOTA', 'NOTAS', 'NOTE', 'NOTES', 'PERSONAJES', 'CHARACTERS', 'REPARTO', 'CAST', 'ELENCO', 'GÉNERO', 'GENERO',
    'GENRE', 'DURACIÓN', 'DURACION', 'DURATION', 'TONO', 'TONE', 'FORMATO', 'FORMAT', 'ESTILO', 'STYLE', 'OBJETIVO',
    'GOAL', 'PÚBLICO', 'PUBLICO', 'AUDIENCIA', 'AUDIENCE', 'TEMA', 'THEME', 'LOCACIÓN', 'LOCACION', 'LOCACIONES',
    'LOCATION', 'LOCATIONS', 'ESCENARIO', 'ESCENARIOS', 'SETTING', 'AMBIENTACIÓN', 'AMBIENTACION', 'IDEA', 'PREMISA',
    'PREMISE', 'CONCEPTO', 'CONCEPT', 'AUTOR', 'AUTHOR', 'ESCRITO POR', 'WRITTEN BY', 'VERSIÓN', 'VERSION', 'FECHA',
    'DATE', 'PLATAFORMA', 'PLATFORM', 'MÚSICA', 'MUSICA', 'MUSIC', 'SONIDO', 'SOUND', 'CÁMARA', 'CAMARA', 'CAMERA',
    'PLANO', 'SHOT', 'VISUAL', 'VISUALES', 'TEXTO EN PANTALLA', 'ON-SCREEN TEXT', 'B-ROLL', 'CTA', 'LLAMADO A LA ACCIÓN',
    'HOOK', 'GANCHO', 'INTRO', 'INTRODUCCIÓN', 'INTRODUCCION', 'CIERRE', 'OUTRO', 'CONCLUSIÓN', 'CONCLUSION',
    'ESCENA', 'SCENE', 'ACTO', 'ACT', 'EPISODIO', 'EPISODE', 'CAPÍTULO', 'CAPITULO', 'CHAPTER', 'PARTE', 'PART',
    'IMPORTANTE', 'IMPORTANT', 'TIP', 'CONSEJO', 'EJEMPLO', 'EXAMPLE', 'P.D', 'PD', 'PS', 'URL', 'LINK', 'ENLACE',
    'HTTP', 'HTTPS', 'PASO', 'STEP'
  ]);
  const TITLE_LABELS = new Set(['TÍTULO', 'TITULO', 'TITLE', 'SUBTÍTULO', 'SUBTITULO']);
  // Secciones de un guion de video: [INTRO], **GANCHO**, ## Cierre…
  const SECTIONS = new Set(['INTRO', 'INTRODUCCIÓN', 'INTRODUCCION', 'HOOK', 'GANCHO', 'OUTRO', 'CIERRE', 'CTA',
    'DESARROLLO', 'CONCLUSIÓN', 'CONCLUSION', 'LLAMADO A LA ACCIÓN', 'CALL TO ACTION', 'PRÓLOGO', 'PROLOGO', 'PROLOGUE',
    'EPÍLOGO', 'EPILOGO', 'EPILOGUE', 'CUERPO', 'BODY']);
  const LIST_LABELS = new Set(['PERSONAJES', 'CHARACTERS', 'REPARTO', 'CAST', 'ELENCO', 'LOCACIONES', 'LOCATIONS', 'ESCENARIOS']);

  // Palabras en mayúsculas que suelen ir solas en una línea y no son personajes.
  const NOT_NAMES = new Set([
    'SILENCIO', 'SILENCE', 'NEGRO', 'BLACK', 'PAUSA', 'PAUSE', 'MONTAJE', 'MONTAGE', 'FLASHBACK', 'FIN DEL FLASHBACK',
    'END FLASHBACK', 'INSERTO', 'INSERT', 'SUPER', 'SUPERPOSICIÓN', 'CRÉDITOS', 'CREDITOS', 'CREDITS', 'CORTE',
    'BOOM', 'CONTINUARÁ', 'CONTINUARA', 'TO BE CONTINUED', 'PRESENTE', 'PRESENT', 'DÍA', 'DIA', 'NOCHE', 'DAY', 'NIGHT',
    'SERIES OF SHOTS', 'SERIE DE PLANOS', 'MÁS TARDE', 'MAS TARDE', 'LATER', 'CONTINUOUS', 'CONTINUO'
  ]);

  // INT./EXT. con punto en cualquier caso; sin punto, solo en mayúsculas ("Interior oscuro" es una acción).
  const SCENE_PREFIX_DOT = /^(?:INT\.?\s*\/\s*EXT|EXT\.?\s*\/\s*INT|INT|EXT|EST|I\/E|E\/I)\.\s*\S/i;
  const SCENE_PREFIX_UP = /^(?:INT\s*\/\s*EXT|EXT\s*\/\s*INT|I\/E|E\/I|INT|EXT|EST|INTERIOR|EXTERIOR)(?:\s*[-–—:.]|\s)\s*\S/;
  const SCENE_PREFIX_WORD = /^(?:interior|exterior)\s*[-–—.:]\s*\S/i;
  const SCENE_PREFIX = { test: s => SCENE_PREFIX_DOT.test(s) || SCENE_PREFIX_UP.test(s) || SCENE_PREFIX_WORD.test(s) };
  const SCENE_NUMBER = /^(?:ESCENA|SCENE|ESC\.?|SECUENCIA|SEQUENCE|SEC\.?)\s*(?:#|N[º°o]\.?\s*)?\d+[A-Z]?\b\s*(?:[:.\-–—)]\s*)?(.*)$/i;
  const SCENE_BARE_WORD = /^(?:ESCENA|SCENE)\s*[:.\-–—]\s*(.+)$/i;
  const TRANSITION_WORDS = /^(?:CORTE\s+A(?:\s+NEGRO)?|CORTA\s+A|CORTE\s+DIRECTO(?:\s+A)?|CORTE|CUT\s+TO(?:\s+BLACK)?|SMASH\s+CUT(?:\s+TO)?|MATCH\s+CUT(?:\s+TO)?|JUMP\s+CUT(?:\s+TO)?|HARD\s+CUT(?:\s+TO)?|FUNDIDO\s+(?:A|EN|DE\s+ENTRADA|DE\s+SALIDA|A\s+NEGRO|A\s+BLANCO|DESDE\s+NEGRO)(?:\s+\S+)?|FUNDE\s+A(?:\s+NEGRO)?|FADE\s+(?:IN|OUT|TO(?:\s+BLACK|\s+WHITE)?)|DISSOLVE\s+TO|DISUELVE\s+A|DISOLVENCIA(?:\s+A)?|ENCADENADO(?:\s+A)?|TRANSICI[ÓO]N(?:\s+A)?|TRANSITION(?:\s+TO)?|WIPE\s+TO|BARRIDO(?:\s+A)?|IRIS\s+(?:IN|OUT)|BACK\s+TO|DE\s+VUELTA\s+A|VOLVEMOS\s+A|FIN|THE\s+END|FIN\s+DEL\s+VIDEO|FIN\s+DEL\s+V[ÍI]DEO)\b[^a-z]*$/i;

  function upper(s) { return String(s).toLocaleUpperCase(UPPER_LOCALE); }
  function hasLetter(s) { return new RegExp(L, 'u').test(s); }
  function isUpperText(s) { return hasLetter(s) && s === upper(s); }

  function normalizeInput(text) {
    return String(text == null ? '' : text)
      .replace(/\r\n?/g, '\n')
      .replace(/[\u00a0\u2007\u202f]/g, ' ')
      .replace(/[\u200b\u200c\u200d\u2060\ufeff]/g, '')
      .replace(/\t/g, '    ');
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  // Quita las marcas de Markdown en línea y deja el texto limpio.
  function stripInline(s) {
    return String(s)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\((?:[^)\s]+)(?:\s+"[^"]*")?\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '$1')
      .replace(/\*\*([^*]*)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/~~([^~]+)~~/g, '$1')
      .replace(/(^|[^\w*])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1$2')
      .replace(/(^|[^\w])_(?!\s)([^_]+?)_(?![\w])/g, '$1$2')
      .replace(/\*\*/g, '')
      .replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // Convierte el Markdown en línea que queda dentro de un diálogo o acción en HTML
  // permitido por Guionero (negrita, cursiva, subrayado). Devuelve '' si no hay formato.
  function inlineHtml(s) {
    const source = String(s).trim();
    if (!/[*_~`]/.test(source)) return '';
    let out = escapeHtml(source)
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]+)\]\((?:[^)\s]+)\)/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/__([^_]+)__/g, '<strong>$1</strong>')
      .replace(/~~([^~]+)~~/g, '<s>$1</s>')
      .replace(/(^|[^\w*])\*(?!\s)([^*]+?)\*(?!\w)/g, '$1<em>$2</em>')
      .replace(/(^|[^\w])_(?!\s)([^_]+?)_(?![\w])/g, '$1<em>$2</em>')
      .replace(/\*\*/g, '')
      .replace(/\\([\\`*_{}\[\]()#+\-.!>~|])/g, '$1');
    if (!/<(strong|em|s)>/.test(out)) return '';
    return out.replace(/\s+/g, ' ');
  }

  function unquote(s) {
    const m = /^(["“«„'‘])([\s\S]+)(["”»“'’])$/.exec(s);
    if (!m) return s;
    const pairs = { '"': '"', '“': '”', '«': '»', '„': '“', "'": "'", '‘': '’' };
    if (pairs[m[1]] !== m[3] && !(m[1] === '"' && m[3] === '”') && !(m[1] === '“' && m[3] === '"')) return s;
    if (/["“”«»]/.test(m[2])) return s;
    return m[2].trim();
  }

  // Lee una línea en bruto y separa la marca de Markdown de bloque del texto.
  function readLine(raw) {
    let s = raw.replace(/\s+$/g, '');
    const info = { raw, blank: false, fence: false, rule: false, heading: false, bullet: false, quote: false };
    let t = s.trim();
    if (!t) { info.blank = true; return info; }
    if (/^(```|~~~)/.test(t)) { info.fence = true; return info; }
    if (/^(?:[-*_=]\s*){3,}$/.test(t)) { info.rule = true; info.blank = true; return info; }
    while (/^>\s?/.test(t)) { t = t.replace(/^>\s?/, ''); info.quote = true; }
    const h = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(t);
    if (h) { info.heading = true; t = h[1]; }
    const b = /^(?:[-+•●▪◦]|\*(?=\s))\s+(.*)$/.exec(t);
    if (b) { info.bullet = true; t = b[1]; }
    info.md = t.trim();
    if (!info.md) { info.blank = true; return info; }
    info.plain = stripInline(info.md);
    if (!info.plain) { info.blank = true; return info; }
    info.wholeBold = /^(\*\*|__)(?:(?!\1).)+\1\s*:?$/.test(info.md) || /^(\*\*\*)(?:(?!\*\*\*).)+\*\*\*\s*:?$/.test(info.md);
    info.wholeItalic = !info.wholeBold && (/^\*(?!\*)[^*]+\*[.:]?$/.test(info.md) || /^_(?!_)[^_]+_[.:]?$/.test(info.md));
    info.bracket = /^\[[^\]]+\]$/.test(info.plain) || /^\[[^\]]+\]$/.test(info.md.replace(/^[*_]+|[*_]+$/g, ''));
    info.paren = /^\(.*\)$/.test(info.plain);
    return info;
  }

  function sceneText(plain) {
    if (SCENE_PREFIX.test(plain)) return { text: plain, numbered: false, bare: false };
    const n = SCENE_NUMBER.exec(plain);
    if (n) return { text: plain, numbered: true, bare: !n[1].trim(), rest: n[1].trim() };
    return null;
  }

  function isTransition(plain) {
    const t = plain.replace(/^[\[(]|[\])]$/g, '').trim();
    if (TRANSITION_WORDS.test(t)) return true;
    // Cualquier línea corta en mayúsculas que termina en "TO:" o " A:" (CUT TO:, CORTE A:).
    return isUpperText(t) && t.length <= 40 && /(?:\bTO|\sA)\s*:$/.test(t) && !/^(?:INT|EXT)\b/.test(t);
  }

  // Comprueba si un texto puede ser el nombre de un personaje y lo separa de su acotación.
  function parseName(rawName) {
    let s = stripInline(rawName).replace(/\s*:\s*$/, '').trim();
    if (!s || s.length > 48) return null;
    let paren = '';
    const m = /^(.*?)\s*\(([^()]*)\)\s*$/.exec(s);
    if (m && m[1].trim()) { s = m[1].trim(); paren = m[2].trim(); }
    s = s.replace(/\s*:\s*$/, '').trim();
    if (!s || s.length > 32) return null;
    if (!hasLetter(s)) return null;
    if (!/^[\p{L}0-9@]/u.test(s)) return null;
    if (/[!?¿¡,;"“”«»…]/.test(s)) return null;
    if (/\.$/.test(s) && !/\b(?:SR|SRA|SRTA|DR|DRA|LIC|ING|PROF|MR|MRS|MS|ST)\.$/i.test(s)) return null;
    const words = s.split(/\s+/);
    if (words.length > 4) return null;
    s = s.replace(/^@/, '');
    const key = upper(s);
    if (LABELS.has(key) || NOT_NAMES.has(key)) return null;
    if (SCENE_PREFIX.test(s) || SCENE_NUMBER.test(s) || isTransition(s)) return null;
    let name = s;
    if (paren && EXTENSION.test(paren.replace(/\s+/g, ' '))) { name = s + ' (' + paren + ')'; paren = ''; }
    // Un nombre que no está en mayúsculas debe parecer un nombre propio: "Ana", "Don Pedro", "Mamá de Ana".
    const titleCase = words.every(w => /^[\p{Lu}0-9]/u.test(w) || /^(?:de|del|la|las|el|los|y|e|of|the|and|von|van|da|do|dos)$/i.test(w)) &&
      /^[\p{Lu}0-9]/u.test(words[0]) && !/['’]s\b/i.test(s);
    return { name, key, paren, upper: isUpperText(s), titleCase };
  }

  // "ANA: Hola", "**ANA:** Hola", "**Ana** (nerviosa): Hola", "ANA (V.O.): Hola".
  function colonCue(info) {
    const md = info.md;
    let nameRaw = null, rest = null, bold = false;
    let m = /^(\*\*|__)([^*_]{1,60}?)\1\s*(\([^()]*\))?\s*:\s*(.*)$/.exec(md) ||
            /^(\*\*|__)([^*_]{1,60}?:)\1\s*(\([^()]*\))?\s*(.*)$/.exec(md) ||
            /^(\*\*|__)([^*_]{1,60}?\([^()]*\)\s*:?)\1\s*:?\s*(\([^()]*\))?\s*(.*)$/.exec(md);
    if (m) { nameRaw = m[2] + (m[3] ? ' ' + m[3] : ''); rest = m[4]; bold = true; }
    if (!m) {
      m = /^([^:*_\[\](){}]{1,40}?(?:\s*\([^()]*\))?)\s*:\s+(.+)$/.exec(md) || /^([^:*_\[\](){}]{1,40}?(?:\s*\([^()]*\))?)\s*:\s*$/.exec(md);
      if (m) { nameRaw = m[1]; rest = m[2] || ''; }
    }
    if (nameRaw == null) return null;
    const name = parseName(nameRaw);
    if (!name) return null;
    if (!name.upper && !bold && !name.titleCase) return null;
    if (/^\/\//.test(rest)) return null; // URL
    let dialogue = (rest || '').trim();
    let paren = name.paren;
    // Acotación al principio del diálogo: "ANA: (nerviosa) Hola" o "ANA: *(nerviosa)* Hola".
    const p = /^(?:[*_]{1,2})?(\([^()]+\)|\[[^\]]+\])(?:[*_]{1,2})?\s*(.*)$/.exec(dialogue);
    if (p) {
      const inner = p[1].slice(1, -1).trim();
      if (!paren) paren = inner; else paren = paren + ', ' + inner;
      dialogue = p[2].trim();
    } else {
      const it = /^(?:\*|_)(?!\*)([^*_]{1,60})(?:\*|_)\s+(.+)$/.exec(dialogue);
      if (it && it[1].split(/\s+/).length <= 6) { paren = paren ? paren + ', ' + it[1].trim() : it[1].trim(); dialogue = it[2].trim(); }
    }
    return {
      name: name.name, key: name.key, paren, dialogue,
      strong: name.upper || bold, emptyRest: !dialogue
    };
  }

  // Nombre solo en su línea: "ANA", "**ANA**", "ANA (V.O.)", "**Ana**", "Ana:".
  function ownLineCue(info) {
    if (info.bullet || info.bracket || info.wholeItalic) return null;
    const plain = info.plain;
    if (/:\s*\S/.test(plain)) return null;
    if (info.paren) return null;
    const name = parseName(plain);
    if (!name) return null;
    const endsColon = /:\s*$/.test(plain);
    const strong = name.upper || info.wholeBold;
    if (!strong && !(endsColon && name.titleCase)) return null;
    return { name: name.name, key: name.key, paren: name.paren, strong };
  }

  function block(type, text, html) {
    const out = { type, text: String(text).trim() };
    if (html) out.html = html;
    return out;
  }

  function parenthetical(text) {
    let t = text.trim().replace(/^\[|\]$/g, '').replace(/^\(|\)$/g, '').trim();
    return '(' + t + ')';
  }

  function actionBlock(info) {
    let md = info.md;
    // Acciones que la IA marca en cursiva o entre corchetes: se quita el envoltorio.
    if (info.wholeItalic) md = md.replace(/^[*_]/, '').replace(/[*_]([.:]?)$/, '$1');
    let plain = stripInline(md);
    if (info.bracket) plain = plain.replace(/^\[\s*|\s*\]$/g, '');
    else if (info.paren && !/\(.*\)./.test(plain.slice(0, -1).slice(1) + '.') ) plain = plain.slice(1, -1).trim();
    if (info.bullet) return block('ACTION', '• ' + plain, '');
    const html = info.bracket ? '' : inlineHtml(md);
    return block('ACTION', plain, html && stripInline(md) === plain ? html : '');
  }

  function classify(text, allowWeak) {
    const lines = normalizeInput(text).split('\n').map(readLine).filter(l => !l.fence);
    const out = [];
    const stats = { lines: 0, scenes: 0, transitions: 0, strongCues: 0, weakCues: 0, dialogues: 0, names: new Set() };
    let awaiting = false, inDialogue = false, blankSince = false, listMode = false, seenScene = false;

    const nextContent = i => { for (let j = i + 1; j < lines.length; j++) if (!lines[j].blank) return { line: lines[j], gap: j > i + 1 }; return null; };
    const isStructural = info => !!(info && !info.blank && !info.bullet && (sceneText(info.plain) || isTransition(info.plain) || colonCue(info) || ownLineCue(info)));

    const pushCue = (cue) => {
      out.push(block('CHARACTER', cue.name));
      if (cue.strong) stats.strongCues++; else stats.weakCues++;
      stats.names.add(upper(cue.name));
    };

    for (let i = 0; i < lines.length; i++) {
      const info = lines[i];
      if (info.blank) { blankSince = true; if (listMode) listMode = false; continue; }
      stats.lines++;
      const gap = blankSince; blankSince = false;
      const plain = info.plain;

      if (listMode) { out.push(actionBlock(info)); continue; }

      // Sección de un guion de video.
      if (info.bracket || info.heading || info.wholeBold) {
        const sec = upper(plain.replace(/^\[\s*|\s*\]$/g, '').replace(/\s*\([^)]*\)\s*/g, ' ').replace(/[:.\s]+$/, '').trim());
        if (SECTIONS.has(sec)) { out.push(block('INTRO', plain.replace(/^\[\s*|\s*\]$/g, '').replace(/:\s*$/, ''))); awaiting = inDialogue = false; continue; }
      }

      // Transición.
      if (!info.bullet && isTransition(plain)) {
        out.push(block('TRANSITION', plain.replace(/^[\[(]\s*|\s*[\])]$/g, '')));
        stats.transitions++; awaiting = inDialogue = false; continue;
      }

      // Encabezado de escena.
      const scene = info.bullet ? null : sceneText(plain);
      if (scene) {
        let textOut = scene.text;
        if (scene.numbered) {
          const next = nextContent(i);
          if (next && !next.line.bullet && sceneText(next.line.plain) && !sceneText(next.line.plain).numbered) {
            textOut = scene.text.replace(/\s*[:.\-–—]\s*$/, '') + ' – ' + next.line.plain;
            for (let j = i + 1; j < lines.length; j++) { if (lines[j] === next.line) { i = j; break; } }
          }
        }
        out.push(block('SCENE', textOut));
        stats.scenes++; seenScene = true; awaiting = inDialogue = false; continue;
      }
      if (!info.bullet && SCENE_BARE_WORD.test(plain) && (info.heading || info.wholeBold)) {
        out.push(block('SCENE', plain)); stats.scenes++; seenScene = true; awaiting = inDialogue = false; continue;
      }

      // Dentro de un diálogo: acotaciones y diálogo.
      if (awaiting || (inDialogue && !gap)) {
        const cueHere = !info.bullet && (colonCue(info) || ownLineCue(info));
        const cueOk = cueHere && (cueHere.strong || allowWeak) && !(ownLineCue(info) && !nextContent(i));
        if (!cueOk) {
          if (info.paren || info.bracket || (info.wholeItalic && plain.split(/\s+/).length <= 8 && awaiting)) {
            out.push(block('PARENTHETICAL', parenthetical(plain)));
            continue;
          }
          if (!info.heading) {
            const raw = info.wholeItalic ? info.md.replace(/^[*_]/, '').replace(/[*_]$/, '') : info.md;
            const textOut = unquote(stripInline(raw));
            const html = inlineHtml(raw);
            out.push(block('DIALOGUE', textOut, html && unquote(stripInline(raw)) === stripInline(raw) ? html : ''));
            stats.dialogues++; awaiting = false; inDialogue = true;
            continue;
          }
        }
      }
      awaiting = false; inDialogue = false;

      // Títulos y etiquetas.
      const label = /^([^:]{1,30}):\s*(.*)$/.exec(plain);
      if (label && LABELS.has(upper(label[1].trim()))) {
        const key = upper(label[1].trim());
        if (TITLE_LABELS.has(key) && label[2].trim()) { out.push(block('INTRO', unquote(label[2].trim()))); continue; }
        if (LIST_LABELS.has(key)) listMode = !label[2].trim();
        out.push(actionBlock(info)); continue;
      }
      if (info.heading) { out.push(block('INTRO', plain)); continue; }

      // Personaje con diálogo en la misma línea.
      if (!info.bullet) {
        const cue = colonCue(info);
        if (cue && (cue.strong || allowWeak)) {
          pushCue(cue);
          if (cue.paren) out.push(block('PARENTHETICAL', parenthetical(cue.paren)));
          if (cue.dialogue) {
            const textOut = unquote(stripInline(cue.dialogue));
            const html = inlineHtml(cue.dialogue);
            out.push(block('DIALOGUE', textOut, html && unquote(stripInline(cue.dialogue)) === stripInline(cue.dialogue) ? html : ''));
            stats.dialogues++; inDialogue = true;
          } else awaiting = true;
          continue;
        }
        // Personaje solo en su línea, con diálogo debajo.
        const own = ownLineCue(info);
        const next = nextContent(i);
        if (own && (own.strong || allowWeak) && next && !isStructuralNotCue(next.line)) {
          pushCue(own);
          if (own.paren) out.push(block('PARENTHETICAL', parenthetical(own.paren)));
          awaiting = true; continue;
        }
      }

      // Título en negrita al principio, antes de cualquier escena.
      if (!seenScene && info.wholeBold && !out.some(b => b.type !== 'INTRO' && b.type !== 'ACTION')) {
        out.push(block('INTRO', plain)); continue;
      }

      out.push(actionBlock(info));
    }

    function isStructuralNotCue(info) {
      if (!info || info.blank || info.bullet) return false;
      return !!(sceneText(info.plain) || isTransition(info.plain) || (ownLineCue(info) && !info.paren));
    }

    stats.distinctNames = stats.names.size;
    delete stats.names;
    return { blocks: out, stats };
  }

  // Decide si el texto pegado parece un guion. Pegar una frase, una lista o unas notas
  // sigue funcionando como siempre.
  function looksLikeScript(stats) {
    if (stats.lines < 3) return false;
    const cues = stats.strongCues + stats.weakCues;
    if (stats.scenes >= 1 && (cues >= 1 || stats.transitions >= 1 || stats.lines >= 4)) return true;
    if (stats.strongCues >= 2 && stats.dialogues >= 2) return true;
    if (stats.strongCues >= 1 && stats.transitions >= 1 && stats.dialogues >= 1) return true;
    if (stats.weakCues + stats.strongCues >= 3 && stats.distinctNames >= 2 && stats.dialogues >= 3 &&
        (stats.weakCues + stats.strongCues) >= stats.lines * 0.6) return true;
    return false;
  }

  function score(stats) {
    return stats.scenes * 3 + stats.strongCues * 2 + stats.weakCues + stats.transitions + stats.dialogues;
  }

  function parseText(text) {
    const strict = classify(text, false);
    if (looksLikeScript(strict.stats)) {
      const loose = classify(text, true);
      return loose.blocks.length ? loose : strict;
    }
    const loose = classify(text, true);
    if (looksLikeScript(loose.stats)) return loose;
    return null;
  }

  // HTML pegado desde un chat (Claude.ai, ChatGPT…) a Markdown sencillo,
  // para no perder la negrita de los nombres ni los encabezados.
  function htmlToMarkdown(html, DOMParserImpl) {
    const Parser = DOMParserImpl || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!Parser || !html) return '';
    let doc;
    try { doc = new Parser().parseFromString(String(html), 'text/html'); } catch (_) { return ''; }
    const BLOCK2 = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'BLOCKQUOTE', 'UL', 'OL', 'TABLE', 'HR']);
    const BLOCK1 = new Set(['DIV', 'LI', 'TR', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'DD', 'DT']);
    let out = '';
    const nl = n => { const m = /\n*$/.exec(out)[0].length; if (out && m < n) out += '\n'.repeat(n - m); };
    const isBoldStyle = el => /font-weight\s*:\s*(bold|[6-9]00)/i.test(el.getAttribute && el.getAttribute('style') || '');
    const isItalicStyle = el => /font-style\s*:\s*italic/i.test(el.getAttribute && el.getAttribute('style') || '');
    const walk = node => {
      if (node.nodeType === 3) { out += node.nodeValue.replace(/\s+/g, ' '); return; }
      if (node.nodeType !== 1) return;
      const tag = node.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'BUTTON' || tag === 'SVG' || tag === 'svg') return;
      if (tag === 'BR') { out += '\n'; return; }
      if (tag === 'HR') { nl(2); out += '---'; nl(2); return; }
      if (BLOCK2.has(tag) || BLOCK1.has(tag)) nl(BLOCK2.has(tag) ? 2 : 1);
      if (/^H[1-6]$/.test(tag)) out += '#'.repeat(Number(tag[1])) + ' ';
      if (tag === 'LI') out += '- ';
      if (tag === 'PRE') {
        out += (node.textContent || '').replace(/\r\n?/g, '\n');
        nl(2); return;
      }
      let wrap = '';
      if (tag === 'STRONG' || tag === 'B' || isBoldStyle(node)) wrap = '**';
      else if (tag === 'EM' || tag === 'I' || isItalicStyle(node)) wrap = '*';
      if (wrap && !(node.textContent || '').trim()) wrap = '';
      if (wrap) {
        const lead = /^\s*/.exec(node.textContent || '')[0] ? ' ' : '';
        const before = out.length;
        node.childNodes.forEach(walk);
        let inner = out.slice(before);
        out = out.slice(0, before);
        const trimmed = inner.trim();
        if (trimmed.includes('\n')) out += inner; // un bloque entero en negrita: no se marca
        else out += (lead && /\S$/.test(out) ? ' ' : '') + wrap + trimmed + wrap + (/\s$/.test(inner) ? ' ' : '');
      } else node.childNodes.forEach(walk);
      if (BLOCK2.has(tag) || BLOCK1.has(tag)) nl(BLOCK2.has(tag) ? 2 : 1);
    };
    walk(doc.body);
    return out.split('\n').map(line => line.replace(/^ +| +$/g, '')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // Líneas copiadas desde el propio Guionero: conservan su tipo.
  function guioneroLines(html, DOMParserImpl) {
    const Parser = DOMParserImpl || (typeof DOMParser !== 'undefined' ? DOMParser : null);
    if (!Parser || !html || !/data-type=/.test(html) || !/script-line/.test(html)) return null;
    let doc;
    try { doc = new Parser().parseFromString(String(html), 'text/html'); } catch (_) { return null; }
    const els = [...doc.querySelectorAll('.script-line[data-type]')].filter(el => !el.parentElement.closest('.script-line'));
    if (els.length < 2) return null;
    const valid = new Set(['SCENE', 'ACTION', 'CHARACTER', 'PARENTHETICAL', 'DIALOGUE', 'TRANSITION', 'INTRO']);
    return els.map(el => {
      const type = valid.has(el.dataset.type) ? el.dataset.type : 'ACTION';
      return { type, text: (el.textContent || '').replace(/\u00a0/g, ' '), html: el.innerHTML };
    });
  }

  /**
   * Analiza lo pegado. Devuelve { blocks, stats, source } o null si no parece un guion.
   * text: el texto plano del portapapeles. html: el HTML del portapapeles (opcional).
   */
  function parse(text, html, options) {
    const opts = options || {};
    const own = guioneroLines(html, opts.DOMParser);
    if (own) return { blocks: own, stats: { fromGuionero: true }, source: 'guionero' };
    const plain = parseText(text || '');
    let rich = null;
    if (html && !/\*\*|^#{1,6}\s/m.test(text || '')) {
      const md = htmlToMarkdown(html, opts.DOMParser);
      if (md) rich = parseText(md);
    }
    if (plain && rich) return score(rich.stats) > score(plain.stats) ? { ...rich, source: 'html' } : { ...plain, source: 'text' };
    if (rich) return { ...rich, source: 'html' };
    if (plain) return { ...plain, source: 'text' };
    return null;
  }

  function summary(blocks) {
    const n = t => blocks.filter(b => b.type === t).length;
    const parts = [];
    const sc = n('SCENE'), ch = n('DIALOGUE'), pe = new Set(blocks.filter(b => b.type === 'CHARACTER').map(b => upper(b.text.replace(/\s*\(.*\)$/, '')))).size;
    if (sc) parts.push(sc + (sc === 1 ? ' escena' : ' escenas'));
    if (pe) parts.push(pe + (pe === 1 ? ' personaje' : ' personajes'));
    if (ch) parts.push(ch + (ch === 1 ? ' diálogo' : ' diálogos'));
    return parts.join(', ');
  }

  const api = { parse, parseText, htmlToMarkdown, summary, looksLikeScript, _classify: classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.GuioneroScriptPaste = api;
})(typeof window !== 'undefined' ? window : null);
