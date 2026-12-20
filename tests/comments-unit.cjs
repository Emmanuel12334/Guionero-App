'use strict';
// Reglas de datos de los comentarios (sin navegador): limpieza de lo guardado y cómo cada grupo
// de comentarios vuelve a su línea cuando el guion se dibuja de nuevo.
const assert = require('node:assert/strict');
const C = require('../guionero-comments.js');

// Datos guardados dañados o vacíos no rompen nada.
assert.deepEqual(C.normalizeData(null), []);
assert.deepEqual(C.normalizeData({ threads: 'x' }), []);
assert.equal(C.serialize([]), undefined, 'sin comentarios no se guarda nada en el guion');

const raw = { version: 1, threads: [
  { id: 'a', anchor: { index: 2, text: 'Outro' }, comments: [{ id: 'c1', author: { name: 'Enma' }, text: '  esta es la prueba  ', createdAt: 5, replies: [{ id: 'r1', author: { name: 'Enma' }, text: 'ok', createdAt: 6 }, { text: '' }] }, { text: '   ' }] },
  { id: 'a', anchor: { index: 1, text: 'x' }, comments: [{ text: 'que tal', resolvedAt: 9 }] },
  { id: 'vacio', anchor: { index: 0, text: '' }, comments: [] },
  'basura'
] };
const threads = C.normalizeData(raw);
assert.equal(threads.length, 2, 'se quitan grupos vacíos y basura');
assert.equal(threads[0].comments.length, 1);
assert.equal(threads[0].comments[0].text, 'esta es la prueba', 'el texto se limpia');
assert.equal(threads[0].comments[0].replies.length, 1, 'respuestas vacías fuera');
assert.notEqual(threads[1].id, 'a', 'un id repetido recibe uno nuevo');
assert.equal(threads[1].comments[0].author.name, 'Tú', 'sin autor se pone «Tú»');
assert.equal(threads[1].comments[0].resolvedAt, 9, 'se conserva que está resuelto');
const again = C.normalizeData(C.serialize(threads));
assert.deepEqual(again, threads, 'guardar y volver a leer da lo mismo');
assert.equal(C.cleanText('x'.repeat(5000)).length, 2000, 'un comentario largo se corta en 2000 letras');

// Vuelven a su línea por el texto, aunque haya líneas nuevas arriba.
const lines = ['INT. CASA - DIA', 'Entra Enma.', 'ENMA', 'Hola.', 'Outro'];
let m = C.matchAnchors([{ index: 2, text: 'Outro' }], ['NUEVA LÍNEA', 'otra'].concat(lines), new Set());
assert.deepEqual(m, [{ line: 6, firm: true }], 'el comentario de «Outro» sigue en «Outro»');

// Texto repetido: se queda con la línea igual más cercana a donde estaba.
const repeated = ['ENMA', 'Hola.', 'LUIS', 'Qué tal.', 'ENMA', 'Bien.'];
m = C.matchAnchors([{ index: 4, text: 'ENMA' }, { index: 0, text: 'ENMA' }], repeated, new Set());
assert.deepEqual(m.map(x => x.line), [4, 0], 'cada «ENMA» con su comentario');

// Texto un poco cambiado en el mismo sitio.
m = C.matchAnchors([{ index: 1, text: 'Entra Enma por la puerta.' }], ['INT. CASA', 'Entra Enma por la puerta grande.', 'ENMA'], new Set());
assert.deepEqual(m, [{ line: 1, firm: true }]);

m = C.matchAnchors([{ index: 4, text: 'Outro' }], ['A', 'B', 'C', 'D', 'Outro final'], new Set());
assert.deepEqual(m, [{ line: 4, firm: true }], 'texto agregado al final de la línea');

// La línea ya no existe: se muestra en la más cercana, sin perder el comentario.
m = C.matchAnchors([{ index: 7, text: 'Línea borrada del todo' }], ['A', 'B', 'C'], new Set());
assert.deepEqual(m, [{ line: 2, firm: false }]);
assert.deepEqual(C.matchAnchors([{ index: 0, text: 'x' }], [], new Set()), [{ line: -1, firm: false }], 'sin líneas no se coloca');

// Una línea ya tomada no se le da a otro grupo con el mismo texto si hay otra igual.
m = C.matchAnchors([{ index: 0, text: 'ENMA' }], repeated, new Set([0]));
assert.deepEqual(m, [{ line: 4, firm: true }]);

assert.equal(C.initials('Enmanuel Gonzales De los santos'), 'EG');
assert.equal(C.initials('Tú'), 'Tú');
assert.equal(C.initials(''), '?');
assert.equal(C.when(1000, 1000 + 30e3), 'ahora');
assert.equal(C.when(0, 5 * 60e3), 'hace 5 min');
assert.equal(C.when(0, 3 * 3600e3), 'hace 3 h');
console.log('PASS Comentarios: datos guardados, limpieza y regreso a su línea');
