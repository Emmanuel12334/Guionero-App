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

  // ── Parentética: solo cómo se siente o cómo lo dice el personaje ──────────────
  // Lo que hace o lo que se ve ("Levantas un vaso") va en una acción antes del
  // nombre del personaje. Una acotación como "(Levantas un vaso, serio)" se parte en
  // trozos por comas, punto y coma o "y"; cada trozo se queda en el paréntesis solo
  // si dice una emoción o una forma de hablar. Las palabras originales no cambian.
  const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  // "@" = o, a, os, as (serio, seria, serios, serias).
  const FEELING_WORDS = new Set([].concat(...[
    'seri@', 'nervios@', 'ansios@', 'tranquil@', 'calmad@', 'seren@', 'relajad@', 'tens@', 'estresad@', 'agobiad@',
    'abrumad@', 'enojad@', 'enfadad@', 'molest@', 'furios@', 'rabios@', 'iracund@', 'irritad@', 'fastidiad@', 'hart@',
    'asustad@', 'aterrad@', 'aterrorizad@', 'temeros@', 'miedos@', 'sorprendid@', 'impactad@', 'asombrad@',
    'emocionad@', 'entusiasmad@', 'euforic@', 'ilusionad@', 'animad@', 'motivad@', 'preocupad@', 'confundid@', 'confus@',
    'perplej@', 'desconcertad@', 'avergonzad@', 'apenad@', 'humillad@', 'orgullos@', 'celos@', 'envidios@', 'aburrid@',
    'cansad@', 'agotad@', 'exhaust@', 'ironic@', 'sarcastic@', 'burlon', 'burlona', 'timid@', 'fri@', 'sec@', 'dudos@',
    'insegur@', 'segur@', 'decidid@', 'convencid@', 'confiad@', 'dramatic@', 'melancolic@', 'nostalgic@', 'resignad@',
    'desesperad@', 'indignad@', 'ofendid@', 'divertid@', 'picar@', 'misterios@', 'tiern@', 'cariños@', 'emotiv@',
    'conmovid@', 'dolid@', 'deprimid@', 'abatid@', 'desanimad@', 'content@', 'satisfech@', 'aliviad@', 'esperanzad@',
    'enamorad@', 'coquet@', 'altiv@', 'despectiv@', 'apatic@', 'histeric@', 'alterad@', 'exaltad@', 'agitad@', 'inquiet@',
    'incomod@', 'sospechos@', 'desconfiad@', 'curios@', 'intrigad@', 'pensativ@', 'reflexiv@', 'distraid@', 'atonit@',
    'incredul@', 'esceptic@', 'victorios@', 'derrotad@', 'arrepentid@', 'agradecid@', 'educad@', 'frustrad@',
    'decepcionad@', 'desilusionad@', 'resentid@', 'amargad@', 'cinic@', 'sincer@', 'honest@', 'contrariad@', 'triunfal',
    'feliz', 'felices', 'triste', 'tristes', 'alegre', 'alegres', 'grave', 'solemne', 'dulce', 'firme', 'suave',
    'cortante', 'tajante', 'amable', 'impaciente', 'cortes', 'formal', 'casual', 'neutral', 'cómplice', 'complice',
    'amenazante', 'desafiante', 'arrogante', 'condescendiente', 'indiferente', 'triunfante', 'culpable', 'optimista',
    'pesimista', 'entusiasta', 'valiente', 'emocional', 'suspicaz', 'seductor', 'seductora', 'jovial', 'afable',
    'serio', 'neutro', 'radiante', 'sonriente', 'nervioso', 'normal', 'impasible', 'inexpresiv@',
    // Forma de decir la línea.
    'susurrando', 'gritando', 'llorando', 'riendo', 'riendose', 'sollozando', 'tartamudeando', 'balbuceando',
    'suspirando', 'sonriendo', 'murmurando', 'titubeando', 'dudando', 'burlandose', 'bromeando', 'rogando',
    'suplicando', 'implorando', 'refunfuñando', 'refunfunando', 'gimoteando', 'canturreando', 'ironizando',
    // Inglés.
    'angry', 'sad', 'happy', 'nervous', 'scared', 'afraid', 'excited', 'serious', 'sarcastic', 'ironic', 'confused',
    'surprised', 'shocked', 'tired', 'bored', 'calm', 'worried', 'anxious', 'annoyed', 'frustrated', 'furious',
    'embarrassed', 'proud', 'jealous', 'hopeful', 'desperate', 'defeated', 'smug', 'playful', 'cold', 'warm',
    'deadpan', 'whispering', 'shouting', 'yelling', 'crying', 'laughing', 'sobbing', 'stammering', 'sighing', 'smiling',
    'muttering', 'mumbling', 'teasing', 'pleading', 'hesitant', 'irritated', 'amused', 'stunned', 'gentle', 'firm',
    'flat', 'dry', 'cheerful', 'upset', 'hurt', 'relieved', 'shy', 'tense', 'defensive', 'mocking', 'joking'
  ].map(w => {
    w = fold(w);
    return w.endsWith('@') ? ['o', 'a', 'os', 'as'].map(e => w.slice(0, -1) + e) : [w];
  })));
  // Palabras que solo matizan: "muy serio", "un poco nervioso".
  const SOFTENERS = new Set(['muy', 'algo', 'un', 'una', 'poco', 'bastante', 'medio', 'media', 'casi', 'super', 'tan',
    'demasiado', 'mas', 'menos', 'aun', 'todavia', 'ya', 'cada', 'vez', 'pero', 'aunque', 'very', 'a', 'bit', 'little',
    'slightly', 'so', 'too', 'kind', 'of', 'kinda', 'somewhat', 'more', 'less', 'still', 'but']);
  // Emociones que van con "con": "con miedo", "con rabia contenida".
  const FEELING_NOUNS = /^(?:con|with)\s+(?:(?:un|una|mucho|mucha|cierto|cierta|algo\s+de|un\s+poco\s+de|a\s+bit\s+of|some|a\s+hint\s+of)\s+)?(?:miedo|rabia|ira|furia|ironia|sarcasmo|tristeza|alegria|emocion|calma|cari[ñn]o|ternura|desprecio|asco|odio|amor|nostalgia|orgullo|verguenza|pena|dolor|angustia|ansiedad|nervios|duda|dudas|sorpresa|entusiasmo|ilusion|esperanza|desden|fastidio|impaciencia|resignacion|firmeza|seguridad|timidez|picardia|malicia|complicidad|solemnidad|dulzura|frialdad|burla|desconfianza|incredulidad|admiracion|alivio|cansancio|desgana|tension|enfado|enojo|panico|terror|rencor|celos|envidia|culpa|tristeza|seriedad|suavidad|anger|fear|sarcasm|irony|sadness|joy|relief|contempt|disgust|love|pride|shame|surprise|excitement|hope|resignation|concern|confidence|hesitation)\b(?:\s+\S+){0,2}$/;
  const FEELING_PHRASES = /^(?:en\s+voz\s+(?:baja|alta|queda|ronca|temblorosa|firme|suave)|en\s+un\s+(?:susurro|grito|hilo\s+de\s+voz)|en\s+tono\s+\S+(?:\s+\S+)?|con\s+(?:voz|tono)\s+\S+(?:\s+\S+)?|de\s+(?:mala\s+gana|buen\s+humor|mal\s+humor|broma)|a\s+gritos|entre\s+(?:dientes|lagrimas|risas|sollozos)|para\s+si(?:\s+mism[oa])?|a\s+punto\s+de\s+llorar|como\s+si\s+(?:nada|tal\s+cosa|no\s+pasara\s+nada|nada\s+pasara)|sin\s+(?:ganas|emocion|expresion\s+en\s+la\s+voz)|medio\s+en\s+broma|under\s+(?:\S+\s+)?breath|in\s+a\s+(?:whisper|rush)|to\s+(?:himself|herself|themselves))$/;

  function isFeeling(part) {
    let t = fold(part).replace(/[.!¡¿?…"“”«»*_]/g, '').replace(/\s+/g, ' ').trim();
    if (!t) return true;
    if (FEELING_PHRASES.test(t) || FEELING_NOUNS.test(t)) return true;
    const words = t.split(' ');
    if (words.length > 5) return false;
    let core = 0;
    for (const w of words) {
      if (FEELING_WORDS.has(w) || /^[a-z]{4,}mente$/.test(w) || (/^[a-z]{3,}ly$/.test(w) && !['only', 'family', 'reply', 'belly'].includes(w))) core++;
      else if (!SOFTENERS.has(w)) return false;
    }
    return core > 0;
  }

  const capitalize = s => s.charAt(0).toLocaleUpperCase(UPPER_LOCALE) + s.slice(1);
  const lowerFirst = s => (/^\p{Lu}\p{Ll}/u.test(s) ? s.charAt(0).toLocaleLowerCase(UPPER_LOCALE) + s.slice(1) : s);

  // Devuelve { action, feeling }: el texto que va como acción (o '') y lo que queda
  // en la parentética (o ''), sin paréntesis.
  function splitParenthetical(text) {
    const inner = String(text || '').trim().replace(/^[\[(]\s*|\s*[\])]$/g, '').trim();
    if (!inner) return { action: '', feeling: '' };
    if (isFeeling(inner)) return { action: '', feeling: inner };
    // Trozos con su separador: ["Levantas un vaso", ", ", "serio"].
    const pieces = inner.split(/(\s*[,;]\s*|\s+(?:y|e|and)\s+)/i);
    const parts = [];
    for (let i = 0; i < pieces.length; i += 2) {
      const t = pieces[i].trim();
      if (t) parts.push({ text: t, sep: i > 0 ? pieces[i - 1] : '', feeling: isFeeling(t) });
    }
    const join = list => list.map((p, i) => (i ? (/[,;]/.test(p.sep) ? p.sep.trim() + ' ' : p.sep) : '') + p.text).join('');
    const actions = parts.filter(p => !p.feeling);
    const feelings = parts.filter(p => p.feeling);
    let action = join(actions).replace(/[,;:]\s*$/, '').trim();
    if (action) {
      action = capitalize(action);
      if (!/[.!?…]$/.test(action)) action += '.';
    }
    const feeling = feelings.length ? lowerFirst(join(feelings).replace(/[.,;:]\s*$/, '').trim()) : '';
    return { action, feeling };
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
      // Lo que el personaje hace va antes de su nombre; en el paréntesis, solo cómo se siente.
      const sp = cue.paren ? splitParenthetical(cue.paren) : { action: '', feeling: '' };
      if (sp.action) out.push(block('ACTION', sp.action));
      out.push(block('CHARACTER', cue.name));
      if (sp.feeling) out.push(block('PARENTHETICAL', '(' + sp.feeling + ')'));
      if (cue.strong) stats.strongCues++; else stats.weakCues++;
      stats.names.add(upper(cue.name));
    };

    // Acotación en su propia línea, debajo del nombre o en medio del diálogo.
    const placeParen = (text, i) => {
      const sp = splitParenthetical(text);
      if (!sp.action) { out.push(block('PARENTHETICAL', '(' + sp.feeling + ')')); return; }
      let c = out.length - 1;
      while (c >= 0 && out[c].type === 'PARENTHETICAL') c--;
      if (c >= 0 && out[c].type === 'CHARACTER') {
        // Aún no habla: la acción va antes de su nombre.
        out.splice(c, 0, block('ACTION', sp.action));
        if (sp.feeling) out.push(block('PARENTHETICAL', '(' + sp.feeling + ')'));
        return;
      }
      // En medio de lo que dice: la acción corta el diálogo y el nombre se repite.
      let name = '';
      for (let k = out.length - 1; k >= 0; k--) if (out[k].type === 'CHARACTER') { name = out[k].text; break; }
      out.push(block('ACTION', sp.action));
      const next = nextContent(i);
      if (name && next && !next.gap && !isStructural(next.line) && !next.line.paren && !next.line.bracket) {
        out.push(block('CHARACTER', name));
        if (sp.feeling) out.push(block('PARENTHETICAL', '(' + sp.feeling + ')'));
        awaiting = true; inDialogue = false;
      } else {
        awaiting = false; inDialogue = false;
      }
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
            placeParen(plain, i);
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

  // Frases de la IA antes o después del guion ("Listo, aquí va…", "¿Quieres que…?").
  const CHATTER = /^(?:¡?claro|¡?listo|¡?perfecto|¡?genial|¡?vale|¡?ok(?:ay)?|¡?por supuesto|aqu[ií] (?:tienes|va|est[aá])|te dejo|esta es|este es|he (?:corregido|ajustado|cambiado|hecho)|¿?(?:quieres|te gustar[ií]a|necesitas|prefieres) |si quieres|si te gusta|puedo |av[ií]same|dime si|espero que|here(?:'s| is)|sure|of course|okay|let me know|want me to|would you like|i can |i've |hope this)/i;

  // Indicaciones de edición o de cámara: van como acción, no como acotación del presentador.
  const EDIT_NOTE = /^(?:corte|cortamos|zoom|efecto|sfx|fx|m[uú]sica|sonido|b-?roll|plano|c[aá]mara|transici[oó]n|pantalla|texto|gr[aá]fico|inserto|meme|clip|cut|music|sound|camera|insert|graphic|on-?screen|text)\b/i;

  // Guion de video para un presentador: el texto hablado va suelto y las indicaciones
  // van entre corchetes, paréntesis o en cursiva, sin nombres de personaje.
  //   "Título"  [INTRO, a cámara]  ¡Hola, soy Enma!  [Levantas un vaso]  Te apuesto…
  function classifyMonologue(text) {
    const lines = normalizeInput(text).split('\n').map(readLine).filter(l => !l.fence && !l.blank);
    const stats = { lines: lines.length, directions: 0, strongDirections: 0, sections: 0, speech: 0, interleave: 0, scenes: 0, transitions: 0 };
    if (lines.length < 4) return { blocks: [], stats };
    const kindOf = info => {
      if (info.bullet) return 'other';
      const plain = info.plain;
      if (isTransition(plain)) return 'transition';
      if (sceneText(plain)) return 'scene';
      const inner = plain.replace(/^[\[(]\s*|\s*[\])]$/g, '');
      const head = upper(inner.split(/[,:(\-–—]/)[0].replace(/[.\s]+$/, '').trim());
      if ((info.bracket || info.heading || info.wholeBold || (info.paren && !/\s/.test(inner))) && SECTIONS.has(head)) return 'section';
      if (info.bracket || info.paren || info.wholeItalic) return 'direction';
      if (info.heading) return 'heading';
      return 'text';
    };
    const kinds = lines.map(kindOf);
    let firstStruct = kinds.findIndex(k => k === 'direction' || k === 'section');
    let lastStruct = -1;
    kinds.forEach((k, i) => { if (k === 'direction' || k === 'section' || k === 'transition' || k === 'scene') lastStruct = i; });
    if (firstStruct < 0) return { blocks: [], stats };
    const isTitleLine = (info, i) => i < firstStruct && (/^["“«].{2,80}["”»]$/.test(info.plain) || info.wholeBold || kinds[i] === 'heading' ||
      /^(?:t[ií]tulo|title)\s*:/i.test(info.plain));
    const isChatter = (info, i) => (i < firstStruct || i > lastStruct) && (CHATTER.test(info.plain) || /:$/.test(info.plain));
    const roles = lines.map((info, i) => {
      const k = kinds[i];
      if (k !== 'text' && k !== 'heading') return k;
      if (isTitleLine(info, i)) return 'title';
      if (isChatter(info, i)) return 'chatter';
      return k === 'heading' ? 'title' : 'speech';
    });
    // Nombre del presentador: "soy Enma", "me llamo Ana", "I'm Sam"; si no, PRESENTADOR.
    let name = 'PRESENTADOR';
    for (let i = 0, seen = 0; i < lines.length && seen < 4; i++) {
      if (roles[i] !== 'speech') continue;
      seen++;
      const m = /(?:\bsoy|\bme llamo|\bI['’]m|\bI am|\bmy name is)\s+([\p{Lu}][\p{L}'’-]{1,20})(?=[\s!.,¡?]|$)/u.exec(lines[i].plain);
      if (m) { name = upper(m[1]); break; }
    }
    const out = [];
    let pendingParen = '', lastType = '';
    const push = b => { out.push(b); lastType = b.type; };
    for (let i = 0; i < lines.length; i++) {
      const info = lines[i], role = roles[i];
      const inner = (info.bracket || info.paren ? info.plain.replace(/^[\[(]\s*|\s*[\])]$/g, '') : info.plain).trim();
      if (pendingParen && role !== 'speech') { push(block('ACTION', pendingParen)); pendingParen = ''; }
      if (role === 'chatter' || role === 'other') { push(actionBlock(info)); continue; }
      if (role === 'title') { push(block('INTRO', unquote(info.plain.replace(/^(?:t[ií]tulo|title)\s*:\s*/i, '')))); continue; }
      if (role === 'transition') { push(block('TRANSITION', inner)); stats.transitions++; continue; }
      if (role === 'scene') { push(block('SCENE', info.plain)); stats.scenes++; continue; }
      if (role === 'section') {
        stats.sections++;
        let m = /^([^,:(\-–—]+?)\s*(?:[,:\-–—]\s*|\(\s*)(.+?)\)?$/.exec(inner);
        if (m && /^\d/.test(m[2].trim())) m = null; // "GANCHO (0:00–0:15)" se queda entero
        push(block('INTRO', m ? m[1].trim() : inner.replace(/[:.]\s*$/, '')));
        if (m && m[2].trim()) { if (roles[i + 1] === 'speech') pendingParen = m[2].trim(); else push(block('ACTION', m[2].trim())); }
        continue;
      }
      if (role === 'direction') {
        stats.directions++;
        if (info.bracket || info.wholeItalic) stats.strongDirections++;
        const words = inner.split(/\s+/).length;
        const oneThought = !/[.!?…]\s+\S/.test(inner);
        if (roles[i + 1] === 'speech' && words <= 6 && oneThought && !EDIT_NOTE.test(inner)) pendingParen = inner.replace(/[.]$/, '');
        else push(block('ACTION', inner));
        continue;
      }
      // Texto hablado.
      stats.speech++;
      if (i > 0 && (roles[i - 1] === 'direction' || roles[i - 1] === 'section')) stats.interleave++;
      if (lastType !== 'DIALOGUE' || pendingParen) {
        // Lo que hace va antes de su nombre; en el paréntesis, solo cómo se siente.
        const sp = splitParenthetical(pendingParen);
        if (sp.action) push(block('ACTION', sp.action));
        push(block('CHARACTER', name));
        if (sp.feeling) push(block('PARENTHETICAL', '(' + sp.feeling + ')'));
        pendingParen = '';
      }
      const raw = info.wholeItalic ? info.md : info.md;
      const textOut = stripInline(raw);
      const html = inlineHtml(raw);
      push(block('DIALOGUE', textOut, html));
    }
    if (pendingParen) push(block('ACTION', pendingParen));
    return { blocks: out, stats };
  }

  function looksLikeMonologue(stats) {
    return stats.lines >= 4 && stats.speech >= 2 && stats.strongDirections + stats.sections >= 2 && stats.interleave >= 2;
  }

  /* Guion de YouTube con sus nombres: «GANCHO», «VOZ EN OFF: …», «En cámara: …», «[B-ROLL: …]», «CTA: …», «Texto en
     pantalla: …». Los títulos quedan como partes (SCENE), lo que se dice como DIALOGUE y lo que se ve como ACTION. */
  const V_PART = /^(?:(?:EL )?GANCHO|HOOK|INTRO(?:DUCCI[ÓO]N)?|PRESENTACI[ÓO]N|PROMESA|CONTEXTO|DESARROLLO|CUERPO|BODY|CONTENIDO|PASO \d+|STEP \d+|PUNTO \d+|PARTE \d+|TIP \d+|CONSEJO \d+|CL[ÍI]MAX|RESULTADO|REMATE|CONCLUSI[ÓO]N|CIERRE|DESPEDIDA|OUTRO|CTA|LLAMAD[AO] A LA ACCI[ÓO]N|CALL TO ACTION)$/;
  const V_VO = /^(?:VOZ EN OFF|VOICE[ -]?OVER|V\.?\s?O\.?|OFF|EN OFF|NARRACI[ÓO]N|NARRADORA?|NARRATOR)$/;
  const V_CAMERA = /^(?:A C[ÁA]MARA|EN C[ÁA]MARA|FRENTE A (?:LA )?C[ÁA]MARA|ON[ -]CAMERA|TO CAMERA|HABLAS|HABLADO|DI[ÁA]LOGO|GUION|SCRIPT|AUDIO)$/;
  const V_BROLL = /^(?:B[ -]?ROLL|TOMAS? DE APOYO|VISUAL(?:ES)?|IMAGEN(?:ES)?|EN PANTALLA SE VE)$/;
  const V_TEXT = /^(?:TEXTO EN PANTALLA|TEXTO|ON[ -]SCREEN TEXT|R[ÓO]TULO|T[ÍI]TULO EN PANTALLA)$/;
  const V_NOTE = /^(?:EDICI[ÓO]N|EFECTO|EFECTOS|SFX|SONIDO|M[ÚU]SICA|MUSIC|ZOOM|CORTE|TRANSICI[ÓO]N|GR[ÁA]FICO|NOTA|ACCI[ÓO]N|PLANO|TOMA|C[ÁA]MARA)$/;
  function classifyVideo(text) {
    const lines = normalizeInput(text).split('\n').map(readLine).filter(l => !l.fence && !l.blank && !l.rule);
    const kinds = new Set(), out = [], stats = { lines: lines.length, directions: 0, strongDirections: 0, sections: 0, speech: 0, interleave: 0, marks: 0 };
    let voice = 'cam', shown = 'cam', mode = 'speech';
    const say = (value, html) => {
      if (voice !== shown) { out.push(block('CHARACTER', voice === 'vo' ? 'VOZ EN OFF' : 'A CÁMARA')); shown = voice; }
      stats.speech++; out.push(block('DIALOGUE', unquote(value), html));
    };
    const see = (name, value) => { stats.directions++; out.push(block('ACTION', name ? name + ': ' + value : value)); };
    for (let n = 0; n < lines.length; n++) {
      const info = lines[n], wrapped = info.bracket || info.paren;
      const inner = (wrapped ? info.plain.replace(/^[\[(]\s*|\s*[\])]$/g, '') : info.plain).trim();
      if (!inner || /^[-–—_*=]{3,}$/.test(inner)) continue;
      const time = /\s*[\[(]?\b\d{1,2}:\d{2}\s*[-–—a]\s*\d{1,2}:\d{2}\b[\])]?\s*:?\s*/;
      const label = /^([^:：]{2,40}?)\s*[:：]\s*(.*)$/s.exec(inner.replace(time, ' ').trim()) || [null, inner.replace(time, ' ').trim(), ''];
      const head = upper(label[1]).replace(/^\d+[.)]\s*/, '').replace(/[.\s]+$/, '').trim(), rest = (label[2] || '').trim();
      const cleanHead = head.replace(/\s*\(.*\)$/, '');
      const mark = (kind) => { kinds.add(kind); stats.marks++; };
      if (V_PART.test(cleanHead)) {
        mark(cleanHead); stats.sections++; voice = shown = 'cam'; mode = 'speech';
        out.push(block('SCENE', /^CTA$/.test(cleanHead) ? 'LLAMADA A LA ACCIÓN' : cleanHead));
        if (rest) say(rest);
        continue;
      }
      if (V_VO.test(cleanHead)) { mark('vo'); voice = 'vo'; mode = 'speech'; if (rest) say(rest); continue; }
      if (V_CAMERA.test(cleanHead)) { mark('camera'); voice = 'cam'; mode = 'speech'; if (rest) say(rest); continue; }
      const seen = V_BROLL.test(cleanHead) ? 'B-ROLL' : V_TEXT.test(cleanHead) ? 'TEXTO EN PANTALLA' : V_NOTE.test(cleanHead) && (rest || wrapped) ? cleanHead : '';
      if (seen) {
        if (seen === 'B-ROLL' || seen === 'TEXTO EN PANTALLA') mark(seen);
        if (rest) { see(seen, rest); mode = 'speech'; } else if (wrapped) see('', inner); else mode = seen;
        continue;
      }
      if (/^(?:T[ÍI]TULO|TITLE)$/.test(cleanHead) && rest) { out.push(block('INTRO', unquote(rest))); continue; }
      if (wrapped || info.wholeItalic) {
        // Cómo se dice («(sarcástico)») va con lo que sigue; lo demás es algo que se ve o se hace.
        const sp = splitParenthetical(inner), next = lines[n + 1];
        if (sp.feeling && !sp.action && next && !next.bracket && !next.paren && !EDIT_NOTE.test(inner)) out.push(block('PARENTHETICAL', '(' + sp.feeling + ')'));
        else see('', inner);
        continue;
      }
      // «¿Quieres que lo alargue?»: el chat, no el video.
      if (n === lines.length - 1 && CHATTER.test(info.plain) && !/suscr|like|coment|video|vídeo|canal|subscribe/i.test(info.plain)) { out.push(actionBlock(info)); continue; }
      if (isTransition(info.plain)) { out.push(block('TRANSITION', info.plain)); continue; }
      if (mode !== 'speech') { see(mode, info.plain); mode = 'speech'; continue; }
      if (!out.some(b => b.type !== 'INTRO') && (CHATTER.test(info.plain) || info.heading || info.wholeBold)) { out.push(info.heading || info.wholeBold ? block('INTRO', info.plain) : actionBlock(info)); continue; }
      say(stripInline(info.md), inlineHtml(info.md));
    }
    stats.kinds = kinds.size;
    stats.labels = ['vo', 'camera', 'B-ROLL', 'TEXTO EN PANTALLA'].filter(k => kinds.has(k)).length;
    return { blocks: out, stats };
  }
  // Hace falta más de una señal distinta; en un guion de YouTube basta con una.
  function looksLikeVideo(stats, video) {
    return stats.speech >= 1 && stats.kinds >= (video ? 1 : 2) && stats.lines >= (video ? 2 : 3);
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
    if (stats.speech != null) return stats.directions + stats.sections + stats.speech + stats.interleave;
    return stats.scenes * 3 + stats.strongCues * 2 + stats.weakCues + stats.transitions + stats.dialogues;
  }

  function parseText(text, video) {
    const parts = classifyVideo(text), isVideo = looksLikeVideo(parts.stats, video);
    // En un guion de YouTube van primero sus nombres, salvo que lo pegado tenga escenas de cine (INT./EXT.).
    // En uno clásico, solo si trae al menos dos de esos nombres (voz en off, en cámara, B-roll…): si no, «VOZ EN OFF» parecería un personaje.
    if (isVideo && (video || parts.stats.labels >= 2) && !classify(text, false).stats.scenes) return parts;
    return parseScreenplay(text) || (isVideo ? parts : null);
  }
  function parseScreenplay(text) {
    const strict = classify(text, false);
    if (looksLikeScript(strict.stats)) {
      const loose = classify(text, true);
      return loose.blocks.length ? loose : strict;
    }
    const loose = classify(text, true);
    if (looksLikeScript(loose.stats)) return loose;
    const mono = classifyMonologue(text);
    if (looksLikeMonologue(mono.stats)) return mono;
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
    const plain = parseText(text || '', opts.video);
    let rich = null;
    if (html && !/\*\*|^#{1,6}\s/m.test(text || '')) {
      const md = htmlToMarkdown(html, opts.DOMParser);
      if (md) rich = parseText(md, opts.video);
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

  const api = { parse, parseText, htmlToMarkdown, summary, looksLikeScript, splitParenthetical, _classify: classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.GuioneroScriptPaste = api;
})(typeof window !== 'undefined' ? window : null);
