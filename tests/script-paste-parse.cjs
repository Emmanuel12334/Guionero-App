'use strict';

// Reconocimiento de guiones pegados desde un chat (sin navegador).
// Ejecuta: node tests/script-paste-parse.cjs

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const P = require('../guionero-script-paste.js');

const fixture = name => fs.readFileSync(path.join(__dirname, 'fixtures', 'script-paste', name), 'utf8');
const shape = result => result.blocks.map(b => b.type + ': ' + b.text);

function expectBlocks(name, text, expected) {
  const result = P.parse(text);
  assert.ok(result, name + ': debe reconocerse como guion');
  assert.deepEqual(shape(result), expected, name + ': cada parte debe quedar en su tipo de línea');
  console.log('PASS ' + name);
}

expectBlocks('Claude (Markdown, botón copiar)', fixture('claude-markdown-es.md'), [
  'ACTION: ¡Claro! Aquí tienes un guion corto:',
  'INTRO: El último café',
  'SCENE: INT. CAFETERÍA EL RINCÓN – NOCHE',
  'ACTION: La lluvia golpea los ventanales. LUCÍA (30) limpia la barra. Suena la campana de la puerta.',
  'ACTION: Empapado.',
  'CHARACTER: MARCOS',
  'DIALOGUE: ¿Todavía está abierto?',
  'CHARACTER: LUCÍA',
  'DIALOGUE: Para ti, siempre.',
  'ACTION: Marcos se sienta. Lucía le sirve un café sin preguntar.',
  'CHARACTER: MARCOS',
  'DIALOGUE: Te acordaste. Es exactamente como lo tomaba.',
  'CHARACTER: LUCÍA',
  'PARENTHETICAL: (sonriendo)',
  'DIALOGUE: Nunca se me olvidó.',
  'TRANSITION: CORTE A:',
  'SCENE: EXT. CALLE – NOCHE',
  'ACTION: Marcos camina bajo la lluvia, con el vaso en la mano.',
  'TRANSITION: FUNDIDO A NEGRO.',
  'ACTION: ¿Quieres que lo alargue o que cambie el final?'
]);
{
  const r = P.parse(fixture('claude-markdown-es.md'));
  const emphasis = r.blocks.find(b => b.text.startsWith('Te acordaste'));
  assert.equal(emphasis.html, 'Te acordaste. Es <em>exactamente</em> como lo tomaba.', 'la cursiva dentro del diálogo se conserva');
  assert.ok(!r.blocks.some(b => /\*|\*\*|^#/.test(b.text)), 'no deben quedar marcas de Markdown');
}

expectBlocks('Claude (texto seleccionado en el chat, párrafos separados)', fixture('claude-rendered-es.txt'), [
  'SCENE: INT. CAFETERÍA EL RINCÓN – NOCHE',
  'ACTION: La lluvia golpea los ventanales. LUCÍA (30) limpia la barra.',
  'ACTION: Empapado.',
  'CHARACTER: MARCOS',
  'DIALOGUE: ¿Todavía está abierto?',
  'CHARACTER: LUCÍA',
  'DIALOGUE: Para ti, siempre.',
  'ACTION: Marcos se sienta.',
  'TRANSITION: CORTE A:',
  'SCENE: EXT. CALLE – NOCHE',
  'ACTION: Marcos camina bajo la lluvia.'
]);

expectBlocks('ChatGPT (NOMBRE: diálogo en la misma línea)', fixture('chatgpt-markdown-es.md'), [
  'INTRO: La entrevista',
  'SCENE: ESCENA 1 – INT. OFICINA – DÍA',
  'ACTION: Una oficina moderna. ANA, 28, revisa unos papeles. Entra CARLOS.',
  'CHARACTER: CARLOS',
  'DIALOGUE: Buenos días, vengo por la entrevista.',
  'ACTION: Sin levantar la vista.',
  'CHARACTER: ANA',
  'DIALOGUE: Siéntese, por favor.',
  'CHARACTER: CARLOS',
  'DIALOGUE: Gracias.',
  'CHARACTER: ANA',
  'DIALOGUE: ¿Por qué quiere este trabajo?',
  'CHARACTER: CARLOS (V.O.)',
  'DIALOGUE: Porque necesito pagar el alquiler.',
  'ACTION: Ana sonríe por primera vez.',
  'SCENE: Escena 2 – EXT. PARQUE – TARDE',
  'CHARACTER: ANA',
  'PARENTHETICAL: (sonriendo)',
  'DIALOGUE: Empieza el lunes.',
  'TRANSITION: FIN'
]);

expectBlocks('ChatGPT en inglés dentro de un bloque de código', fixture('chatgpt-codeblock-en.md'), [
  "ACTION: Here's a short scene:",
  'TRANSITION: FADE IN:',
  'SCENE: INT. SPACESHIP BRIDGE - NIGHT',
  'ACTION: Red lights flash. CAPTAIN REYES (40s) grips the console.',
  'CHARACTER: REYES',
  'DIALOGUE: Status report!',
  'CHARACTER: ENGINEER (O.S.)',
  'DIALOGUE: Shields at twenty percent.',
  'CHARACTER: REYES',
  'PARENTHETICAL: (quietly)',
  'DIALOGUE: Then we run.',
  'TRANSITION: CUT TO:',
  'SCENE: EXT. SPACE - CONTINUOUS',
  'ACTION: The ship jumps to hyperspace.',
  'TRANSITION: FADE OUT.'
]);

expectBlocks('Guion de video de YouTube', fixture('youtube-es.md'), [
  'INTRO: INTRO',
  'CHARACTER: PRESENTADOR',
  'DIALOGUE: ¡Hola a todos! Hoy les traigo algo increíble.',
  'ACTION: B-ROLL: imágenes de la ciudad',
  'CHARACTER: PRESENTADOR',
  'DIALOGUE: Pero primero, suscríbanse.',
  'CHARACTER: INVITADA',
  'DIALOGUE: Gracias por invitarme.'
]);

expectBlocks('Gemini (encabezados y acotaciones entre corchetes)', [
  '## ESCENA 3: EL ENCUENTRO',
  '',
  '**EXT. PLAZA MAYOR - DÍA**',
  '',
  '[Música suave. La gente camina.]',
  '',
  '**Sofía:** [nerviosa] ¿Eres tú?',
  '**Tomás:** Siempre he sido yo.',
  '',
  '[CORTE A NEGRO]'
].join('\n'), [
  'SCENE: ESCENA 3: EL ENCUENTRO – EXT. PLAZA MAYOR - DÍA',
  'ACTION: Música suave. La gente camina.',
  'CHARACTER: Sofía',
  'PARENTHETICAL: (nerviosa)',
  'DIALOGUE: ¿Eres tú?',
  'CHARACTER: Tomás',
  'DIALOGUE: Siempre he sido yo.',
  'TRANSITION: CORTE A NEGRO'
]);

expectBlocks('Guion de YouTube de Claude (presentador, indicaciones entre corchetes)', fixture('claude-youtube-es.txt'), [
  'ACTION: Listo, aquí va la versión corregida con tus cambios.',
  'INTRO: Buscar trabajo: la experiencia',
  'INTRO: INTRO',
  'ACTION: A cámara.',
  'CHARACTER: ENMA',
  'DIALOGUE: ¡Hooola, soy Enma!',
  'ACTION: Levantas un vaso.',
  'CHARACTER: ENMA',
  'PARENTHETICAL: (serio)',
  'DIALOGUE: Te apuesto este vaso a que alguna vez en tu vida tomaste sol.',
  'ACTION: Pausa. Dejas el vaso a un lado como si hubieras ganado',
  'CHARACTER: ENMA',
  'DIALOGUE: Y hoy hablaremos de algo que todos hemos sufrido o vamos a sufrir... ¡BUSCAR TRABAJO!',
  'ACTION: Zoom dramático. Efecto de trueno.'
]);

expectBlocks('Guion de YouTube con secciones en negrita y cursiva', fixture('claude-youtube-secciones-es.md'), [
  'ACTION: ¡Claro! Aquí tienes el guion:',
  'INTRO: GANCHO (0:00–0:15)',
  'ACTION: Enma mira a cámara con cara seria.',
  'CHARACTER: PRESENTADOR',
  'DIALOGUE: ¿Sabías que el 90 % de la gente odia los lunes?',
  'DIALOGUE: Yo no. Yo odio todos los días.',
  'INTRO: DESARROLLO',
  'ACTION: Corte rápido a la cocina',
  'CHARACTER: PRESENTADOR',
  'DIALOGUE: Hoy vamos a cocinar sin saber cocinar.',
  'CHARACTER: PRESENTADOR',
  'PARENTHETICAL: (sarcástico)',
  'DIALOGUE: Qué podría salir mal.',
  'INTRO: CIERRE',
  'CHARACTER: PRESENTADOR',
  'DIALOGUE: Suscríbete si sobreviviste.',
  'ACTION: ¿Quieres que le agregue más chistes?'
]);

// La parentética solo dice cómo se siente o cómo habla el personaje. Lo que hace o lo
// que se ve pasa a una acción antes de su nombre, con las mismas palabras.
{
  const split = t => { const r = P.splitParenthetical(t); return [r.action, r.feeling]; };
  assert.deepEqual(split('Levantas un vaso, serio'), ['Levantas un vaso.', 'serio']);
  assert.deepEqual(split('(nerviosa)'), ['', 'nerviosa']);
  assert.deepEqual(split('muy nervioso y algo triste'), ['', 'muy nervioso y algo triste']);
  assert.deepEqual(split('en voz baja'), ['', 'en voz baja']);
  assert.deepEqual(split('con miedo'), ['', 'con miedo']);
  assert.deepEqual(split('irónicamente'), ['', 'irónicamente']);
  assert.deepEqual(split('casi llorando'), ['', 'casi llorando']);
  assert.deepEqual(split('sonriendo'), ['', 'sonriendo']);
  assert.deepEqual(split('Nervioso, mira el reloj'), ['Mira el reloj.', 'nervioso']);
  assert.deepEqual(split('se sienta y suspira'), ['Se sienta y suspira.', '']);
  assert.deepEqual(split('mirando a Ana, con rabia contenida'), ['Mirando a Ana.', 'con rabia contenida']);
  assert.deepEqual(split('rolls her eyes, sarcastic'), ['Rolls her eyes.', 'sarcastic']);
  assert.deepEqual(split('quietly'), ['', 'quietly']);
  assert.deepEqual(split('normal, como si nada'), ['', 'normal, como si nada']);
  assert.deepEqual(split('impactada'), ['', 'impactada']);
  console.log('PASS la parentética separa la emoción de la acción');
}

expectBlocks('Parentética con gesto en un guion de cine', [
  'INT. COCINA – NOCHE',
  '',
  'ANA',
  '(Levanta un vaso, seria)',
  'Brindo por nosotros.',
  '',
  'PEDRO',
  '(triste)',
  'No hay nada que celebrar.',
  '',
  'ANA',
  'Siempre hay algo.',
  '(deja el vaso en la mesa)',
  'Aunque sea esto.'
].join('\n'), [
  'SCENE: INT. COCINA – NOCHE',
  'ACTION: Levanta un vaso.',
  'CHARACTER: ANA',
  'PARENTHETICAL: (seria)',
  'DIALOGUE: Brindo por nosotros.',
  'CHARACTER: PEDRO',
  'PARENTHETICAL: (triste)',
  'DIALOGUE: No hay nada que celebrar.',
  'CHARACTER: ANA',
  'DIALOGUE: Siempre hay algo.',
  'ACTION: Deja el vaso en la mesa.',
  'CHARACTER: ANA',
  'DIALOGUE: Aunque sea esto.'
]);

// Página modelo de Enma: ninguna acción queda entre el nombre y su diálogo. Un gesto
// antes de hablar sube encima del nombre; uno después de hablar va debajo de ese
// diálogo y, si el personaje sigue hablando, su nombre se escribe otra vez.
expectBlocks('Página modelo (Diane y Rufo)', [
  'EXT. TERRAZA CASA DE RUFO – DÍA',
  '',
  'Diane, sentada en la terraza y vistiendo únicamente una camisa de Rufo, mira soñadora el paisaje urbano.',
  '',
  'RUFO (OFF)',
  '¡¿Cariño?! ¡El desayuno!',
  '',
  'DIANE',
  '(impactada)',
  '¿Estás en serio?',
  '',
  'RUFO',
  '(normal, como si nada)',
  'Muy en serio.',
  '',
  'DIANE',
  '(casi llorando)',
  'Me encantaría decirte que sí, pero todavía... no puedo.',
  '(se levanta, nerviosa)',
  'Yo, yo...'
].join('\n'), [
  'SCENE: EXT. TERRAZA CASA DE RUFO – DÍA',
  'ACTION: Diane, sentada en la terraza y vistiendo únicamente una camisa de Rufo, mira soñadora el paisaje urbano.',
  'CHARACTER: RUFO (OFF)',
  'DIALOGUE: ¡¿Cariño?! ¡El desayuno!',
  'CHARACTER: DIANE',
  'PARENTHETICAL: (impactada)',
  'DIALOGUE: ¿Estás en serio?',
  'CHARACTER: RUFO',
  'PARENTHETICAL: (normal, como si nada)',
  'DIALOGUE: Muy en serio.',
  'CHARACTER: DIANE',
  'PARENTHETICAL: (casi llorando)',
  'DIALOGUE: Me encantaría decirte que sí, pero todavía... no puedo.',
  'ACTION: Se levanta.',
  'CHARACTER: DIANE',
  'PARENTHETICAL: (nerviosa)',
  'DIALOGUE: Yo, yo...'
]);

expectBlocks('Parentética con gesto en formato NOMBRE: diálogo', [
  'EXT. PARQUE – DÍA',
  '',
  '**LUIS:** *(se quita la gorra, emocionado)* ¡Lo logramos!',
  '**MARTA:** (con calma) Todavía no.',
  '**LUIS (abraza a Marta):** Para mí sí.'
].join('\n'), [
  'SCENE: EXT. PARQUE – DÍA',
  'ACTION: Se quita la gorra.',
  'CHARACTER: LUIS',
  'PARENTHETICAL: (emocionado)',
  'DIALOGUE: ¡Lo logramos!',
  'CHARACTER: MARTA',
  'PARENTHETICAL: (con calma)',
  'DIALOGUE: Todavía no.',
  'ACTION: Abraza a Marta.',
  'CHARACTER: LUIS',
  'DIALOGUE: Para mí sí.'
]);

// Lo que no es un guion se pega como siempre.
const notScripts = {
  'una frase': 'Hola, ¿qué tal?',
  'dos líneas': 'Primera línea\nSegunda línea',
  'una lista': 'Comprar pan\nLeche\nHuevos\nLlamar a mamá',
  'un correo': 'Hola Ana:\n\nTe escribo para confirmar la reunión del lunes.\n\nSaludos,\nPedro',
  'unas notas': 'Nota: revisar el final\nIdea: cambiar el título\nTarea: grabar el lunes\nCosas que faltan para el video',
  'un párrafo de prosa': 'Interior oscuro, apenas iluminado por una vela.\nLa casa estaba en silencio.\nNadie se movía.',
  'una lista en Markdown': '## Ideas para el video\n\n- Grabar en exteriores\n- Usar música suave\n- **Duración:** 10 minutos',
  'un solo encabezado': 'INT. CASA - NOCHE',
  'una receta con paréntesis': 'Receta\n(para 4 personas)\nMezcla la harina.\n(opcional)\nAñade azúcar.',
  'una lista de tareas': '- [ ] grabar\n- [ ] editar\nLlamar a Ana\n[nota] revisar luces\nFin de la lista'
};
for (const [name, text] of Object.entries(notScripts)) {
  assert.equal(P.parse(text), null, name + ': no debe tratarse como guion');
}
console.log('PASS el texto normal no se reordena');
