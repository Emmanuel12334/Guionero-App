'use strict';
// Pruebas sin navegador de las ayudas al escribir (punto automático, sugerencias, duración).
const assert = require('node:assert/strict');
const A = require('../guionero-writing-aids.js');

// Punto automático
for (const [text, expected] of [
  ['Hola, ¿cómo estás', 'Hola, ¿cómo estás.'],
  ['No puedo creerlo', 'No puedo creerlo.'],
  ['No puedo creerlo   ', 'No puedo creerlo.'],
  ['Ya terminé.', 'Ya terminé.'],
  ['¿Vienes?', '¿Vienes?'],
  ['¡Vamos!', '¡Vamos!'],
  ['Espera…', 'Espera…'],
  ['Y entonces...', 'Y entonces...'],
  ['Mira esto:', 'Mira esto:'],
  ['Pero yo—', 'Pero yo—'],
  ['Dijo "hola"', 'Dijo "hola".'],
  ['Dijo "¿hola?"', 'Dijo "¿hola?"'],
  ['Se ríe (nervioso)', 'Se ríe (nervioso).'],
  ['(Se ríe)', '(Se ríe)'],
  ['[Zoom dramático]', '[Zoom dramático]'],
  ['Corte a negro [efecto]', 'Corte a negro [efecto]'],
  ['Gracias 😊', 'Gracias 😊'],
  ['', ''],
  ['   ', '   ']
]) assert.equal(A.withPeriod(text), expected, 'punto: ' + JSON.stringify(text));

// Duración
assert.equal(A.formatDuration(0), '0:00');
assert.equal(A.formatDuration(150), '2:30');
assert.equal(A.formatDuration(3725), '1:02:05');
const words150 = Array.from({ length: 150 }, (_, i) => 'palabra' + i).join(' ');
let d = A.estimateDuration([
  { type: 'SCENE', text: 'INT. CASA - DÍA' },
  { type: 'ACTION', text: 'Mucho texto de acción que no se dice en voz alta.' },
  { type: 'DIALOGUE', text: words150 },
  { type: 'DIALOGUE', text: '[Zoom dramático] (risas)' }
]);
assert.equal(d.words, 150);
assert.equal(d.seconds, 60);
assert.equal(d.label, '1:00');
d = A.estimateDuration([{ type: 'DIALOGUE', text: '¡Hola, hola! ¿Cómo están? Yo soy Enma y hoy vamos a hablar.' }]);
assert.equal(d.words, 12);
assert.equal(d.label, '0:05');
assert.equal(A.estimateDuration([]).label, '0:00');

// Personajes
let s = A.characterSuggestions('a', ['ANA', 'PEDRO', 'Ana', 'ANABEL', 'ANA'], ['ÁLVARO']).map(x => x.value);
assert.deepEqual(s, ['ANA', 'ANABEL', 'ÁLVARO'], 'personajes: los más usados primero, sin repetir, sin acentos');
s = A.characterSuggestions('ana', ['ANA', 'ANABEL'], []).map(x => x.value);
assert.deepEqual(s, ['ANABEL'], 'personajes: el nombre ya escrito completo no se sugiere');
s = A.characterSuggestions('', ['LUNA', 'MATEO', 'LUNA'], []).map(x => x.value);
assert.deepEqual(s, ['LUNA', 'MATEO'], 'personajes: línea vacía muestra todos');
s = A.characterSuggestions('gar', ['DON GARCÍA'], []).map(x => x.value);
assert.deepEqual(s, ['DON GARCÍA'], 'personajes: coincide al principio de cualquier palabra');
assert.deepEqual(A.characterSuggestions('z', ['ANA'], []), []);
// Signos de apertura: dónde va el que falta.
const opened = t => A.missingOpening(t).map(o => t.slice(0, o.at) + o.mark + t.slice(o.at));
assert.deepEqual(opened('Mira!'), ['¡Mira!']);
assert.deepEqual(opened('Le doy doble click. Qué hago ahora?'), ['Le doy doble click. ¿Qué hago ahora?'], 'después del punto y seguido');
assert.deepEqual(opened('Enma, cómo estás?'), ['Enma, ¿cómo estás?', '¿Enma, cómo estás?'], 'una palabra de pregunta tras la coma va primero');
assert.deepEqual(opened('Ya terminaste, Jeff?'), ['¿Ya terminaste, Jeff?', 'Ya terminaste, ¿Jeff?']);
assert.deepEqual(opened('Si vienes mañana, me avisas?')[0], 'Si vienes mañana, ¿me avisas?', 'después de una coma, aunque no haya palabra de pregunta');
assert.deepEqual(opened('¿Vienes?, te quedas?'), ['¿Vienes?, ¿te quedas?'], 'varias preguntas separadas por coma');
assert.deepEqual(opened('Comiste, dormiste, saliste?'), ['Comiste, dormiste, ¿saliste?', 'Comiste, ¿dormiste, saliste?', '¿Comiste, dormiste, saliste?'], 'se puede elegir cualquier coma');
assert.deepEqual(opened('Oye; me escuchas?')[0], 'Oye; ¿me escuchas?');
assert.deepEqual(opened('Hola, amigo!'), ['¡Hola, amigo!', 'Hola, ¡amigo!']);
assert.deepEqual(opened('Vino el Sr. López?'), ['¿Vino el Sr. López?'], 'una abreviatura no corta la frase');
assert.deepEqual(opened('«Vienes?'), ['«¿Vienes?']);
assert.deepEqual(opened('En serio?!'), ['¡¿En serio?!']);
for (const t of ['¿Qué haces?', '¡Mira!', 'What are you doing?', '?', 'Hola.', '']) assert.deepEqual(opened(t), [], t);
assert.equal(A.needsPeriod('Mira!\u200b'), false, 'una letra invisible no hace que «Mira!» lleve punto');

// Escenas
s = A.sceneSuggestions('', []).map(x => x.label);
assert.deepEqual(s, ['INT.', 'EXT.', 'INT./EXT.'], 'escena vacía: INT./EXT.');
s = A.sceneSuggestions('e', []).map(x => x.label);
assert.deepEqual(s, ['EXT.'], 'escena "e": EXT.');
s = A.sceneSuggestions('in', []).map(x => x.label);
assert.deepEqual(s, ['INT.', 'INT./EXT.']);
s = A.sceneSuggestions('INT. ', ['INT. COCINA - NOCHE', 'EXT. PARQUE - DÍA', 'int. cocina - noche']).map(x => x.label);
assert.deepEqual(s, ['INT. COCINA - NOCHE'], 'tras INT.: solo lugares ya usados');
assert.deepEqual(A.sceneSuggestions('INT. ', []), [], 'tras INT. sin lugares usados: nada');
assert.deepEqual(A.sceneSuggestions('int.', []).map(x => x.label), ['INT./EXT.'], 'INT. sin espacio aún ofrece INT./EXT.');
s = A.sceneSuggestions('EXT. PAR', ['EXT. PARQUE - DÍA']).map(x => x.label);
assert.deepEqual(s, ['EXT. PARQUE - DÍA']);
assert.ok(A.sceneSuggestions('INT. CASA', []).length === 0);

console.log('PASS writing aids text rules (period, duration, characters, scenes)');
