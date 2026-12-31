/* Guionero · tildes que dependen de la frase.
 *
 * «Tu» y «tú», «esta» y «está», «practica» y «práctica» existen las dos: que falte la tilde solo se sabe por lo que hay alrededor. Aquí están
 * las reglas para los casos claros; con la duda, no se dice nada. Lo usa guionero-ortografia.js y funciona también en Node (para probarlo).
 *
 * fix(lista, i, texto, es, rango) → la palabra con su tilde, o '' si está bien.
 *   lista: palabras del texto ({ word, start, end }) · es: diccionario español · rango: Map palabra → orden de uso
 */
(function (root) {
  'use strict';
  const flat = w => w.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');
  const set = s => new Set(s.split(/\s+/).filter(Boolean));
  const PREP = set('a de en por para con sin sobre contra hacia hasta desde entre ante tras según');
  const CLITIC = set('me te se le les nos os');
  const ASK = { que: 'qué', como: 'cómo', cuando: 'cuándo', donde: 'dónde', adonde: 'adónde', quien: 'quién', quienes: 'quiénes', cual: 'cuál', cuales: 'cuáles', cuanto: 'cuánto', cuanta: 'cuánta', cuantos: 'cuántos', cuantas: 'cuántas' };
  // «No sé cómo», «dime dónde», «pregúntale quién».
  const WONDER = set('mira mire miren veremos verás verán sé se sabe sabes saben sabemos sabía sabías supe supo saber dime dinos dile dígame díganme dígale cuéntame cuéntale cuéntanos explícame explícale explica explicar explicarte enséñame muéstrame pregunto pregunta pregúntale pregúntate preguntan preguntaba preguntar preguntarle preguntó entiendo entiende entiendes entender entendí entendía imagino imagina imaginas adivina averiguar averigua averigüe ver veamos descubrir descubre descubrí');
  const NOT_NOUN_S = set('crisis autobús bus tesis dosis virus análisis oasis chasis atlas país mes dios interés jersey gas lunes martes miércoles jueves viernes tris estrés arnés compás paraguas cumpleaños parabrisas rascacielos sacacorchos campus corpus bus tenis pubis pelvis más tres dos seis inglés francés portugués japonés revés bíceps abrelatas lavaplatos microondas anís gris feliz fénix plus antes después además entonces menos apenas es');
  const NOT_STE = set('este oeste noreste noroeste sureste suroeste chiste traste contraste poste ajuste coste desgaste triste celeste existe insiste consiste resiste peste baste baste reajuste desajuste');
  const FEM_O = set('mano foto moto radio polio libido');
  const DET_M = set('el un del al este ese aquel mi tu su otro cada primer tercer ningún algún nuestro mismo buen gran último próximo nuevo único dicho');
  const DET_F = set('una esta esa aquella nuestra otra cada ninguna alguna primera buena gran última próxima nueva única dicha misma');
  const SUBJECT = set('él ella usted nadie alguien');
  const PAST = set('ayer anoche anteayer');
  // Las dos escrituras valen («periodo» y «período»), o la palabra sin tilde es igual de normal.
  const BOTH = set('solo solos sola solas periodo periodos video videos austriaco austriacos austriaca icono iconos cardiaco cardiaca policiaco policiaca olimpiada olimpiadas maniaco maniaca zodiaco utopia agria agrias subsidiaria subsidiarias continuo continuos continua continuas clinica');
  const NOT_PAST = set('bajo junto justo medio centro radio largo corto claro chino romano griego tinto rojo primo hermano santo negro blanco loco vivo muerto modelo pedro marco paso caso dibujo juego plano tomo cargo');
  const ALWAYS = set('frio ademas ingles frances numero linea genero ejercito estara estaras estaran sera seras seran hara haras haran podra podras podran tendra tendras tendran habra vera veras veran ira iran dira diras diran pondra querra sabra vendra saldra debera sabras tomara daran dara estare tenias tenian hacias hacian veniamos teniamos haciamos sabias sabian querias podias debias decias decia vivia creia queria podia debia salia seguia servia sentia reia oia caia leia traia pedia perdia ponia');
  const TIL = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú' };

  function create(es, rank) {
    // Las formas con tilde que existen de una palabra: { aguda, llana, esdrujula }.
    const cache = new Map();
    function forms(w) {
      let out = cache.get(w); if (out) return out;
      out = { last: '', inner: '' };
      if (/^[a-zñü]{3,}$/.test(w)) {
        const at = [...w].map((c, i) => TIL[c] ? i : -1).filter(i => i >= 0);
        at.forEach((i, k) => { const t = w.slice(0, i) + TIL[w[i]] + w.slice(i + 1); if (es.has(t)) { if (k === at.length - 1) out.last = t; else out.inner = t; } });
      }
      cache.set(w, out); return out;
    }
    const verbO = w => /[^aeiou]o$|[ei]o$/.test(w) && !!forms(w).last;

    return function fix(list, i, text) {
      const t = list[i], w = t.word.toLocaleLowerCase('es');
      if (w !== flat(w) || t.odd || (!t.first && t.word.charAt(0) !== w.charAt(0) && /\p{Ll}/u.test(t.word))) return ''; // Con mayúscula en medio de la frase: un nombre (Vera, Leia).
      const open = (a, b) => !/[^\s"'«»“”‘’*_-]/.test(text.slice(a, b)); // Entre estas dos palabras no hay coma, punto ni signo.
      const at = k => { const lo = Math.min(i, k), hi = Math.max(i, k); if (!list[k]) return ''; for (let j = lo; j < hi; j++) if (!open(list[j].end, list[j + 1].start)) return ''; return list[k].word.toLocaleLowerCase('es'); };
      const p = at(i - 1), p2 = p && at(i - 2), n = at(i + 1), n2 = n && at(i + 2);
      const before = text.slice(i ? list[i - 1].end : 0, t.start), after = text.slice(t.end, list[i + 1] ? list[i + 1].start : text.length);
      const rest = text.slice(t.end), ends = /^[^.!?…]*([.!?…])/.exec(rest)?.[1] || '';
      // ¿Esta palabra abre la pregunta o la exclamación? Con «¿», o sin él si la frase acaba en «?».
      const mark = k => { const s = text.slice(k ? list[k - 1].end : 0, list[k].start); return /[¿¡]/.exec(s)?.[0] || ''; };
      let asks = mark(i) || (p && (PREP.has(p) || /^(?:y|pero|entonces|pues|o)$/.test(p)) ? mark(i - 1) : '');
      const said = text.slice(0, t.start), opened = said.lastIndexOf('¿') > Math.max(said.lastIndexOf('.'), said.lastIndexOf('?'), said.lastIndexOf('!'));
      // «Como estas, Jeff?»: la coma final solo llama a alguien.
      const phrase = ends ? rest.slice(0, rest.indexOf(ends)) : '', plain = !/[¿¡;:]/.test(phrase) && !/,/.test(phrase.replace(/,\s*\S+(?:\s+\S+)?$/, ''));
      if (!asks && !opened && !p && ends === '?' && plain) asks = '¿';
      if (!asks && !p && ends === '!' && plain && !/[¡]/.test(said.slice(said.search(/[^.!?…]*$/)))) asks = '¡';
      if (!asks && !opened && p && (PREP.has(p) || p === 'y') && !p2 && ends === '?' && plain) asks = '¿';
      const infinitive = /[aeií]r(?:me|te|se|l[aeo]s?|nos)*$/.test(n) && n.length > 2 && es.has(n.replace(/(?:me|te|se|l[aeo]s?|nos)+$/, m => es.has(n) ? m : ''));
      const gerund = /(?:ando|iendo|yendo)(?:me|te|se|l[aeo]s?|nos)*$|(?:ándo|iéndo|yéndo)(?:me|te|se|l[aeo]s?|nos)+$/.test(n) && !/^(?:cuando|bando|mando|contrabando|comando|tremendo|estupendo|atuendo)$/.test(n);
      // «No sé que…», «no se como…»: después de esto, lo que sigue es una pregunta.
      const wonders = p && (p === 'se' ? /^(?:no|ya|lo)$/.test(p2) || p2 === 'yo' : p === 'ver' ? p2 === 'a' || p2 === 'vamos' : p === 'sé' ? true : WONDER.has(p));

      switch (w) {
        case 'tu':
          if (!n) return p || /[.!?…,;]/.test(after) || !after.trim() ? 'tú' : '';
          if (/^(?:me|te|lo|le|les|nos|no|ya|también|tambien|tampoco|nunca|siempre|sí|solo|sola|mismo|misma|y|o|eres|vas|has|sabes|estás|que|qué|quién|cómo|ni|crees|dices|hazlo|dime|si|solito|solita|tranquilo|tranquila|quieto|quieta|sigue|a|en|con|por|como|aquí|aqui|ahí|ahi|allí|ahora|hoy|entonces)$/.test(n)) return n === 'sí' && !n2 || n !== 'a' && n !== 'en' && n !== 'con' && n !== 'por' && n !== 'como' ? 'tú' : '';
          if (/ste$/.test(n) && !NOT_STE.has(n) && n.length > 4) return 'tú';
          if (/(?:as|es|ás|és|ías)$/.test(n) && !NOT_NOUN_S.has(n) && (es.has(n.slice(0, -1)) || es.has(flat(n).slice(0, -1)))) return 'tú';
          return '';
        case 'el':
          if (!n) return !after.trim() || /^\s*[.,;:!?…)]/.test(after) ? 'él' : '';
          if (n === 'te' && (!n2 || /^(?:de|verde|negro|con)$/.test(n2))) return '';
          if (t.word === 'el' && /^(?:a|de)$/.test(p) && !/^\p{Lu}/u.test(list[i + 1]?.word || '')) return 'él'; // Con artículo sería «al» o «del».
          if (n === 'y' && n2 === 'ella') return 'él';
          if (/^(?:me|te|se|le|les|nos|es|era|fue|está|estaba|estará|tiene|tenía|tuvo|dice|dijo|decía|quiere|quería|quiso|sabe|sabía|supo|va|iba|ha|había|hizo|hacía|puede|podía|pudo|viene|venía|también|tambien|tampoco|nunca|cree|creía|piensa|vive|vivía|trabaja|llegó|siempre|será|sería|ya|sigue|parece)$/.test(n)) return /^(?:siempre|ya|nunca|también|tambien|tampoco)$/.test(n) && n2 && !/^(?:me|te|se|le|les|lo|la|nos|no|es|está|era|estaba|va|dice|quiere|tiene|sabe|ha|había|fue|hace)$/.test(n2) ? '' : /^(?:es|era|ha|ya|se)$/.test(n) && p === 'todo' ? '' : 'él';
          if (n === 'no' && /^(?:me|te|se|le|les|lo|la|nos|es|era|está|estaba|sabe|quiere|tiene|puede|va|ha|había|fue|hace|quería|sabía|cree|entiende|viene|vino|quiso|dijo)$/.test(n2)) return 'él';
          if (n === 'lo' && n2 && n2 !== 'que') return 'él';
          if (n === 'vino' && /^(?:a|ayer|hoy|anoche|conmigo|corriendo)$/.test(n2)) return 'él';
          return '';
        case 'mi':
          if (!n && PREP.has(p)) return 'mí';
          if (p === 'a' && /^(?:me|no|también|tambien|tampoco|nadie|nunca|sí|ya|todo|eso|esto)$/.test(n)) return 'mí';
          if (p === 'para' && /^(?:es|era|no|fue|sí|eso|esto|que|será|solo)$/.test(n)) return 'mí';
          if (PREP.has(p) && /^(?:mismo|misma)$/.test(n)) return 'mí';
          if (/^(?:a|para|de|sin|contra|por)$/.test(p) && /^(?:en|con|por|para|y|o|pero|cuando|si|que|lo|el|la|un|una|como|porque|desde|hasta)$/.test(n)) return 'mí';
          return '';
        case 'ti': return '';
        case 'si':
          if (/^(?:mismo|misma|mismos|mismas)$/.test(n) && PREP.has(p)) return 'sí';
          if (!n && !p) return /^\s*[.!?…]/.test(after) || (/^\s*,/.test(after) && !/^\s*,\s*(?:por|como|en|a|al|de|con|para|según|después|antes|al|además|efectivamente|realmente|finalmente|entonces|cuando|tras|sin|pese|aunque|luego)\b/i.test(after)) || (!after.trim() && !!before.trim()) ? 'sí' : '';
          if (!n) return /^(?:que|eso|esto|ella|él|claro|ahora|yo|creo|pues|y|o|a|dijo|dice|digo|decir|dime|dije|también|hoy|aquí|un|este|tú|ellos|nosotros)$/.test(p) ? 'sí' : '';
          if (!p && n === 'que' && !/[,;]/.test(before)) return /^(?:es|está|son|eres|me|te|se|nos|le|lo|la|hay|tiene|tienes|puede|puedo|sabe|sabes|era|fue|estás|quiero|vas|va)$/.test(n2) ? 'sí' : '';
          if (/^(?:yo|tú|ella|él|eso|esto|ahora|mí|ti|ellos|ellas|nosotros|usted|ustedes|ese|esa|este)$/.test(p) && !/^(?:no|yo|tú|él|ella|usted|ustedes|ellos|ellas|nosotros|el|un|una|los|las|es|eso|esto|hubiera|fuera|alguien|nadie|algún|alguna)$/.test(n) && !/(?:ara|iera|ase|iese|aras|ieras|aran|ieran)$/.test(n)) return p === 'eso' || p === 'esto' || p === 'mí' || p === 'ti' || CLITIC.has(n) || /^(?:que|puedo|puede|quiero|quiere|sé|sabe|tengo|tiene|soy|estoy|está|voy|va|lo|la|los|las|creo|he|ha|hay)$/.test(n) ? 'sí' : '';
          return '';
        case 'te':
          if (/^(?:un|del|al|este|ese|mucho|su|mi|tu|otro)$/.test(p) || (p === 'el' && (!n || /^(?:de|verde|negro|con|helado|caliente|frío|está|es|rojo)$/.test(n))) || (p === 'de' && /^(?:taza|tazas|bolsa|bolsita|hojas|vaso|hora)$/.test(p2))) return 'té';
          return '';
        case 'de':
          if (/^(?:me|te|le|les|nos)$/.test(p) && !/^(?:acuerdo|frente|cara)$/.test(n)) return 'dé';
          if (p === 'se' && /^(?:que|cuando|no)$/.test(p2) && /^(?:cuenta|por|prisa|la|el|un|una)$/.test(n)) return 'dé';
          return '';
        case 'se':
          if (p === 'no' && !/^(?:le|les|lo|la|los|las|me|te|nos)$/.test(n)) {
            if (!n) return 'sé';
            if (n === 'nada' && (!n2 || /^(?:de|más|al|sobre)$/.test(n2))) return 'sé';
            if (/^(?:que|qué|cómo|como|si|quién|quien|dónde|donde|cuándo|cuál|cual|cuánto|cuanto|cuántos|cuantos|cuántas|cuánta|exactamente|bien|mucho|leer|nadar|cocinar|manejar|bailar|hablar|escribir|hacer|decir|hacerlo|decirte|explicar|explicarlo|usar|dibujar)$/.test(n)) return n === 'si' && n2 === 'no' ? 'sé' : 'sé';
            if (n === 'de' && /^(?:qué|que|dónde|donde|quién|quien|ti|eso|esto|nada)$/.test(n2)) return n2 === 'que' || n2 === 'qué' || n2 !== 'nada' ? 'sé' : '';
          }
          if (p === 'lo' && (!n || /^(?:todo|bien|muy|perfectamente|porque|por|y|pero|desde|de)$/.test(n))) return 'sé';
          if (/^(?:ya|yo|solo|sólo)$/.test(p) && (/^(?:que|qué|cómo|quién|quien|dónde|cuál|cuánto)$/.test(n) || (!n && p !== 'solo'))) return 'sé';
          return '';
        case 'mas':
          if (!p && !(/^\s*$/.test(before) && i === 0 && /^(?:de|que|o|tarde|rápido|tiempo|bien|adelante|allá|fuerte|despacio)$/.test(n)) && !asks) return '';
          return 'más';
        case 'aun':
          if (!n || /^(?:no|sigue|sigo|siguen|queda|quedan|está|están|estoy|estás|hay|falta|faltan|tengo|tiene|tienes|recuerdo|es|soy|eres|somos|puedo|puede|puedes|existe|existen|vive|me|te|se)$/.test(n)) return p === 'ni' || (n === 'no' && n2 === 'siendo') ? '' : 'aún';
          return '';
        case 'este':
          if (p === 'que' && (gerund || /^(?:bien|mal|aquí|ahí|allí|muy|en|lista|sola|contenta|dormida|muerta|viva|segura|loca)$/.test(n)) && !(n === 'en')) return 'esté';
          return '';
        case 'esten': return '';
        case 'esta':
          if (gerund || /^(?:mejor|peor|igual)$/.test(n) && p && !PREP.has(p)) return 'está';
          if (/^(?:la|una|mi|tu|su|esa|esta|otra|toda)$/.test(p2) && /^(?:rota|lista|sola|loca|segura|contenta|muerta|viva|abierta|cerrada|llena|vacía|vacia|limpia|sucia|ocupada|mojada|dormida|despierta|encendida|prendida|apagada|terminada|hecha|puesta|perdida|cansada|enojada|buenísima|preciosa|linda|bonita|fea)$/.test(n)) return 'está';
          if (/^(?:bien|mal|muy|aquí|ahí|allí|allá|el|la|los|las|un|su|mi|tu|todo|tan|más|lleno|así|lejos|cerca|dentro|fuera|arriba|abajo|encima|delante|detrás|en|con|sin|sobre|entre|demasiado|bastante|casi|prohibido|claro|siempre)$/.test(n)) return /^(?:en|con|sin|sobre|entre|siempre|así|casi)$/.test(n) && !p && i > 0 && !asks && n !== 'así' ? '' : n === 'más' && /^(?:que|de)$/.test(p) ? '' : /^(?:a|de|por|para|con|en|toda|y|como)$/.test(p) && !asks ? '' : 'está';
          if (n === 'de' && /^(?:acuerdo|vuelta|moda|pie|viaje|vacaciones|buen|mal|camino|visita|más|regreso)$/.test(n2)) return 'está';
          if (n === 'a' && /^(?:punto|salvo|mi|tu|su|la|las|un|favor|cargo)$/.test(n2) && p !== 'a' && p !== 'de') return 'está';
          if (/[^aeiou]o$|[aei]do$|[ei]o$/.test(n) && !FEM_O.has(n) && !/^(?:no|lo|o|yo|cómo|solo|pero|mismo|cuando)$/.test(n) && !verbO(n)) return PREP.has(p) ? '' : 'está';
          if (/(?:ado|ido|erto|echo|isto|elto|loco|listo|solo|enojado|cansado)$/.test(n) && n !== 'solo') return 'está';
          if (/^(?:cómo|dónde|quién|él|ella|usted|ya|no|donde|aquí|ahí|allí|todavía|aún|también|nunca|siempre|le|les|me|te|nos|se|todo|eso|esto|qué)$/.test(p)) {
            if (!n) return p === 'eso' || p === 'esto' || p === 'aquí' || p === 'ahí' || !/^(?:siempre|nunca|también|eso|le|les|qué)$/.test(p) ? 'está' : '';
            if (/^(?:él|ella|usted|le|les|me|te|nos|se)$/.test(p)) return 'está';
            if (/^(?:cómo|dónde|quién|ya|no|todo|todavía|aún|donde)$/.test(p) && /^(?:tu|tú|mi|usted|él|ella|todo|ese|eso|que|por|para|lista|sola|loca|cansada|enojada|segura|contenta|muerta|viva|disponible|triste|feliz|permitido|nadie)$/.test(n)) return 'está';
          }
          return '';
        case 'estas':
          if (gerund || /^(?:bien|mal|muy|aquí|ahí|allí|allá|tan|seguro|segura|listo|lista|loco|loca|en|con|hecho|hecha|de|solo|sola|triste|feliz|más|tú|cansado|cansada|contento|contenta|enojado|enojada|vivo|viva|muerto|muerta|demasiado|a|loquito|bastante|así)$/.test(n)) return /^(?:en|con|de|a|más|así)$/.test(n) && (!/^(?:cómo|dónde|donde|qué|que|no|ya|tú|si|cuando|siempre|todavía|aún|quién|te|me|le|nos)$/.test(p) || (n === 'de' && !/^(?:acuerdo|vuelta|moda|pie|viaje|vacaciones|buen|mal|camino|regreso)$/.test(n2))) ? '' : 'estás';
          if (/(?:ado|ada|ido|ida)$/.test(n) && !PREP.has(p)) return 'estás';
          if (/^(?:tu|tú)$/.test(p) || (!n && (/^(?:cómo|dónde|donde|no|ya|qué|quién|que|si)$/.test(p) || (p === 'como' && ends === '?')))) return 'estás';
          return '';
        case 'papa': if (/^(?:mi|tu|su)$/.test(p) || (!p && !n && (i > 0 || /[,!?]/.test(after)))) return 'papá'; return '';
        case 'mama': if (/^(?:mi|tu|su)$/.test(p) || (!p && !n && (i > 0 || /[,!?]/.test(after)))) return 'mamá'; return '';
        case 'papas': if (/^(?:mis|tus|sus)$/.test(p) && !/^(?:fritas|con)$/.test(n)) return 'papás'; return '';
        case 'hacia':
          if (/^(?:me|te|se|le|les|lo|la|nos|no|ya|él|ella|que|qué|siempre|nunca|quién|quien|yo)$/.test(p) || /^(?:calor|frío|tiempo|falta|mucho|años|mucha|meses|días|gracia|daño|caso|sol|viento)$/.test(n)) return /^(?:que|no|ya|siempre)$/.test(p) && /^(?:el|la|los|las|un|una|ti|mí|él|ella|donde|dónde|abajo|arriba|atrás|adelante|allá|aquí)$/.test(n) ? '' : 'hacía';
          return '';
        case 'sabia': if (/^(?:no|yo|ya|lo|él|ella|nadie|se|siempre|te|me|usted|quién|que|qué)$/.test(p) || /^(?:que|qué|cómo|quién|dónde|lo)$/.test(n)) return 'sabía'; return '';
        case 'seria': if (/^(?:qué|cómo|no|eso|esto|cuál|cual|me|te|le|nos|ya|él|ella|que|quién|lo|yo|así|también)$/.test(p) && !/^(?:muy|tan)$/.test(p) || /^(?:un|una|el|la|los|mejor|bueno|buena|genial|lo|posible|increíble|más|mi|tu|su|capaz|bonito|fácil|difícil|perfecto|raro|imposible|injusto|justo|suficiente|necesario|ideal)$/.test(n)) return 'sería'; return '';
        case 'tenia': return /^(?:la|una|las|de)$/.test(p) && !/^(?:que|un|una)$/.test(n) ? '' : 'tenía';
        case 'venia': return /^(?:la|una|su|con)$/.test(p) ? '' : 'venía';
        case 'rio': if (DET_M.has(p) || /^(?:los|unos)$/.test(p)) return 'río'; if (p === 'se') return 'rió'; return '';
        case 'porque':
          if (asks === '¿') return 'por qué';
          if (wonders && p !== 'ver') return 'por qué';
          if (/^(?:el|un|algún|ningún)$/.test(p)) return 'porqué';
          return '';
      }

      if (Object.hasOwn(ASK, w)) {
        if (w === 'que') {
          if (asks === '¿' && !/^(?:no|si|sí|ya|yo|tú|él|ella|el|la|los|las|usted|ustedes|ahora|también|tambien|quién|cómo|cuándo|dónde)$/.test(n)) return p && !PREP.has(p) && !/^(?:y|pero|entonces|pues|o)$/.test(p) ? '' : 'qué';
          if (asks === '¡' && !p && (/^(?:bonito|bonita|lindo|linda|bueno|buena|bien|mal|malo|mala|rico|rica|risa|pena|miedo|asco|horror|locura|susto|guapo|guapa|loco|raro|rara|difícil|fácil|gusto|vergüenza|suerte|lástima|divertido|emoción|alegría|hermoso|hermosa|triste|feo|fea|calor|frío|grande|rápido|pesado|tonto|tonta|idiota|barbaridad|maravilla|sorpresa|increíble|cansado|cansada|dolor|hambre|sueño|tal|cosa|cosas|gran|buen|genial|día|vida|noche)$/.test(n) || /ísim[oa]s?$/.test(n))) return 'qué';
          if ((wonders || p === 'en') && infinitive && !/^(?:ayer|cualquier|mujer|hogar|lugar|mar|par|ser|haber|azúcar|dólar|militar|popular|particular|similar|taller)$/.test(n) && !/^\p{Lu}/u.test(list[i + 1].word)) return 'qué';
          if (!n && ends === '?' && p) return 'qué';
          if (/^(?:tú|tu)$/.test(p) && ends === '?') return 'qué';
          if (p === 'sé' && p2 === 'no') return 'qué';
          if (p === 'se' && p2 === 'no' && /^(?:es|hacer|decir|pasa|pasó|hora|quiere|quieres|tiene|tienes|pensar|más|le|te|me|día|voy)$/.test(n)) return 'qué';
          if (/^(?:dime|dinos|dígame|explícame|cuéntame|adivina|entiendo|pregunto)$/.test(p) && /^(?:es|pasa|pasó|quieres|quiere|tienes|tiene|te|le|haces|hiciste|hizo|viste|sabes|ves|significa|piensas)$/.test(n)) return 'qué';
          if (p === 'ver' && /^(?:a|que|vamos)$/.test(p2) && /^(?:es|pasa|tal|tienes|tiene|dice|hay|haces|hace|sale|te|le|me|tan)$/.test(n)) return 'qué';
          return '';
        }
        if (asks === '¿') {
          if (p && !PREP.has(p) && !/^(?:y|pero|entonces|pues|o)$/.test(p)) return '';
          if (w === 'como' && /^(?:un|una|si|el|la|los|las|yo|tú|él|ella|cuando|en|cuál|qué|quién|de)$/.test(n) && !/^(?:de|en)$/.test(n)) return '';
          if (w === 'cuando' && /(?:as|es|a|e|an|en)$/.test(n) && forms(n).last === '' && /(?:gas|gues|ngas|gan|quieras|puedas|seas|veas|llegues|termines|acabes)$/.test(n)) return '';
          return ASK[w];
        }
        if (asks === '¡' && !p && !/^(?:un|una|si|el|la|los|las|yo|tú|él|ella)$/.test(n) && w !== 'cuando' && w !== 'donde' && w !== 'quien') return ASK[w];
        if (wonders && !(w === 'como' && /^(?:un|una|si|el|la|yo|tú|él|ella)$/.test(n) && p !== 'sé') && !(w === 'cuando' && p !== 'sé' && p !== 'sabes' && p !== 'dime') && !(p === 'ver' && w === 'como' && p2 !== 'a' && p2 !== 'vamos')) return p === 'explica' && w === 'como' ? '' : ASK[w];
        return '';
      }

      if (w.length < 4 || BOTH.has(w)) return '';
      const f = forms(w); if (!f.last && !f.inner) return '';
      // «El publico», «mi ultimo video», «en la practica»: detrás de un artículo va el nombre, no el verbo.
      if (f.inner && /os?$/.test(w) && (DET_M.has(p) || (/s$/.test(w) && /^(?:los|unos|mis|tus|sus|estos|esos|otros|muchos|varios|algunos|dos|tres|cuatro)$/.test(p)) || (p === 'lo' && /^(?:ultimo|único|unico|proximo|publico|practico|logico)$/.test(w))) && (rank.get(f.inner) ?? 1e6) < (rank.get(w) ?? 1e6) * 4) return f.inner;
      if (f.inner && /as?$/.test(w) && (DET_F.has(p) || ((p === 'la' || p === 'las') && PREP.has(p2)) || (/^(?:mi|tu|su|mis|tus|sus|las|unas|estas|esas|otras)$/.test(p) && (p !== 'las' || PREP.has(p2)))) && (rank.get(f.inner) ?? 1e6) < (rank.get(w) ?? 1e6) * 4) return f.inner;
      // «Ademas», «sera», «ingles», «numero»: sin tilde casi nadie las usa de verdad.
      const best = [f.last, f.inner].filter(Boolean).sort((a, b) => (rank.get(a) ?? 1e6) - (rank.get(b) ?? 1e6))[0];
      if (ALWAYS.has(w)) return best;
      if (/^ultim[oa]s?$/.test(w) && (/^(?:por|la|las|lo|los)$/.test(p))) return f.inner;
      // «Ella hablo», «se quedo», «ayer llego», «yo hable con él»: pasado.
      if (f.last && /o$/.test(w)) {
        if (p === 'se' && p2 !== 'no' || p === 'se' && !/^(?:que|como|si)$/.test(n)) return f.last;
        if (SUBJECT.has(p) && !(p === 'usted')) return f.last;
        if (/^(?:me|te|le|les|lo|la|los|las|nos)$/.test(p) && (SUBJECT.has(p2) || PAST.has(p2))) return f.last;
        if (PAST.has(p) || (p2 === 'se' && CLITIC.has(p))) return f.last;
        // «El video quedo bien»: detrás de un nombre no va «yo quedo».
        if ((rank.get(f.last) ?? 1e6) * 2 < (rank.get(w) ?? 1e6) && t.word === w && !NOT_PAST.has(w) && n && p.length > 2 && !PREP.has(p) && (/^(?:el|la|mi|tu|su|un|una|este|esta|ese|esa)$/.test(p2) || /^(?:el|la|mi|tu|su|un|una|este|esta|ese|esa)$/.test(at(i - 3)))) return f.last;
        // «Enma llego tarde»: detrás de un nombre propio.
        if (p && i > 0 && /^\p{Lu}\p{Ll}/u.test(list[i - 1].word) && t.word === w && !NOT_PAST.has(w) && (rank.get(f.last) ?? 1e6) < (rank.get(w) ?? 1e6) && (!list[i - 1].first || !es.has(p)) && n && !/^(?:de|y|o|del)$/.test(n)) return f.last;
      }
      const past = /e$/.test(w) && f.last && [w.slice(0, -1), w.replace(/gue$/, 'g'), w.replace(/que$/, 'c'), w.replace(/ce$/, 'z')].some(r => r !== w && es.has(r + 'ar'));
      if (past && !NOT_PAST.has(w) && /^(?:me|te|le|les|nos)$/.test(p) && !/^(?:que|no|cuando|aunque|como|donde|si|quien|ojalá|quizás|quizá|tal|vez|nunca|ni|jamás|cual|cualquiera|se|me|te|para|mientras|hasta|y|o|él|ella|usted|alguien|nadie)$/.test(p2) && !/^(?:que|cuando|aunque|para|ojalá)$/.test(at(i - 3))) return f.last;
      if (past && ((p === 'yo' && !/^(?:que|cuando|aunque|si|como|donde|quizás|tal|ojalá)$/.test(p2)) || PAST.has(p) || (/^(?:me|te|le|les|lo|la|los|las|nos)$/.test(p) && (p2 === 'yo' || PAST.has(p2)) && !/^(?:que|aunque|cuando)$/.test(at(i - 3))))) return f.last;
      return '';
    };
  }

  const api = { create };
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GuioneroTildes = api;
})(typeof window !== 'undefined' ? window : null);
