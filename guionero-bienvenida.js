/* Guionero · bienvenida para quien entra por primera vez.
 *
 * Cuatro pasos cortos: qué vas a escribir, cómo funciona Guionero, cómo lo quieres ver, y tu primer guion ya con nombre y,
 * si se quiere, con una guía escrita entre corchetes (no cuenta en la duración).
 *
 * Solo sale en una cuenta sin nada escrito. Con cuenta de Google espera a que termine de traer los guiones: quien ya tenía
 * los suyos no la ve en su otro dispositivo. Después queda en Ayuda (y en Cuenta) como un repaso que no toca el guion.
 * Con un navegador manejado por un programa (las pruebas automáticas) no sale sola.
 */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const en = () => document.documentElement.lang === 'en';
  const t = (es, eng) => en() ? eng : es;
  const make = (tag, props = {}, ...kids) => { const el = Object.assign(document.createElement(tag), props); el.append(...kids.filter(Boolean)); return el; };
  const SEEN = 'guionero_bienvenida';
  const library = () => window.GuioneroProjectLibraryAPI;
  const seenKey = () => { const uid = window.GuioneroAccount?.user?.()?.uid; return uid ? SEEN + ':' + uid : SEEN; };
  const seen = () => { try { return !!localStorage.getItem(seenKey()); } catch { return true; } };
  const markSeen = () => { try { localStorage.setItem(seenKey(), '1'); } catch { /* sin memoria: saldrá otra vez, y se puede omitir */ } };

  // Qué se escribe y qué guía le toca (las de Herramientas → Estructura).
  const KINDS = [
    ['youtube-long', 'Un video de YouTube', 'A YouTube video', 'Mi primer video', 'My first video'],
    ['shorts', 'Un Short o un reel', 'A Short or reel', 'Mi primer Short', 'My first Short'],
    ['guionero', 'Un corto o una escena', 'A short film or scene', 'Mi primera escena', 'My first scene'],
    ['', 'Otra cosa', 'Something else', 'Mi primer guion', 'My first script']
  ];
  const icon = name => { const i = make('i', { className: 'gw-icon' }); i.style.setProperty('--gi', 'var(--gi-' + name + ')'); i.setAttribute('aria-hidden', 'true'); return i; };
  let box = null, before = null, at = 0, steps = [];
  const answers = { kind: 'youtube-long', first: true, bring: false, guide: true, name: '' };

  function choices(name, label, options, value, pick) {
    const group = make('fieldset', { className: 'gw-choices' }, make('legend', { textContent: label }));
    for (const [v, text, small, mark] of options) {
      const input = make('input', { type: 'radio', name: 'gw-' + name, value: String(v), checked: v === value });
      input.addEventListener('change', () => pick(v));
      group.append(make('label', {}, input, mark && icon(mark), make('span', {}, make('b', { textContent: text }), small && make('small', { textContent: small }))));
    }
    return group;
  }

  /* ---------- Los pasos ---------- */
  function stepYou() {
    return {
      title: t('¡Te damos la bienvenida a Guionero!', 'Welcome to Guionero!'),
      lead: t('Dos preguntas y te dejamos todo listo para escribir.', 'Two questions and everything is ready for you to write.'),
      body: () => [
        choices('kind', t('¿Qué vas a escribir?', 'What are you going to write?'), KINDS.map(k => [k[0], t(k[1], k[2])]), answers.kind, v => { answers.kind = v; }),
        choices('first', t('¿Es tu primer guion?', 'Is this your first script?'), [[true, t('Sí, estoy empezando', 'Yes, I am starting out')], [false, t('No, ya he escrito antes', 'No, I have written before')]], answers.first, v => { answers.first = v; answers.guide = v; })]
    };
  }
  const line = (type, text) => make('p', { className: 'gw-line gw-' + type, textContent: text });
  function stepHow() {
    const views = {
      script: [t('Script: aquí escribes', 'Script: where you write'),
        t('Al terminar una línea, Enter te ofrece la que sigue: escena, acción, personaje o diálogo. Guionero pone el formato y te dice cuánto dura.', 'When you finish a line, Enter offers the next one: scene, action, character or dialogue. Guionero does the formatting and tells you how long it runs.'),
        () => make('div', { className: 'gw-page' }, line('scene', t('INT. CUARTO - NOCHE', 'INT. BEDROOM - NIGHT')), line('action', t('La laptop se enciende sola.', 'The laptop turns on by itself.')), line('character', 'JEFF'), line('dialogue', t('¿Tú viste eso?', 'Did you see that?')))],
      node: [t('Node: el mapa de tu guion', 'Node: the map of your script'),
        t('Cada página es una tarjeta. Une imágenes a la página donde van y cambia el orden sin perder nada.', 'Each page is a card. Connect images to the page they belong to and change the order without losing anything.'),
        () => make('div', { className: 'gw-nodes' }, make('span', { className: 'gw-node gw-img' }, icon('image')), make('i', { className: 'gw-wire' }), make('span', { className: 'gw-node', textContent: t('Página 1', 'Page 1') }), make('i', { className: 'gw-wire' }), make('span', { className: 'gw-node', textContent: t('Página 2', 'Page 2') }))],
      paint: [t('Paint: dibuja lo que imaginas', 'Paint: draw what you imagine'),
        t('Un lienzo para tus bocetos y tu storyboard. Lo que dibujas puede salir en el guion, en la línea que tú digas.', 'A canvas for your sketches and storyboard. What you draw can appear in the script, on the line you choose.'),
        () => { const d = make('div', { className: 'gw-canvas' }); d.innerHTML = '<svg viewBox="0 0 220 96" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 80h184M52 80V42h70v38M60 50h54v22H60zM150 80V58l14-12 14 12v22M87 42V26M78 26h18"/><circle cx="190" cy="22" r="9"/></svg>'; return d; }]
    };
    return {
      title: t('Así funciona', 'How it works'),
      lead: t('Tu guion tiene tres vistas. Tócalas para conocerlas.', 'Your script has three views. Tap them to get to know them.'),
      body: () => {
        const tabs = make('div', { className: 'gw-tabs' }), stage = make('div', { className: 'gw-stage' });
        const show = key => {
          const [head, text, art] = views[key];
          tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === key)));
          stage.replaceChildren(art(), make('b', { textContent: head }), make('p', { textContent: text }));
        };
        for (const [key, label] of [['script', 'Script'], ['node', 'Node'], ['paint', 'Paint']]) {
          const b = make('button', { type: 'button' }, icon(key), label); b.dataset.view = key;
          b.addEventListener('click', () => show(key)); tabs.append(b);
        }
        stage.setAttribute('aria-live', 'polite');
        show('script');
        return [tabs, stage];
      }
    };
  }
  function stepLook() {
    const setTheme = dark => { if ((document.body.dataset.theme === 'dark') !== dark) $('themeBtn')?.click(); };
    const account = !!window.GuioneroAccount?.user?.();
    const safe = [
      ['save', account ? t('Se guarda solo en tu cuenta de Google, en cada pausa.', 'It saves by itself to your Google account, every time you pause.') : t('Se guarda solo en este navegador, mientras escribes.', 'It saves by itself in this browser, as you write.')],
      account && ['cloud', t('Empiezas en la computadora y sigues en el teléfono, con la misma cuenta.', 'Start on your computer and carry on from your phone, with the same account.')],
      ['book', t('Si borras algo sin querer, está en Herramientas → Versiones anteriores.', 'If you delete something by mistake, it is in Tools → Previous versions.')],
      ['share', document.body.classList.contains('guionero-desk') ? t('En Archivo lo exportas en PDF, EPUB o para Final Draft.', 'Export it from Archivo as PDF, EPUB or for Final Draft.') : t('Con Exportar lo sacas en PDF, EPUB o para Final Draft.', 'Use Export to get it as PDF, EPUB or for Final Draft.')]
    ].filter(Boolean);
    return {
      title: t('A tu gusto, y siempre guardado', 'Your way, and always saved'),
      lead: t('Puedes cambiarlo cuando quieras.', 'You can change this whenever you want.'),
      body: () => [
        choices('theme', t('¿Cómo lo quieres ver?', 'How do you want it to look?'), [[false, t('Claro', 'Light'), '', 'sun'], [true, t('Oscuro', 'Dark'), '', 'moon']], document.body.dataset.theme === 'dark', setTheme),
        make('ul', { className: 'gw-safe' }, ...safe.map(([i, text]) => make('li', {}, icon(i), make('span', { textContent: text }))))]
    };
  }
  function stepStart() {
    const kind = KINDS.find(k => k[0] === answers.kind) || KINDS[3], guide = structureFor(kind[0]);
    const suggested = t(kind[3], kind[4]);
    return {
      title: t('Tu primer guion', 'Your first script'),
      lead: t('Ponle un nombre y elige cómo empezar.', 'Give it a name and choose how to start.'),
      last: () => answers.bring ? t('Elegir archivo', 'Choose file') : t('Empezar', 'Start'),
      body: () => {
        const name = make('input', { type: 'text', className: 'gw-name', maxLength: 120, value: answers.name, placeholder: suggested, autocomplete: 'off' });
        name.addEventListener('input', () => { answers.name = name.value; });
        const how = answers.bring ? 'file' : answers.guide && guide ? 'guide' : 'blank';
        const options = [
          guide && ['guide', t('Con una guía', 'With a guide'), guide.steps.map(s => text(s.title)).slice(0, 3).join(' → ') + '…', 'structure'],
          ['blank', t('Hoja en blanco', 'Blank page'), t('Para ir directo a lo tuyo', 'To get straight to it'), 'script'],
          ['file', t('Traer un guion que ya tengo', 'Bring a script I already have'), t('Fountain, texto o un archivo de Guionero', 'Fountain, text or a Guionero file'), 'browse']
        ].filter(Boolean);
        return [
          make('label', { className: 'gw-field' }, make('span', { textContent: t('Nombre', 'Name') }), name),
          choices('start', t('¿Cómo empiezas?', 'How do you want to start?'), options, how, v => { answers.bring = v === 'file'; answers.guide = v === 'guide'; paintFoot(); })];
      },
      finish: () => {
        if (answers.bring) { $('projectImportBtn')?.click(); return; }
        begin(answers.name.trim() || suggested, answers.guide ? guide : null);
      }
    };
  }
  const text = v => (en() ? v?.en : v?.es) || v?.es || '';
  const structureFor = id => id && (window.GuioneroStructures || []).find(s => s.id === id) || null;

  /* ---------- Preparar el guion ---------- */
  const blank = () => {
    const rec = library()?.snapshot?.(), studio = rec?.studio || {};
    return !!rec && !(rec.localState?.blocks || []).some(b => String(b?.text || '').trim()) && !(studio.images || []).length && !(studio.boards || []).some(b => (b.objects || []).length);
  };
  function begin(name, guide) {
    const title = $('mainTitle'), script = $('script');
    if (!title || !script || !blank()) return;
    title.value = name; title.dispatchEvent(new Event('input', { bubbles: true }));
    if (guide && window.GuioneroStudio) {
      const s = window.GuioneroStudio.exportState();
      s.pages[0].blocks = guide.steps.flatMap(st => [{ type: 'ACTION', text: '[' + text(st.title).toUpperCase() + ': ' + text(st.desc) + ']' }, { type: 'ACTION', text: '' }]);
      window.GuioneroStudio.importState(s);
      script.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const first = script.querySelectorAll('.script-line')[guide ? 1 : 0];
    if (!first || document.body.classList.contains('guionero-mobile-device')) return; // En el teléfono el teclado sale cuando se toca la hoja.
    script.focus({ preventScroll: true });
    const r = document.createRange(); r.selectNodeContents(first); r.collapse(true);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
  }

  /* ---------- La ventana ---------- */
  function close() {
    if (!box) return;
    markSeen();
    box.remove(); box = null;
    document.removeEventListener('keydown', onKey, true);
    if (before?.isConnected) before.focus?.({ preventScroll: true });
  }
  function onKey(e) {
    if (!box) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== 'Tab') { if (!box.contains(e.target)) e.stopPropagation(); return; }
    const all = [...box.querySelectorAll('button,input')].filter(el => el.offsetParent && (el.type !== 'radio' || el.checked)), first = all[0], last = all[all.length - 1];
    if (!box.contains(document.activeElement) || e.shiftKey && document.activeElement === first) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  function paintFoot() {
    const step = steps[at].made, isLast = at === steps.length - 1;
    box.querySelector('.gw-back').style.visibility = at ? '' : 'hidden';
    box.querySelector('.gw-next').textContent = isLast ? step.last?.() || t('Listo', 'Done') : t('Siguiente', 'Next');
    box.querySelectorAll('.gw-dots i').forEach((d, i) => d.classList.toggle('on', i === at));
    box.querySelector('.gw-dots').setAttribute('aria-label', t('Paso ' + (at + 1) + ' de ' + steps.length, 'Step ' + (at + 1) + ' of ' + steps.length));
  }
  function go(to) {
    at = to;
    const step = steps[at].made = steps[at].make();
    box.querySelector('h2').textContent = step.title;
    box.querySelector('.gw-lead').textContent = step.lead;
    const body = box.querySelector('.gw-body');
    body.replaceChildren(...step.body()); body.scrollTop = 0;
    paintFoot();
    box.querySelector('.gw-next').focus({ preventScroll: true });
  }
  function open(list) {
    if (box) return;
    before = document.activeElement;
    steps = list.map(make => ({ make }));
    box = make('div', { className: 'gw-overlay' });
    box.dataset.translationProtect = 'true';
    box.innerHTML = '<section class="gw-dialog" role="dialog" aria-modal="true" aria-labelledby="gwTitle"><button type="button" class="gw-skip"></button><div class="gw-mark" aria-hidden="true">G</div><h2 id="gwTitle"></h2><p class="gw-lead"></p><div class="gw-body"></div><footer><button type="button" class="gw-back"></button><span class="gw-dots" role="img"></span><button type="button" class="gw-next"></button></footer></section>';
    box.querySelector('.gw-skip').textContent = list.length > 2 ? t('Omitir', 'Skip') : t('Cerrar', 'Close');
    box.querySelector('.gw-back').textContent = t('Atrás', 'Back');
    box.querySelector('.gw-dots').append(...steps.map(() => document.createElement('i')));
    box.querySelector('.gw-skip').addEventListener('click', close);
    box.querySelector('.gw-back').addEventListener('click', () => go(at - 1));
    box.querySelector('.gw-next').addEventListener('click', () => {
      if (at < steps.length - 1) { go(at + 1); return; }
      const finish = steps[at].made.finish;
      close(); finish?.();
    });
    document.body.append(box);
    document.addEventListener('keydown', onKey, true);
    go(0);
  }
  const welcome = () => open([stepYou, stepHow, stepLook, stepStart]);
  const tour = () => open([stepHow, stepLook]);

  /* ---------- ¿Es alguien nuevo? ---------- */
  function newcomer() {
    const api = library(), account = window.GuioneroAccount;
    if (!api || api.isBusy() || $('guioneroSplash')) return null;
    if (account?.enabled && (account.isLocked() || !account.user() || account.state() !== 'synced')) return null; // Aún no se sabe qué guiones tiene.
    if (seen()) return false;
    return api.projectIds().length <= 1 && blank();
  }
  async function watch() {
    if (navigator.webdriver) return;
    await library()?.ready?.();
    const look = () => {
      const is = newcomer();
      if (is === null) return false;
      if (is) welcome(); else if (!seen()) markSeen();
      return true;
    };
    if (look()) return;
    const timer = setInterval(() => { if (look()) clearInterval(timer); }, 700);
  }
  const row = make('button', { type: 'button', className: 'outline-button', id: 'guioneroTourBtn', textContent: 'Cómo funciona Guionero' });
  row.addEventListener('click', () => { $('sidebar')?.classList.remove('open'); tour(); });
  $('gpAccount')?.append(row);
  window.GuioneroBienvenida = Object.freeze({ welcome, tour });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch, { once: true }); else watch();
})();
