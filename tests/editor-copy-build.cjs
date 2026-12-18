'use strict';

// Copia para el editor (sin navegador): el archivo trae índice de escenas, lista de edición con un
// número por acción, guion completo, y no lleva scripts ni deja pasar HTML del guion.

const assert = require('node:assert/strict');
const copy = require('../guionero-editor-copy.js');

const blocks = [
  { type: 'INTRO', text: 'Mi video de prueba' },
  { type: 'ACTION', text: 'Logo animado en pantalla.' },
  { type: 'SCENE', text: 'INT. CUARTO - DÍA' },
  { type: 'ACTION', text: 'Enma mira a cámara con un vaso en la mano.' },
  { type: 'CHARACTER', text: 'ENMA' },
  { type: 'PARENTHETICAL', text: '(sonriendo)' },
  { type: 'DIALOGUE', text: '¡Hola a todos! <script>alert(1)</script>' },
  { type: 'ACTION', text: '' },
  { type: 'SCENE', text: 'EXT. CALLE - NOCHE' },
  { type: 'ACTION', text: 'Toma aérea de la ciudad & luces.' },
  { type: 'TRANSITION', text: 'CORTE A:' },
  { type: 'SCENE', text: 'INT. COCINA - DÍA' }
];

// 1. Escenas y números de acción.
const scenes = copy.scenesFrom(blocks);
assert.equal(scenes.length, 4, 'introducción + 3 escenas');
assert.equal(scenes[0].number, 0);
assert.deepEqual(scenes.slice(1).map(s => s.number + ':' + s.heading), ['1:INT. CUARTO - DÍA', '2:EXT. CALLE - NOCHE', '3:INT. COCINA - DÍA']);
assert.deepEqual(scenes.flatMap(s => s.lines.filter(l => l.type === 'ACTION').map(l => l.actionNo)), [1, 2, 3], 'las líneas vacías no cuentan');

// 2. Archivo con la lista armada desde las acciones.
const html = copy.build({ title: 'Mi video <b>1</b>', blocks, createdAt: new Date('2026-12-18T17:30:00Z') });
assert.match(html, /^<!DOCTYPE html>/);
assert.ok(!/<script/i.test(html), 'la copia no lleva scripts, ni los del guion');
assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), 'el texto del guion se muestra tal cual');
assert.ok(html.includes('<title>Mi video &lt;b&gt;1&lt;/b&gt; · para el editor</title>'));
assert.ok(html.includes('3 escenas · 3 acciones'), 'resumen arriba');
assert.ok(html.includes('id="lista"') && html.includes('id="indice"') && html.includes('id="guion"'));
assert.ok(html.includes('<a class="num" href="#a1">A1</a><span class="txt">Logo animado en pantalla.</span>'), 'acción de la introducción en la lista');
assert.ok(html.includes('<a class="num" href="#a3">A3</a><span class="txt">Toma aérea de la ciudad &amp; luces.</span>'));
assert.ok(html.includes('<p class="l action" id="a2"><span class="tag">A2</span>Enma mira a cámara con un vaso en la mano.</p>'), 'el número también está en el guion');
assert.ok(html.includes('<h3>2. EXT. CALLE - NOCHE</h3>'), 'la lista va por escena');
assert.ok(html.includes('<a href="#escena-1">INT. CUARTO - DÍA</a> <small>1 acción · 1 diálogo</small>'), 'índice con conteos');
assert.ok(html.includes('id="escena-3"'), 'una escena vacía también aparece');
assert.ok(html.includes('<p class="l character">ENMA</p>') && html.includes('<p class="l parenthetical">(sonriendo)</p>'));
assert.ok(html.includes('<p class="l transition">CORTE A:</p>'));
assert.ok(html.includes('<p class="l intro">Mi video de prueba</p>'));
assert.ok(/Content-Security-Policy" content="default-src 'none'/.test(html), 'la copia no carga nada de fuera');

// 3. Lista de edición que viene de otra parte de Guionero.
const withList = copy.build({ title: 'X', blocks, editList: ['B-roll del vaso', { text: 'Toma aérea', scene: 'EXT. CALLE - NOCHE', done: true, note: 'Usar dron' }, { text: '' }, null] });
assert.ok(withList.includes('<span class="txt">B-roll del vaso</span>'));
assert.ok(withList.includes('<li class="done">') && withList.includes('<span class="note">Usar dron</span>'));
assert.ok(!withList.includes('href="#a1">A1</a><span class="txt">Logo'), 'con lista propia no se repite la de acciones');
assert.ok(withList.includes('<span class="tag">A1</span>'), 'el guion sigue numerando acciones');

// 4. Lista vacía de la app: se usan las acciones.
assert.ok(copy.build({ title: 'X', blocks, editList: [] }).includes('href="#a1">A1</a>'));

// 5. Guion vacío y sin título.
const empty = copy.build({ title: '  ', blocks: [] });
assert.ok(empty.includes('Guion sin título') && empty.includes('El guion está vacío.') && empty.includes('todavía no tiene acciones'));

// 6. Nombre del archivo.
assert.equal(copy.fileName('Mi video: parte 1/2'), 'Mi video parte 1 2 - para el editor.html');
assert.equal(copy.fileName(''), 'Guion - para el editor.html');

// 7. Con la lista de edición real de Guionero: marcas de hecho y lo que se dice después.
{
  const production = require('../guionero-production.js');
  const real = [
    { type:'SCENE', text:'INT. ESTUDIO - DÍA' }, { type:'ACTION', text:'Enma enciende la luz del aro.' },
    { type:'CHARACTER', text:'ENMA' }, { type:'DIALOGUE', text:'Hoy les enseño mi tenis en Blender.' },
    { type:'SCENE', text:'EXT. PARQUE - TARDE' }, { type:'ACTION', text:'Plano detalle del tenis en el césped.' }
  ];
  const items = production.fromBlocks(real); items[1].done = true;
  const html = copy.build({ title:'Mi tenis en Blender', blocks: real, editList: items });
  assert.ok(html.includes('<a class="num" href="#a1">A1</a><span class="txt">Enma enciende la luz del aro.<span class="note">Después ENMA dice: «Hoy les enseño mi tenis en Blender.»</span></span>'));
  assert.ok(html.includes('<li class="done"><span class="box" aria-hidden="true"></span><a class="num" href="#a2">A2</a>'));
  assert.ok(html.includes('<h3>EXT. PARQUE - TARDE</h3>'));
}

console.log('OK: copia para el editor (armado del archivo)');
