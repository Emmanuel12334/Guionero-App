'use strict';

// Lista de grabación y edición y teleprompter: la parte de datos, sin navegador.
const assert = require('node:assert/strict');
const path = require('node:path');
const core = require(path.join(__dirname, '..', 'guionero-production.js'));

const blocks = [
  { type:'ACTION', text:'Logo animado de entrada.' },
  { type:'INTRO', text:'INTRO, a cámara' },
  { type:'CHARACTER', text:'Enma' },
  { type:'DIALOGUE', text:'Hola a todos, hoy les traigo algo que nadie se esperaba en este canal.' },
  { type:'SCENE', text:'INT. COCINA - DÍA' },
  { type:'ACTION', text:'Zoom dramático. Efecto de trueno.' },
  { type:'CHARACTER', text:'ENMA' },
  { type:'PARENTHETICAL', text:'(serio)' },
  { type:'DIALOGUE', text:'Esto no es un juego.' },
  { type:'ACTION', text:'   ' },
  { type:'ACTION', text:'Corte rápido al vaso.' },
  { type:'TRANSITION', text:'CORTE A:' },
  { type:'ACTION', text:'Zoom dramático. Efecto de trueno.' },
  { type:'CHARACTER', text:'MARCOS' },
  { type:'DIALOGUE', text:'¿Y ahora qué?' }
];

const items = core.fromBlocks(blocks);
assert.deepEqual(items.map(i => i.text), [
  'Logo animado de entrada.',
  'Zoom dramático. Efecto de trueno.',
  'Corte rápido al vaso.',
  'Zoom dramático. Efecto de trueno.'
], 'solo las acciones con texto, en orden');
assert.deepEqual(items.map(i => i.number), [1, 2, 3, 4]);
assert.equal(items[0].scene, '', 'la primera acción está antes de cualquier escena');
assert.equal(items[1].scene, 'INT. COCINA - DÍA');
assert.equal(items[1].sceneNumber, 2, 'INTRO cuenta como sección');
assert.deepEqual(items[1].next, { character:'ENMA', text:'Esto no es un juego.', preview:'Esto no es un juego.' }, 'lo que se dice después de la acción');
assert.equal(items[1].note, 'Después ENMA dice: «Esto no es un juego.»');
assert.equal(items[2].note, '');
assert.equal(items[2].next, null, 'una transición corta la búsqueda del siguiente diálogo');
assert.equal(items[3].next.character, 'MARCOS');
assert.notEqual(items[1].key, items[3].key, 'dos acciones iguales tienen claves distintas');
assert.equal(core.fromBlocks(blocks)[3].key, items[3].key, 'las claves son estables');

const sections = core.groupSections(items);
assert.deepEqual(sections.map(s => [s.heading, s.items.length]), [['', 1], ['INT. COCINA - DÍA', 3]]);

const text = core.toText(items, { title:'Mi video', date:'18/12/2026', done:{ [items[1].key]:true } });
assert.match(text, /^GUIONERO · LISTA DE GRABACIÓN Y EDICIÓN\r\n/);
assert.match(text, /Guion: Mi video\r\n/);
assert.match(text, /4 acciones/);
assert.match(text, /== ANTES DE LA PRIMERA ESCENA ==\r\n\[ \] 1\. Logo animado de entrada\./);
assert.match(text, /== ESCENA 2 · INT\. COCINA - DÍA ==\r\n\[x\] 2\. Zoom dramático\. Efecto de trueno\.\r\n      Después ENMA dice: «Esto no es un juego\.»/);
assert.match(core.toText([], {}), /todavía no tiene líneas de acción/);
assert.match(core.toText(items, { language:'en' }), /SCENE 2 · INT\. COCINA - DÍA/);

const long = core.fromBlocks([{ type:'ACTION', text:'Mira' }, { type:'DIALOGUE', text:'uno dos tres cuatro cinco seis siete ocho nueve diez once doce' }]);
assert.equal(long[0].next.preview, 'uno dos tres cuatro cinco seis siete ocho nueve diez…');

const tp = core.teleprompterFromBlocks(blocks);
assert.deepEqual(tp.map(l => l.kind + ':' + l.text), [
  'section:INTRO, a cámara',
  'speaker:ENMA',
  'line:Hola a todos, hoy les traigo algo que nadie se esperaba en este canal.',
  'section:INT. COCINA - DÍA',
  'speaker:ENMA',
  'cue:(serio)',
  'line:Esto no es un juego.',
  'speaker:MARCOS',
  'line:¿Y ahora qué?'
], 'el teleprompter solo lleva lo que se dice, sin acciones');
assert.deepEqual(core.teleprompterFromBlocks([{ type:'SCENE', text:'EXT. CALLE' }, { type:'ACTION', text:'Pasa un auto.' }]), [], 'sin diálogos no hay nada que leer');

console.log('PASS production tools data (edit list + teleprompter)');
