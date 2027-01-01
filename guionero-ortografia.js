/* Guionero · corrector de palabras.
 *
 * - Revisa todo el guion, no solo la línea donde se escribe, y vuelve a mirar cada línea cuando cambia.
 * - Acepta palabras en español y en inglés. Los diccionarios (ortografia/) se guardan con la app: funciona sin internet
 *   y nada de lo escrito sale del dispositivo.
 * - Al tocar una palabra subrayada salen las correcciones y «Omitir». Lo omitido se guarda en la cuenta (guionero-account.js)
 *   y se puede volver a marcar en Configuración.
 * - Tampoco marca palabras de otros idiomas (francés, portugués, italiano, alemán…) ni las que no se parecen a ninguna: serán nombres o de fuera.
 * - Con las reglas de guionero-tildes.js avisa, en azul, de las tildes que dependen de la frase («tu»/«tú», «esta»/«está»), cuando la frase
 *   ya se cerró con una coma o un punto. «Omitir» ahí vale para esas palabras juntas, no para la palabra en todas partes.
 * - No marca encabezados de escena, nombres de personajes, transiciones, nombres propios ni siglas cortas.
 * - El subrayado se pinta con la API CSS Highlight: el texto del guion no cambia. Si el navegador no la tiene, se queda
 *   el corrector del propio teléfono o navegador.
 *
 * Las reglas funcionan también en Node (module.exports) para probarlas sin navegador.
 */
(function (root) {
  'use strict';

  /* ---------- diccionario: grafo de palabras (formato en scripts/ortografia/crear.py) ---------- */
  function openDict(buffer) {
    const view = new DataView(buffer), n = view.getUint16(4, true), letters = [];
    if (view.getUint32(0, false) !== 0x47445731) throw new Error('Diccionario dañado');
    for (let i = 0; i < n; i++) letters.push(String.fromCharCode(view.getUint16(6 + i * 2, true)));
    let at = 6 + n * 2; if (at % 4) at += 4 - at % 4;
    const edges = new Uint32Array(buffer, at + 4, view.getUint32(at, true)), code = new Map(letters.map((c, i) => [c, i]));
    function has(word) {
      let node = 1, last = 0;
      for (const ch of word) {
        const c = code.get(ch);
        if (c === undefined || !node) return false;
        let e = node;
        for (;;) { const v = edges[e]; if ((v & 127) === c) { last = v; break; } if (v & 128) return false; e++; }
        node = last >>> 9;
      }
      return !!(last & 256);
    }
    return { has, edges, letters };
  }

  const flat = w => w.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
  const lower = w => w.toLocaleLowerCase('es');
  const tidy = w => w.normalize('NFC').replace(/[’‘`´]/g, "'");
  const capital = w => w.charAt(0).toLocaleUpperCase('es') + w.slice(1);
  const isCaps = w => w.length > 1 && w === w.toLocaleUpperCase('es') && w !== lower(w);

  /* ---------- palabras de un texto ---------- */
  const WORD = /[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)*['’]?/gu;
  // Direcciones, @cuentas, #etiquetas y mezclas con números no son palabras que corregir.
  const NOT_TEXT = /[@#/\\_\d]|\p{L}\.\p{L}/u;
  function words(text) {
    const out = []; out.text = text;
    for (const chunk of text.matchAll(/\S+/g)) {
      const odd = NOT_TEXT.test(chunk[0].replace(/\.{2,}/g, ' '));
      for (const m of chunk[0].matchAll(WORD)) {
        const start = chunk.index + m.index, before = text.slice(0, start);
        out.push({ raw: m[0], word: tidy(m[0]), start, end: start + m[0].length, odd, first: !/[^\s¿¡"«“‘'([—–-]/u.test(before) || /[.!?…:]["»”’')\]]*\s+[¿¡"«“‘'([—–-]*$/u.test(before) });
      }
    }
    return out;
  }

  /* ---------- reglas ---------- */
  const PRONOUNS = /^(?:me|te|se|nos|os|lo|la|le|los|las|les){1,2}$/, SHORT_VERBS = new Set(['pon', 'da', 'di', 'haz', 'sal', 'ten', 'ven', 've', 'del', 'den']);
  // Dos palabras que suelen escribirse juntas. Algunas existen de verdad («osea», de osear), pero nadie las usa así.
  const SPLIT = { osea: 'o sea', aveces: 'a veces', enserio: 'en serio', asique: 'así que', derepente: 'de repente', derrepente: 'de repente', almenos: 'al menos', alomejor: 'a lo mejor', atravez: 'a través', atraves: 'a través', nose: 'no sé', yase: 'ya sé', talves: 'tal vez', aver: 'a ver' };
  const LAUGH = /^(?:a?(?:j[aeiou]){2,}j?|(?:h[aei]){2,}h?|(?:k){3,}|(?:x[dD])+)$/;
  // De una o dos letras solo valen estas: «qu en serio», «q haces», «d verdad» son palabras a medias.
  const TINY = new Set('él sé dé tó a al de da di do el en es eh fa fe fu ha he ir ja je ji la le lo me mi mí ni no oh os ok re se sé si sí so su te té ti tu tú uh un uf uy ve vi va ya yo ay ah aj id ni xd am an as at be by go hi if in is it my of on or to up us we ex pc tv dj cd dm yt ig vs ep mr ms dr jr'.split(' '));
  const HALF = { q: 'que', qu: 'que', k: 'que', ke: 'que', d: 'de', x: 'por', xq: 'porque', pq: 'porque', tb: 'también', tmb: 'también', nd: 'nada' };
  function create(dicts, lists) {
    const { es, en, vos } = dicts, others = (lists.others || []).map(l => new Set(l)), extra = others.shift() || new Set();
    const rank = { es: new Map(lists.es.map((w, i) => [w, i])), en: new Map(lists.en.map((w, i) => [w, i])) }, doubt = new Set(lists.doubt);
    const tildes = lists.tildes?.create(es, rank.es);

    // «Vámonos», «olvídelo», «mantenlo»: verbo con pronombres pegados y la tilde donde va.
    function withPronouns(w) {
      for (let i = 2; i < w.length - 1; i++) {
        const tail = w.slice(i); if (!PRONOUNS.test(tail)) continue;
        const stem = w.slice(0, i), plain = flat(stem);
        if (stem !== plain) { if (es.has(plain) || (/^(?:nos|se)/.test(tail) && es.has(plain + 's'))) return true; continue; }
        if (SHORT_VERBS.has(stem) || (/[aei]r$/.test(stem) && es.has(stem))) return true;
        if (stem.endsWith('n') && [...'aeiou'].some((v, k) => stem[i - 2] === v && es.has(stem.slice(0, i - 2) + 'áéíóú'[k] + 'n'))) return true;
      }
      return false;
    }
    // «Gatito», «amiguito», «grandote», «golpazo».
    function sized(w) {
      const m = /^(.{2,}?)(?:(?:ec|c)?it|ot|az)(?:[oa]s?|es?)$/.exec(w);
      if (!m) return false;
      const b = m[1], alt = b.endsWith('gu') ? b.slice(0, -1) : b.endsWith('qu') ? b.slice(0, -2) + 'c' : b.endsWith('c') ? b.slice(0, -1) + 'z' : b;
      return [b, alt].some(x => ['o', 'a', 'e', ''].some(e => (x + e).length > 2 && es.has(x + e)));
    }
    // Palabras hechas con otras: «remezcla», «subregión», «corroboración», «rapidísimo», «tranquilamente».
    const PREFIX = /^(?:re|sub|semi|anti|super|súper|ultra|pre|post|pos|auto|micro|mini|mega|macro|multi|inter|contra|ex|vídeo|video|foto|tele|bi|tri|extra|infra|hiper|sobre|vice|co|pro|neo|tecno|ciber|euro|afro|des|in|im)(?=.{4,})/;
    function built(w) {
      const base = PREFIX.exec(w)?.[0]; if (base && base.length + (/^(?:re|in|im|bi|co|ex|des|pro|pre)$/.test(base) ? 2 : 0) < w.length - 2 && es.has(w.slice(base.length).replace(/^rr/, 'r'))) return true;
      let m = /^(.{3,})(?:ación|aciones|ador|adora|adores|adoras|able|ables|abilidad)$/.exec(w); if (m && [m[1], m[1].replace(/c$/, 'z')].some(b => es.has(b + 'ar') || es.has(b + 'ear'))) return true;
      m = /^(.{3,})[ií]sim[oa]s?$/.exec(w); if (m && w.includes('ísim') && [m[1], m[1].replace(/qu$/, 'c'), m[1].replace(/c$/, 'z'), m[1].replace(/gu$/, 'g')].some(b => ['o', 'a', 'e', ''].some(e => es.has(b + e)))) return true;
      m = /^(.{3,}[ae]|.{4,}[lrzn])mente$/.exec(w); return !!m && es.has(m[1]);
    }
    const spanish = w => es.has(w) || withPronouns(w) || sized(w) || built(w);
    const english = w => en.has(w) || (w.endsWith("'s") && en.has(w.slice(0, -2))) || (w.endsWith("in'") && en.has(w.slice(0, -1) + 'g')) || (w.endsWith("'") && en.has(w.slice(0, -1)));
    // Idioma de una palabra suelta: 'es', 'en', 'los dos' o ''.
    const cache = new Map();
    function language(word) {
      let r = cache.get(word);
      if (r === undefined) {
        const w = lower(word), a = spanish(w), b = english(w) || en.has(capital(w)) || en.has(word) || en.has(w.toUpperCase());
        r = a && b || extra.has(w) ? 'ambos' : a || es.has(capital(w)) ? 'es' : b ? 'en' : '';
        cache.set(word, r);
      }
      return r;
    }
    function lineLanguage(list, except) {
      let n = 0;
      for (const t of list) if (t !== except && !t.odd && t.word.length > 1) { const l = language(t.word); if (l === 'es') n++; else if (l === 'en' && !doubt.has(lower(t.word))) n--; }
      return n;
    }
    // Si la palabra de al lado es inglesa, esta también lo es: «the full version», aunque el resto de la línea esté en español.
    function besideEnglish(t, list) {
      const i = list.indexOf(t), text = list.text || '';
      return [i - 1, i + 1].some(k => { const o = list[k]; if (!o || /[.,;:!?¿¡]/.test(text.slice(Math.min(o.end, t.end), Math.max(o.start, t.start)))) return false; const w = lower(o.word); return language(o.word) === 'en' && !doubt.has(w) || w === 'the' || w === 'of'; });
    }
    // Francés, portugués, italiano o alemán: vale si hay otra palabra de ese idioma en la línea, o si no se parece a una de aquí.
    function foreign(w, t, list) { return others.some(o => o.has(w) && (list.some(x => x !== t && !x.odd && o.has(lower(x.word)) && !spanish(lower(x.word))) || !close(w, .8))); }
    const nearest = new Map();
    // ¿Hay una palabra parecida? Si no la hay, no es una falta: será un nombre o una palabra de otro sitio.
    function close(w, max) {
      let best = nearest.get(w);
      if (best === undefined) { best = 9; const seen = (s, c) => { if (c < best && lower(s) !== w) best = c; }; near(es, w, w.length <= 5 ? 1 : w.length <= 8 ? 1.6 : 2.1, seen); if (best > .5) near(en, w, w.length <= 5 ? 1 : 1.6, seen); nearest.set(w, best); }
      return best <= max;
    }
    /* ¿Qué le pasa a esta palabra? null si está bien; { word: true } si está mal escrita; { fix, key } si le falta la tilde por la frase.
       list: todas las palabras de la línea. env: { ignored, names: Set en minúsculas, vos: bool } */
    function problem(t, list, env) {
      if (wrong(t, list, env)) return { word: true };
      if (!tildes || !list.text || env?.vos || lineLanguage(list) < 0) return null;
      const i = list.indexOf(t), fix = i < 0 ? '' : tildes(list, i, list.text); if (!fix) return null;
      const key = phrase(t, list);
      return env?.ignored?.has(key) || env?.ignored?.has(lower(t.word)) ? null : { fix, key };
    }
    // Lo que se omite de una tilde es la palabra con las de al lado: «no esta vez».
    function phrase(t, list) {
      const i = list.indexOf(t), glued = (a, b) => a && b && /^\s*$/.test(list.text.slice(a.end, b.start));
      const all = [glued(list[i - 1], t) && list[i - 1], t, glued(t, list[i + 1]) && list[i + 1]].filter(Boolean).map(x => lower(x.word));
      return all.length > 1 ? all.join(' ') : lower(t.word) + ' (sin tilde)';
    }
    const correct = (t, list, env) => !problem(t, list, env);
    function wrong(t, list, env) {
      const word = t.word, w = lower(word);
      if (t.odd || env?.ignored?.has(w) || env?.names?.has(w)) return false;
      if (w.replace(/'/g, '').length <= 2 && word === w) return Object.hasOwn(HALF, w) || (w.length === 2 && /[aeiouáéíóú]/.test(w) && !TINY.has(w) && !w.includes("'") && !others.some(o => o.has(w))) ? lineLanguage(list, t) >= 0 : false;
      if (w.replace(/'/g, '').length < 2) return false;
      const caps = isCaps(word);
      if (caps && word.length <= 4) return false;
      if (!caps && !t.first && word.charAt(0) !== w.charAt(0)) return false; // En medio de la frase, con mayúscula: un nombre.
      if (LAUGH.test(w)) return false;
      if (Object.hasOwn(HALF, w)) return true;
      if (Object.hasOwn(SPLIT, w)) return !(w === 'nose' && lineLanguage(list, t) < 0);
      const lang = language(word);
      if (lang === 'en' && doubt.has(w)) return lineLanguage(list, t) >= 0 && !besideEnglish(t, list); // «precision»: en una línea en español le falta la tilde.
      if (lang) return false;
      if (vos.has(w)) return !(w !== flat(w) || !!env?.vos);
      // «Nooo», «holaaa», «ashhh»: letras alargadas al hablar.
      if (/(.)\1\1/u.test(w)) for (const r of [w.replace(/(.)\1{2,}/gu, '$1'), w.replace(/(.)\1{2,}/gu, '$1$1')]) if (r.length < 2 || language(r) || LAUGH.test(r)) return false;
      if (foreign(w, t, list)) return false;
      return close(w, 9 - 1) || splits(w);
    }
    // «Porfavor»: dos palabras juntas.
    function splits(w) { for (let i = 1; i < w.length; i++) { const a = w.slice(0, i), b = w.slice(i), ra = a.length === 1 ? ('aeoy'.includes(a) ? 5 : undefined) : rank.es.get(a), rb = rank.es.get(b); if (ra !== undefined && rb !== undefined && ra < 700 && rb < 900) return true; } return false; }

    /* ---------- sugerencias ---------- */
    const NEAR = {}; // teclas vecinas y letras que suenan igual
    for (const [row, up] of [['qwertyuiop', ''], ['asdfghjklñ', 'qwertyuiop'], ['zxcvbnm', 'asdfghjkl']]) [...row].forEach((c, i) => { for (const o of [row[i - 1], row[i + 1], up[i], up[i + 1]]) if (o) { (NEAR[c] = NEAR[c] || {})[o] = .75; (NEAR[o] = NEAR[o] || {})[c] = .75; } });
    for (const pair of ['bv', 'sc', 'sz', 'cz', 'gj', 'yl', 'ck', 'qk', 'xs', 'mn']) { const [a, b] = pair; (NEAR[a] = NEAR[a] || {})[b] = .5; (NEAR[b] = NEAR[b] || {})[a] = .5; }
    function change(a, b) {
      if (a === b) return 0;
      const x = flat(a), y = flat(b);
      if (x === y || (x === 'n' && b === 'ñ') || (a === 'ñ' && y === 'n') || (x === 'u' && b === 'ü')) return .3;
      return NEAR[x]?.[y] ?? 1;
    }
    function near(dict, w, limit, add) {
      const L = w.length, first = new Float32Array(L + 1);
      for (let i = 1; i <= L; i++) first[i] = first[i - 1] + (w[i - 1] === 'h' ? .5 : 1);
      const { edges, letters } = dict, low = letters.map(lower);
      (function walk(node, row, above, prev, text) {
        for (let e = node; ; e++) {
          const v = edges[e], ch = low[v & 127], next = new Float32Array(L + 1);
          const insert = ch === 'h' || ch === prev ? .5 : 1;
          next[0] = row[0] + insert;
          let best = next[0];
          for (let i = 1; i <= L; i++) {
            const drop = w[i - 1] === 'h' || w[i - 1] === w[i - 2] ? .5 : 1;
            let c = Math.min(row[i] + insert, next[i - 1] + drop, row[i - 1] + change(w[i - 1], ch));
            if (above && i > 1 && w[i - 1] === prev && w[i - 2] === ch) c = Math.min(c, above[i - 2] + .7);
            next[i] = c; if (c < best) best = c;
          }
          if (best <= limit) {
            const t = text + letters[v & 127];
            if ((v & 256) && next[L] <= limit) add(t, next[L]);
            if (v >>> 9) walk(v >>> 9, next, row, ch, t);
          }
          if (v & 128) break;
        }
      })(1, first, null, '', '');
    }
    const useful = (map, w) => { const r = map.get(w) ?? map.get(lower(w)); return r === undefined ? 2.1 : Math.log10(r + 12) * .36; };
    function suggest(t, list, max = 3) {
      const cased = s => isCaps(t.word) ? s.toLocaleUpperCase('es') : t.word.charAt(0) !== lower(t.word).charAt(0) ? capital(s) : s;
      const context = list && problem(t, list); if (context?.fix) return [cased(context.fix)];
      const w = lower(t.word), found = new Map(), lang = lineLanguage(list || [t], t);
      const limit = w.length <= 3 ? 1 : w.length <= 5 ? 1.6 : 2.1;
      const collect = (map, extra) => (s, cost) => {
        const key = lower(s); if (key === w) return;
        const score = cost + useful(map, s) + extra + (flat(key)[0] === flat(w)[0] ? 0 : .3) + (s === key ? 0 : .5);
        if (!(found.get(key)?.score <= score)) found.set(key, { text: s, score });
      };
      near(es, w, limit, collect(rank.es, lang < 0 ? .6 : 0));
      near(en, w, limit, (s, c) => { if (!doubt.has(lower(s)) || lang < 0) collect(rank.en, lang < 0 ? 0 : .6)(s, c); });
      // «Aki», «kiero», «komo»: con ka de mensaje.
      if (w.includes('k')) near(es, w.replace(/k(?=[eiéí])/g, 'qu').replace(/k/g, 'c'), .35, collect(rank.es, -.4));
      // «Porfavor», «aveces», «osea»: dos palabras juntas.
      for (let i = 1; i < w.length; i++) {
        const a = w.slice(0, i), b = w.slice(i), ra = a.length === 1 ? ('aeoy'.includes(a) ? 5 : undefined) : rank.es.get(a), rb = rank.es.get(b);
        if (ra !== undefined && rb !== undefined && ra < 700 && rb < 900) { const score = 1.3 + Math.log10(Math.max(ra, rb) + 12) * .36; found.set(a + ' ' + b, { text: a + ' ' + b, score }); }
      }
      if (Object.hasOwn(HALF, w)) found.set(HALF[w], { text: HALF[w], score: -1 });
      if (Object.hasOwn(SPLIT, w)) found.set(SPLIT[w], { text: SPLIT[w], score: -1 });
      const long = w.replace(/(.)\1{2,}/gu, '$1'); if (long !== w && language(long)) found.set(long, { text: long, score: 0 });
      const shape = s => isCaps(t.word) ? s.toLocaleUpperCase('es') : t.word.charAt(0) !== w.charAt(0) ? capital(s) : s;
      return [...found.values()].sort((a, b) => a.score - b.score).map(f => shape(f.text)).filter((s, i, all) => all.indexOf(s) === i).slice(0, max);
    }
    const mistakes = (text, env) => { const list = words(text); return list.filter(t => !correct(t, list, env)); };
    return { correct, problem, suggest, mistakes, language };
  }
  const readLists = text => { const [es, en, doubt] = text.split('\n').map(l => l.split(' ').filter(Boolean)); return { es, en, doubt }; };
  // ortografia/otros.txt: primera línea, palabras que siempre valen; después, una línea por idioma.
  const readOthers = text => text.split('\n').filter(Boolean).map(l => l.split(' '));

  const core = { openDict, create, words, readLists, readOthers, tidy, lower };
  if (typeof module === 'object' && module.exports) module.exports = core;
  if (!root || !root.document) return;

  /* ---------- navegador ---------- */
  const doc = root.document, $ = id => doc.getElementById(id), script = $('script');
  const can = !!script && !!root.CSS?.highlights && typeof root.Highlight === 'function';
  const en = () => doc.documentElement.lang === 'en', T = (a, b) => en() ? b : a;
  const store = () => root.__guioneroSafeStorage || root.localStorage;
  const TYPES = /^(?:DIALOGUE|ACTION|PARENTHETICAL|INTRO)$/;

  /* Palabras omitidas: { palabra: fecha }. Una fecha negativa es una que se volvió a marcar: así, al unir dos
     dispositivos, vale lo último que se hizo en cualquiera de los dos. */
  const WORDS_KEY = 'guionero_palabras_omitidas_v1';
  const readWords = () => { try { const v = JSON.parse(store().getItem(WORDS_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch (_) { return {}; } };
  const omitted = () => Object.entries(readWords()).filter(([, at]) => at > 0).sort((a, b) => b[1] - a[1]).map(([w]) => w);
  function setWord(word, on) {
    const all = readWords(), w = lower(tidy(word)); all[w] = on ? Date.now() : -Date.now();
    try { store().setItem(WORDS_KEY, JSON.stringify(all)); } catch (_) {}
    refreshWords(); root.dispatchEvent(new CustomEvent('guionero-words-changed'));
  }
  // Une lo de la cuenta con lo de aquí. Devuelve lo que a la cuenta le falta.
  function mergeWords(remote) {
    const mine = readWords(), missing = {}; let changed = false;
    for (const [w, at] of Object.entries(remote || {})) if (typeof at === 'number' && Math.abs(at) > Math.abs(mine[w] || 0)) { mine[w] = at; changed = true; }
    for (const [w, at] of Object.entries(mine)) if (at !== remote?.[w]) missing[w] = at;
    if (changed) { try { store().setItem(WORDS_KEY, JSON.stringify(mine)); } catch (_) {} refreshWords(); }
    return missing;
  }

  let engine = null, enabled = true, highlight = null, accents = null, env = { ignored: new Set(), names: new Set(), vos: false };
  const marks = new Map(); // línea → [{ range, token }]
  const pending = new Set();
  let working = 0, editing = null;
  const fast = root.GuioneroRapido, lines = () => fast.lineas();

  function readLine(line) {
    const nodes = [], walker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT); let text = '', n;
    while ((n = walker.nextNode())) { nodes.push([n, text.length]); text += n.nodeValue; }
    return { text: text.replace(/[\u00a0\u200b\ufeff]/g, ' '), nodes };
  }
  function rangeOf(nodes, start, end) {
    const place = (at, close) => { for (let i = nodes.length - 1; i >= 0; i--) if (close ? nodes[i][1] < at : nodes[i][1] <= at) return [nodes[i][0], at - nodes[i][1]]; return [nodes[0][0], 0]; };
    const r = doc.createRange(); r.setStart(...place(start, false)); r.setEnd(...place(end, true)); return r;
  }
  function caretIn(line, nodes, t) {
    const sel = root.getSelection();
    if (editing !== line || doc.activeElement !== script || !sel?.isCollapsed || !sel.anchorNode) return false;
    const hit = nodes.find(([n]) => n === sel.anchorNode); if (!hit) return false;
    const at = hit[1] + sel.anchorOffset; return at > t.start && at <= t.end;
  }
  function clearLine(line) { for (const m of marks.get(line) || []) { highlight.delete(m.range); accents.delete(m.range); } marks.delete(line); }
  const writingIn = (line, nodes) => { const sel = root.getSelection(); return editing === line && doc.activeElement === script && !!sel?.anchorNode && nodes.some(([n]) => n === sel.anchorNode); };
  let waitingWord = false;
  function checkLine(line) {
    clearLine(line);
    if (!enabled || !line.isConnected || !TYPES.test(line.dataset.type || '')) return;
    const { text, nodes } = readLine(line); if (!nodes.length || !text.trim()) return;
    const list = words(text), found = [], writing = writingIn(line, nodes);
    for (const t of list) {
      const what = engine.problem(t, list, env); if (!what) continue;
      if (caretIn(line, nodes, t)) { waitingWord = true; continue; } // Todavía se está escribiendo.
      // La tilde depende de lo que sigue: se espera a la coma, al punto o a salir de la línea.
      if (what.fix && writing && !/[,.;:!?…]/.test(text.slice(t.end))) { waitingWord = true; continue; }
      const range = rangeOf(nodes, t.start, t.end); (what.fix ? accents : highlight).add(range); found.push({ range, token: t, list, key: what.key });
    }
    if (found.length) marks.set(line, found);
  }
  // Primero lo que se ve; el resto, a ratos, para no frenar el teclado.
  let near = [], ranked = false;
  function work() {
    working = 0;
    if (!engine) return;
    const start = performance.now();
    // Lo que se ve se busca una vez por tanda: preguntarlo en cada rato por todas las líneas tardaba más que revisarlas.
    if (!ranked && pending.size > 40) { const h = root.innerHeight; near = [...pending].filter(l => { const r = l.getBoundingClientRect(); return r.bottom > -200 && r.top < h + 400; }); ranked = true; }
    const check = line => { if (pending.delete(line)) checkLine(line); return performance.now() - start <= 9; };
    while (near.length && check(near.shift()));
    if (!near.length) for (const line of pending) if (!check(line)) break;
    if (pending.size) plan(16); else ranked = false;
  }
  function plan(ms = 60) { if (!working) working = root.setTimeout(work, ms); }
  function checkAll() { for (const l of [...marks.keys()]) if (!l.isConnected) clearLine(l); for (const l of lines()) pending.add(l); ranked = false; near = []; plan(0); }
  function refreshWords() { env.ignored = new Set(omitted()); if (engine) checkAll(); renderOmitted(); }
  // Los nombres del guion no son faltas: ni en el diálogo ni al empezar una frase.
  let castKey = '', castTimer = 0;
  // Los nombres que aporta cada línea se leen una vez; si aparece o se va un nombre, solo se repasan las líneas donde está escrito.
  const VOS = /(?:^|[^\p{L}])(?:vos|sos|tenés|querés|podés|sabés|boludo)(?![\p{L}])/iu;
  const NONE = Object.freeze([]);
  const lineNames = l => {
    const type = l.dataset.type || '', text = l.textContent;
    if (type === 'CHARACTER') return { names: words(text).map(t => lower(t.word)), vos: false };
    if (!TYPES.test(type)) return { names: NONE, vos: false };
    const names = words(text).filter(t => !t.first && !isCaps(t.word) && t.word.charAt(0) !== lower(t.word).charAt(0)).map(t => lower(t.word));
    return { names: names.length ? names : NONE, vos: VOS.test(text) };
  };
  function readCast() {
    castTimer = 0;
    const names = new Set(); let vos = false;
    for (const d of fast.datos('nombres', lineNames)) { for (const n of d.names) names.add(n); vos = vos || d.vos; }
    const before = env.names, fresh = castKey !== 'listo', other = vos !== env.vos;
    const changed = [...names].filter(n => !before.has(n)).concat([...before].filter(n => !names.has(n)));
    if (!fresh && !other && !changed.length) return;
    castKey = 'listo'; env.names = names; env.vos = vos;
    if (fresh || other || changed.length > 40) { checkAll(); return; }
    for (const l of lines()) { const text = lower(tidy(l.textContent)); if (changed.some(n => text.includes(n))) pending.add(l); }
    plan(0);
  }
  const planCast = () => { root.clearTimeout(castTimer); castTimer = root.setTimeout(readCast, 700); };

  function watch() {
    new MutationObserver(list => {
      const lineOf = n => { let el = n?.nodeType === 1 ? n : n?.parentElement; while (el && el.parentElement !== script) el = el.parentElement; return el; };
      for (const m of list) {
        if (m.target === script) { for (const n of m.addedNodes) if (n.nodeType === 1) pending.add(n); for (const n of m.removedNodes) { pending.delete(n); if (marks.has(n)) clearLine(n); } }
        else { const l = lineOf(m.target); if (l) pending.add(l); }
      }
      closeIfGone(); plan(); planCast();
    }).observe(script, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-type'] });
    script.addEventListener('input', () => { const n = root.getSelection()?.anchorNode; let el = n?.nodeType === 1 ? n : n?.parentElement; while (el && el.parentElement !== script) el = el.parentElement; editing = el || null; });
    const done = () => { if (!waitingWord || !editing) return; waitingWord = false; pending.add(editing); plan(30); };
    doc.addEventListener('selectionchange', done);
    script.addEventListener('blur', () => { if (editing) { const l = editing; editing = null; waitingWord = false; pending.add(l); plan(30); } });
  }

  /* ---------- tocar una palabra marcada ---------- */
  let popup = null, open = null;
  function markAt(x, y) {
    for (const [, list] of marks) for (const m of list) for (const r of m.range.getClientRects()) if (x >= r.left - 3 && x <= r.right + 3 && y >= r.top - 3 && y <= r.bottom + 5) return m;
    return null;
  }
  function close() { if (popup) popup.hidden = true; open = null; }
  function closeIfGone() { if (open && (!open.range.startContainer.isConnected || open.range.collapsed)) close(); }
  function place() {
    if (!open) return;
    const r = open.range.getBoundingClientRect(), vv = root.visualViewport, top0 = Math.max(vv?.offsetTop || 0, $('workspace')?.getBoundingClientRect().top || 0), bottom0 = (vv ? vv.offsetTop + vv.height : root.innerHeight);
    if (r.bottom < top0 || r.top > bottom0) { popup.style.visibility = 'hidden'; return; }
    popup.style.visibility = '';
    const w = popup.offsetWidth, h = popup.offsetHeight, above = r.top - h - 8;
    popup.style.left = Math.round(Math.max(8, Math.min(r.left + r.width / 2 - w / 2, root.innerWidth - w - 8))) + 'px';
    popup.style.top = Math.round(above >= top0 + 4 ? above : Math.min(r.bottom + 10, bottom0 - h - 6)) + 'px';
  }
  function button(text, cls, act) {
    const b = doc.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text;
    let used = false;
    // Sin perder el teclado del teléfono: el toque no quita el cursor de la hoja.
    b.addEventListener('pointerdown', e => e.preventDefault()); b.addEventListener('mousedown', e => e.preventDefault());
    const go = e => { e.preventDefault(); if (used) return; used = true; act(); };
    b.addEventListener('touchend', go, { passive: false }); b.addEventListener('click', go);
    return b;
  }
  function show(mark) {
    if (!popup) { popup = doc.createElement('div'); popup.id = 'guioneroSpellPopup'; popup.setAttribute('role', 'menu'); popup.dataset.translationProtect = 'true'; doc.body.appendChild(popup); }
    open = mark;
    popup.setAttribute('aria-label', T('Corregir «', 'Fix “') + mark.token.raw + T('»', '”'));
    const row = doc.createElement('div'); row.className = 'gsp-row';
    const found = engine.suggest(mark.token, mark.list);
    for (const s of found) row.append(button(s, 'gsp-fix', () => replace(mark, s)));
    if (!found.length) { const p = doc.createElement('span'); p.textContent = T('Sin sugerencias', 'No suggestions'); row.append(p); }
    const why = doc.createElement('p'); why.className = 'gsp-why'; why.hidden = !mark.key; why.textContent = T('Por la frase, lleva tilde.', 'In this sentence it needs an accent.');
    popup.replaceChildren(why, row, button(T('Omitir', 'Ignore'), 'gsp-skip', () => skip(mark)));
    popup.hidden = false; place();
  }
  function replace(mark, text) {
    close();
    const r = mark.range; if (!r.startContainer.isConnected) return;
    script.focus({ preventScroll: true });
    const sel = root.getSelection(); sel.removeAllRanges(); sel.addRange(r.cloneRange());
    root.GuioneroScriptUndo?.mark?.(); // Al deshacer se vuelve aquí, no al final del guion.
    editing = null;
    doc.execCommand('insertText', false, text); // Como si se escribiera: se guarda, se sincroniza y se puede deshacer.
  }
  function skip(mark) {
    close(); setWord(mark.key || mark.token.word, true);
    const el = $('toast'); if (!el) return;
    el.textContent = (what => T('«' + what + '» ya no se marcará.', '“' + what + '” will no longer be marked.'))(mark.key || mark.token.raw);
    el.classList.add('show'); root.clearTimeout(el._timer); el._timer = root.setTimeout(() => el.classList.remove('show'), 2600);
  }
  function listen() {
    script.addEventListener('click', e => {
      const sel = root.getSelection(); if (sel && !sel.isCollapsed) { close(); return; }
      const m = markAt(e.clientX, e.clientY); if (m) show(m); else close();
    });
    // Clic derecho en una palabra marcada: sus correcciones; en el resto, el menú de siempre.
    script.addEventListener('contextmenu', e => { if (root.__guioneroMobileTouchDevice === true) return; const m = markAt(e.clientX, e.clientY); if (!m) { close(); return; } e.preventDefault(); e.stopImmediatePropagation(); show(m); }, true);
    doc.addEventListener('pointerdown', e => { if (open && !popup.contains(e.target) && !script.contains(e.target)) close(); }, true);
    doc.addEventListener('keydown', e => { if (!open) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } close(); }, true);
    $('workspace')?.addEventListener('scroll', place, { passive: true, capture: true });
    root.addEventListener('resize', place); root.visualViewport?.addEventListener('resize', place); root.visualViewport?.addEventListener('scroll', place);
    root.addEventListener('guionero-project-activated', () => { close(); castKey = ''; readCast(); });
  }

  /* ---------- Configuración ---------- */
  function renderOmitted() {
    const box = $('guioneroOmittedWords'); if (!box) return;
    const all = omitted(); box.hidden = !can || !all.length || !enabled; if (box.hidden) return;
    const was = box.querySelector('details')?.open, d = doc.createElement('details'), s = doc.createElement('summary'), row = doc.createElement('div');
    d.open = !!was; s.textContent = T('Palabras omitidas (', 'Ignored words (') + all.length + ')';
    for (const w of all) { const b = doc.createElement('button'); b.type = 'button'; b.textContent = w; b.setAttribute('aria-label', T('Volver a marcar «', 'Mark “') + w + T('»', '” again')); b.addEventListener('click', () => setWord(w, false)); row.append(b); }
    const hint = doc.createElement('p'); hint.className = 'setting-hint'; hint.textContent = T('Toca una para que se vuelva a marcar.', 'Tap one to mark it again.');
    d.append(s, hint, row); box.replaceChildren(d);
  }
  root.addEventListener('guionero-settings-rendered', renderOmitted);

  function setEnabled(on) {
    enabled = on !== false;
    if (!can) return;
    if (enabled) { load(); if (engine) checkAll(); } else { close(); for (const l of [...marks.keys()]) clearLine(l); pending.clear(); }
    renderOmitted();
  }
  let loading = null;
  function load() {
    if (loading) return loading;
    loading = (async () => {
      const get = async (f, kind) => { const r = await fetch('./ortografia/' + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r[kind](); };
      const [es, eng, vos, lists, others] = await Promise.all([get('es.bin', 'arrayBuffer'), get('en.bin', 'arrayBuffer'), get('vos.bin', 'arrayBuffer'), get('frecuentes.txt', 'text'), get('otros.txt', 'text')]);
      engine = create({ es: openDict(es), en: openDict(eng), vos: openDict(vos) }, { ...readLists(lists), others: readOthers(others), tildes: root.GuioneroTildes });
      highlight = new root.Highlight(); root.CSS.highlights.set('guionero-ortografia', highlight);
      accents = new root.Highlight(); root.CSS.highlights.set('guionero-tildes', accents);
      script.spellcheck = false; // El del teléfono solo mira la línea donde se escribe y no conoce lo omitido.
      env.ignored = new Set(omitted()); watch(); listen(); readCast(); checkAll();
    })().catch(err => { loading = null; console.warn('Guionero: el corrector no pudo abrir sus diccionarios', err); });
    return loading;
  }

  root.GuioneroOrtografia = Object.freeze({
    ...core, setEnabled, mergeWords, omitted, setWord,
    // Con el corrector propio en marcha, el del navegador se apaga para no subrayar dos veces.
    active: () => !!engine,
    marked: () => [...script.querySelectorAll('.script-line')].flatMap(l => (marks.get(l) || []).map(m => m.token.raw)),
    busy: () => !engine || pending.size > 0 || !!castTimer
  });
  if (can) { const start = () => { let on = true; try { on = JSON.parse(store().getItem('guionero_app_preferences_v1') || '{}').spellcheck !== false; } catch (_) {} setEnabled(on); }; if ($('guioneroSplash')) root.addEventListener('guionero-listo', () => root.setTimeout(start, 50), { once: true }); else start(); }
})(typeof window !== 'undefined' ? window : null);
