#!/usr/bin/env python3
"""Crea ortografia/es.bin, en.bin, vos.bin y frecuentes.txt para el corrector de Guionero.

Uso (en una carpeta vacía, con internet):
  npm i dictionary-es dictionary-es-do dictionary-es-mx dictionary-es-ar dictionary-es-co dictionary-es-cl \\
        dictionary-es-pe dictionary-es-ve dictionary-es-pr dictionary-es-us dictionary-en dictionary-en-gb
  descarga es_50k.txt y en_50k.txt de github.com/hermitdave/FrequencyWords (content/2018)
  python3 RUTA/scripts/ortografia/crear.py CARPETA
Licencias y autores: ortografia/LICENCIAS.md.

Formato .bin: grafo de palabras mínimo (DAWG). «GDW1», nº de letras (u16), letras (u16 cada una), nº de aristas (u32)
y aristas (u32): bits 0-6 letra, bit 7 última hermana, bit 8 fin de palabra, bits 9-31 primera arista del destino (0 = nada).
La arista 0 no se usa; la raíz empieza en la 1.
"""
import os, re, struct, sys, unicodedata

here = os.path.dirname(os.path.abspath(__file__)); src = sys.argv[1]; out = os.path.join(here, '..', '..', 'ortografia')
ES = ['es-ar', 'es-do', 'es-mx', 'es-co', 'es-cl', 'es-pe', 'es-ve', 'es-pr', 'es-us']; EN = ['en', 'en-gb']

def expand(name):
    base = os.path.join(src, 'node_modules', 'dictionary-' + name)
    P, S, only = {}, {}, None
    for line in open(base + '/index.aff', encoding='utf8'):
        f = line.split()
        if len(f) >= 2 and f[0] == 'ONLYINCOMPOUND': only = f[1]
        if len(f) < 4 or f[0] not in ('PFX', 'SFX'): continue
        table = P if f[0] == 'PFX' else S
        if len(f) == 4 and f[2] in 'YN' and f[3].isdigit(): table[f[1]] = (f[2] == 'Y', []); continue
        add, _, cont = f[3].partition('/')
        cond = f[4] if len(f) > 4 else '.'
        table[f[1]][1].append(('' if f[2] == '0' else f[2], '' if add == '0' else add, re.compile('^' + cond if table is P else cond + '$'), cont))
    def suffixed(w, flags, depth=0):
        res = [(w, None)]
        for fl in flags:
            cross, rules = S.get(fl, (0, ()))
            for strip, add, cond, cont in rules:
                if (strip and not w.endswith(strip)) or not cond.search(w): continue
                n = w[:len(w) - len(strip)] + add; res.append((n, cross))
                if cont and depth < 1: res += [(m, cross) for m, _ in suffixed(n, cont, depth + 1)[1:]]
        return res
    words = set()
    for line in open(base + '/index.dic', encoding='utf8').read().split('\n')[1:]:
        w, _, fl = line.split('\t')[0].strip().partition('/'); fl = fl.split(' ')[0]
        if not w or (only and only in fl): continue
        forms = suffixed(w, fl); words.update(n for n, _ in forms)
        for f in fl:
            cross, rules = P.get(f, (0, ()))
            for n, c in forms:
                if c is not None and not (cross and c): continue
                for strip, add, cond, _ in rules:
                    if (not strip or n.startswith(strip)) and cond.search(n): words.add(add + n[len(strip):])
    return words

clean = lambda ws: {w for w in ws if re.fullmatch(r"[A-Za-zÁÉÍÓÚÜÑáéíóúüñàèìòùâêîôûäëïöçãõåøæœß]+(?:['-][A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)*'?", w) and len(w) < 32}
flat = lambda w: ''.join(c for c in unicodedata.normalize('NFD', w) if c != '\u0301')
es = clean(expand('es')); en = clean(set().union(*map(expand, EN)))
extras = {w for l in open(here + '/extras.txt', encoding='utf8') if not l.startswith('#') for w in l.split()}
es |= extras
# De los demás países entra todo, menos lo que sin tilde solo está bien donde se dice «vos» («hablame», «callate»): va aparte.
rest = clean(set().union(*map(expand, ES))) - es
tilded = {flat(w) for w in es if flat(w) != w}
vos = {w for w in rest if w in tilded}
es |= rest - vos
freq = {k: [l.split()[0] for l in open(os.path.join(src, k + '.freq'), encoding='utf8') if l.strip()] for k in ('es', 'en')}
rank = {k: {w: i for i, w in enumerate(v)} for k, v in freq.items()}

# Verbo + pronombres («vámonos», «olvídelo») y diminutivos («gatito»): las que de verdad se usan, para poder sugerirlas.
# guionero-ortografia.js acepta además las demás con las mismas reglas.
ENC = re.compile(r'^(.{2,}?)((?:me|te|se|nos|os|lo|la|le|los|las|les){1,2})$')
MONO = {'pon', 'da', 'di', 'haz', 'sal', 'ten', 'ven', 've', 'sé', 'del', 'den', 'dé', 've'}
def enclitic(w):
    m = ENC.match(w)
    if not m: return False
    stem, plain = m.group(1), flat(m.group(1))
    if stem != plain: return plain in es or (m.group(2).startswith(('nos', 'se')) and plain + 's' in es)
    return stem in MONO or any(stem[:i] + a + stem[i + 1:] in es for i, c in list(enumerate(stem))[-2:] for v, a in zip('aeiou', 'áéíóú') if c == v)
def small(w):
    m = re.match(r'^(.{2,}?)(?:(ec|c)?it|ot|az)([oa]s?|e)$', w)
    if not m: return False
    b = m.group(1); b2 = b[:-1] if b.endswith('gu') else b[:-2] + 'c' if b.endswith('qu') else b
    return any(x + e in es for x in (b, b2) for e in ('o', 'a', 'e', '', 'os', 'as'))
known = lambda w: w in es or w in en or w.capitalize() in en
found = {w for w in freq['es'][:50000] if re.fullmatch('[a-záéíóúüñ]{4,}', w) and not known(w) and (enclitic(w) or small(w))}
# Una forma sin tilde muy usada no es correcta por parecerse a una regla.
accented = {}
for w in es:
    if flat(w) != w: accented.setdefault(flat(w), []).append(w)
found = {w for w in found if w not in accented}
es |= found
# Palabras inglesas que en español son una tilde olvidada («precision», «television»): depende del resto de la línea.
doubt = sorted(w for w in en if w not in es and w in accented and min(rank['es'].get(a, 99999) for a in accented[w]) < 15000)
print('es', len(es), 'en', len(en), '| añadidas', len(found), sorted(found)[:40], '| dudosas', len(doubt), doubt[:60], '| vos', len(vos), sorted(vos)[:30])

def dawg(words, path):
    # Construcción incremental sobre la lista ordenada.
    nodes, register, stack = [{}], {}, []
    final = set()
    def freeze(down):
        while len(stack) > down:
            parent, ch, child = stack.pop()
            key = (child in final, tuple(sorted(nodes[child].items())))
            if key in register: nodes[parent][ch] = register[key]
            else: register[key] = child
    prev = ''
    for w in sorted(words):
        n = 0
        while n < min(len(w), len(prev)) and w[n] == prev[n]: n += 1
        freeze(n)
        node = stack[-1][2] if stack else 0
        for ch in w[n:]:
            nodes.append({}); nodes[node][ch] = len(nodes) - 1; stack.append((node, ch, len(nodes) - 1)); node = len(nodes) - 1
        final.add(node); prev = w
    freeze(0)
    letters = sorted({c for w in words for c in w}); code = {c: i for i, c in enumerate(letters)}; assert len(letters) < 128
    place, order, size, todo = {}, [], 1, [0]
    while todo:
        n = todo.pop()
        if n in place or not nodes[n]: continue
        place[n] = size; order.append(n); size += len(nodes[n]); todo += nodes[n].values()
    edges = [0] * size
    for n in order:
        kids = sorted(nodes[n].items(), key=lambda k: code[k[0]])
        for i, (ch, child) in enumerate(kids):
            edges[place[n] + i] = code[ch] | (128 if i == len(kids) - 1 else 0) | (256 if child in final else 0) | (place.get(child, 0) << 9)
    data = b'GDW1' + struct.pack('<H', len(letters)) + b''.join(struct.pack('<H', ord(c)) for c in letters)
    if len(data) % 4: data += b'\0' * (4 - len(data) % 4)
    data += struct.pack('<I', size) + struct.pack('<%dI' % size, *edges)
    open(path, 'wb').write(data); print(path, len(data), 'bytes', size, 'aristas')
os.makedirs(out, exist_ok=True)
dawg(es, os.path.join(out, 'es.bin')); dawg(en, os.path.join(out, 'en.bin')); dawg(vos, os.path.join(out, 'vos.bin'))
common = lambda k, words, n: ' '.join([w for w in freq[k] if w in words and len(w) > 1][:n])
open(os.path.join(out, 'frecuentes.txt'), 'w', encoding='utf8').write(common('es', es, 20000) + '\n' + common('en', en, 9000) + '\n' + ' '.join(doubt) + '\n')
