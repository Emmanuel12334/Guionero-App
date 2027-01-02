# Registro de cambios

## Node ya no se abre vacío — 2027-01-02

- **El problema:** la vista de Node se guarda con el guion. Si en la computadora se dejaba mirando a otra parte, en el teléfono esa misma vista caía donde no hay nodos y Node parecía roto, aunque todo seguía ahí.
- **Ahora**, si al abrir Node no se ve ningún nodo, la vista vuelve sola al principio del guion. También si llegan cambios de otro dispositivo con Node abierto, al girar el teléfono o si la vista guardada está dañada. Una vista donde sí se ve algo no se toca.

## La app va mucho más rápida con guiones largos — 2027-01-01

Medido aquí con un guion de 101 páginas y 25 imágenes, en un procesador frenado cuatro veces, antes y después. Nada cambia de sitio, de color ni de forma de usarse.

- **Guardado automático al parar de escribir:** 10 veces menos trabajo (de 8.5 s a 0.8 s). Las imágenes ya no se vuelven a escribir en el almacén rápido si no cambiaron; el texto sí se guarda al instante, como siempre.
- **El peor tirón al escribir:** 6 veces más corto. Lo leído y medido de cada línea se recuerda hasta que esa línea cambia.
- **Abrir Node:** 6 veces más rápido. **Guardar ahora:** 5 veces. **Abrir Paint:** casi 4 veces.
- **Abrir la app:** el guion se ve 4 veces antes y queda lista en menos de la mitad del tiempo.
- En guiones cortos, que ya iban bien, se nota menos.
- **Nada se pierde:** una prueba nueva compara lo que la app recuerda con una lectura completa después de escribir, pulsar Enter, unir líneas, deshacer y cambiar el ancho, y otra tumba el navegador de golpe dos veces y comprueba que vuelven el texto y las imágenes.

## Pantalla más limpia y varios nodos a la vez — 2026-12-31

- **Panel (computadora):** otro clic en la sección abierta (Proyecto, Escenas, Personajes, Herramientas o Cuenta) lo pliega, y otro más lo abre.
- **Sección Proyecto (computadora):** Nuevo guion, Proyectos, Abrir archivo, Guardar ahora, Guardar como y Google Drive están arriba, debajo del nombre. Se quita la lista **Mis guiones**: repetía lo que ya hace **Proyectos**. El estado del guardado sigue abajo.
- **Rehacer** es Ctrl+Shift+Z. Ctrl+Y ya no rehace.
- La pestaña **Proyecto** ya no lleva el punto verde. Solo sale uno rojo si algo no se pudo guardar.
- **Varios nodos a la vez (computadora):** arrastrar desde un sitio vacío de Node elige todos los que toca el recuadro; Mayús+clic suma o quita uno. Se mueven, copian, duplican, desconectan y eliminan juntos. Al eliminar páginas pregunta una sola vez, las de alrededor quedan unidas y Ctrl+Z lo devuelve todo.
- **Estructuras narrativas** abre directo con las tarjetas, sin el texto de introducción.
- **Exportar** está solo en Archivo y **Cuenta** solo en la columna de la izquierda. En el teléfono no cambia.

## Ninguna página desaparece del guion en silencio — 2026-12-31

- **El problema:** en Node, un toque en la línea verde entre dos páginas la quitaba sin preguntar. El guion pasaba a empezar por la página siguiente, y las de antes, con todo su texto, se quedaban sueltas en Node. Al recoger las opciones en el teléfono era fácil tocar una línea sin querer.
- **Se recupera con un toque:** si una página del guion se quedó fuera, Script lo dice y con **Devolver a su sitio** vuelve entera y en su orden, con sus imágenes. **Dejar fuera** quita el aviso.
- **No vuelve a pasar sin querer:** quitar una conexión que saca texto del guion pregunta antes y dice qué páginas son, en computadora y teléfono, al tocar la línea, al arrastrar su punta o con «Desconectar nodo».

## Borrar imágenes desde Script y Node más limpio — 2026-12-31

- **Borrar una imagen desde Script (computadora):** clic en la imagen y Suprimir o Retroceso. Se va también de Node, y de Paint se va solo el lienzo que se creó para ella: se quedan las imágenes iguales y los dibujos hechos a mano. La hoja no se mueve. Ctrl+Z o **Deshacer** la devuelve.
- **Merge ya no existe.** Las imágenes se unen directo a su página y en Script se llevan a la línea que se quiera. Los guiones que tenían un Merge se abren con sus imágenes en el mismo orden y sitio; si unía dos ramas de escritura, quedan una detrás de otra.
- **Node se pone al día solo:** «Actualizar páginas» ya no hace falta. Una imagen o una página nueva reparte el texto y se ve enseguida, también con Node abierto.
- **Node se ordena solo:** las páginas en filas, de izquierda a derecha y en columnas parejas, cada una con sus imágenes al lado. Lo que se mueve a mano se queda ahí. **Organizar** lo ordena todo de nuevo.
- Sin los botones de alejar y acercar, en computadora y teléfono: se hace con la rueda, el panel táctil o los dedos.
- **Teléfono:** tocar fuera de «Opciones de Node» las recoge.
- **Menos botones en Node:** «＋ Página» e «＋ Importar imagen» están en **＋ Nodo**, y una conexión se elimina con un clic en su línea (Ctrl+Z la devuelve). En el teléfono, tocándola: pregunta antes, y la línea es más fácil de acertar.

## Nadie pierde lo que escribe, nuevo reparto de la pantalla y bienvenida — 2026-12-30

- **Actualizar no borra nada.** Con imágenes, el guion pasa de los 5 MB que caben en el almacén rápido del navegador y se guardaba por una vía más lenta: si se actualizaba en ese momento, se perdía lo último escrito. Ahora el texto, las páginas, las conexiones y los sitios se guardan al instante, sin esperar a las imágenes, y al abrir se juntan.
- **Se guarda solo**, como con Ctrl+S, a los 8 segundos de parar de escribir (antes, cada 20 minutos). F5, Ctrl+R y «Actualizar» guardan primero y después recargan; si no se pudo guardar, no recargan. Al abrir, lo recuperado queda guardado también en los proyectos.
- **Nuevo reparto en computadora:** una sola fila arriba con los menús (Archivo, Editar, Formato, Ver, Herramientas, Ayuda), Script · Node · Paint y Exportar; la barra de escritura, horizontal, pegada encima de la hoja y de su mismo ancho; y en el panel, el nombre del guion arriba, **Mis guiones** a la vista y las acciones de archivo con el guardado abajo. El panel se cierra con « para dejar la hoja sola. En el teléfono no cambia.
- «Incluir sombreado al exportar» está ahora dentro de los colores de sombreado.
- **Bienvenida** para quien entra por primera vez: qué va a escribir, cómo funciona Guionero, claro u oscuro, y su primer guion con nombre y, si quiere, una guía entre corchetes. Se puede omitir. El repaso queda en **Ayuda** y en **Cuenta**, sin tocar el guion.
- **Botones de las imágenes en Script:** la mano, alinear y las flechas solo salen al hacer clic o tocar la imagen, y se van al tocar o escribir en otra parte. Tocar una imagen ya no hace saltar la hoja ni abre el teclado del teléfono.

## Tildes según la frase, otros idiomas y del nombre al diálogo — 2026-12-30

- **Tildes que dependen de la frase:** «no se que hacer» → «no sé qué hacer», «tu sabes» → «tú sabes», «la casa esta lejos» → «está». Salen en azul cuando la frase se cierra con una coma o un punto, o al pasar a otra línea. **Omitir** vale para esas palabras juntas, no para la palabra en todas partes. Con la duda no se marca nada.
- **Palabras a medias:** «qu en serio», «q haces», «aki» o «komo» se marcan y se ofrece la buena.
- **Otros idiomas:** el inglés dentro de una línea en español, el francés, el portugués, el italiano, el alemán y el japonés corriente no se marcan. Tampoco lo que no se parece a ninguna palabra (nombres). El inglés mal escrito sí.
- Las marcas del corrector no salen al imprimir ni en el PDF.
- **Cambios que llegan de otro dispositivo:** entran sin que la pantalla dé un tirón. Se cambian solo las líneas distintas; antes se escribía la hoja entera otra vez y, al final del guion, bajaba y volvía. El zoom de Node y Paint tampoco se mueve.
- **Botón de comentarios:** más lejos del texto y más discreto mientras no hay comentarios, para no tocarlo sin querer.
- **Al elegir un nombre de la lista**, con Enter o tocándolo, el cursor pasa directo a su diálogo. Con Tab se completa y se sigue en el nombre, para añadir (V.O.).

## Imágenes donde quieras, Node más fluido, Merge nuevo y barra de escritura fija — 2026-12-30

- **Imágenes en Script:** se arrastran desde la computadora a la línea que quieras, se pegan, o se agregan con el botón de imagen (también en el teléfono). Cada una queda unida a su página exacta en Node y con su lienzo en Paint. Una página puede tenerlas en varios sitios.
- **Cada imagen tiene su manita:** aunque haya siete juntas, se lleva una sola a otra línea, a otra página o junto a otra, y Node cambia con ella. Botones para alinear a la izquierda, al centro o a la derecha, también en el PDF.
- **Merge:** una sola entrada azul para todas las imágenes que quieras y una salida azul a la entrada azul de la página. En Script salen por separado y se mueven una por una. Los Merge de antes pasan solos a la forma nueva.
- **Paint:** «Incrustación automática» pone el lienzo en la línea del último cambio en Script. «Mandar a Node» sigue igual. Al dibujar en el lienzo de una imagen agregada, cambia también en Node y en Script.
- **Node más fluido:** el zoom se desliza hacia el cursor, y al arrastrar solo se mueve lo que cambia. **Organizar** pone cada página con sus imágenes al lado. Mayús+D duplica, Supr elimina, Ctrl+Z devuelve el nodo, Ctrl+C y Ctrl+V lo copian. En el teléfono, botones al tocar el nodo; ya no hay × en los nodos.
- **Barra de escritura fija en computadora:** tipos de línea, deshacer, rehacer, negrita, sombreado e imagen, a la izquierda de la hoja y siempre a la vista.
- **Script más rápido:** mientras se escribe ya no se repasa el guion entero ni se guarda otra copia de las imágenes con cada letra.
- **¿ y ¡ también después de una coma**, para varias preguntas seguidas.
- Cambiar el tamaño de la ventana ya no cuenta como un cambio sin guardar.

## El modo oscuro se queda al crear un guion, y letras para elegir el tipo — 2026-12-30

- **Nuevo guion** abre en el modo que se está usando, claro u oscuro. Antes siempre abría en claro.
- En el menú «¿Qué vas a escribir?», una letra elige el tipo: **S** escena, **A** acción, **C** personaje, **P** parentética, **D** diálogo, **T** transición (y luego **C** o **B**) e **I** intro. Es la inicial en inglés y se ve junto a cada opción. Los clics y las flechas siguen igual; con Mayúsculas se escribe texto normal.
- En la lista de **personajes ya usados**, el primero sale elegido: basta Enter. Con las flechas se cambia y con Escape se cierra. Para un nombre nuevo que es el principio de otro (LUIS, si existe LUISA), al borrar letras no se elige ninguno.
- **Signos de apertura:** al escribir ? o ! sin haber abierto la frase, aparece un recuadro con ¿ o ¡ al principio de ella (después del punto y seguido). Enter o un toque lo pone sin mover el cursor. No sale en frases en inglés.

## Buscar y reemplazar, versiones anteriores y un solo botón para abrir — 2026-12-30

- **Buscar y reemplazar** en **Herramientas**, o con Ctrl+F y Ctrl+H. No distingue mayúsculas ni tildes, y al cambiar respeta cómo estaba escrito: MARTA → LUCÍA, Marta → Lucía. «Cambiar todo» se deshace de una vez. En **Personajes**, cada nombre abierto tiene **Cambiar nombre**.
- **Versiones anteriores** en **Herramientas**. Se guarda sola una copia del texto cada 10 minutos mientras se escribe, al salir, antes de un «Cambiar todo» y si se borra mucho de golpe. Se lee antes de volver a ella, y volver también se deshace. Quedan en el dispositivo, sin imágenes ni dibujos.
- **Duración y teleprompter:** lo que se habla de corrido ya no deja de contar porque otra parte del guion tenga personajes. Si hay texto suelto justo antes de un diálogo, un botón junto a la duración ofrece contarlo.
- «Buscar archivo» e «Importar proyecto» hacían lo mismo: ahora hay un solo botón, **Abrir archivo**.
- Archivos nuevos: `guionero-buscar.js` y `guionero-versiones.js`. Los prueba `tests/buscar-versiones.cjs`.

## Escribir seguido ya saca un guion con formato, y Fountain — 2026-12-30

- **Se reconoce lo que se escribe.** Al pulsar Enter, «INT. COCINA - DÍA» pasa a escena; «MARTA», en mayúsculas, o un personaje que ya existe, a personaje; «CORTE A:» a transición, y «(asustada)» debajo de un nombre a parentética. Antes quedaban como acción, y a los nombres se les ponía punto. Un tipo elegido a mano no se cambia.
- **Primera frase:** deja de verse como encabezado mientras se escribe, sin esperar al Enter.
- **Error corregido:** en la computadora, cambiar el tipo de una línea con Tab borraba su texto, y las letras escritas con el selector abierto se perdían.
- **Fountain:** en Exportar, para abrir el guion en Final Draft y otros programas. **Abrir archivo** abre también guiones `.fountain` y `.txt` como proyecto nuevo (`guionero-fountain.js`).
- Un guion nuevo se llama «Mi guion», y Node muestra los tipos de línea en español.

## Personajes: en qué páginas sale cada uno — 2026-12-30

- En **Personajes**, cada nombre se abre con un toque y muestra las páginas donde está («JEFF · Página 1», «JEFF · Página 3»), una sola vez cada una. Otro toque lo cierra. Tocar una página lleva a ese personaje en ella.
- Cuenta la página donde está su nombre y también la siguiente si su diálogo sigue ahí. Los números son los que se ven en el guion.
- «JEFF (V.O.)» y «JEFF (CONT'D)» ya no salen como personajes aparte: son JEFF.

## El aviso de guardado ya no parpadea — 2026-12-30

- **La causa:** al copiar el guion para subirlo, Guionero creía que había otro cambio y volvía a guardar, sin parar y sin que nadie tocara nada. Ese ciclo se quitó; también gasta menos batería.
- Tampoco cambia ya con cada toque o letra: el guion se sigue subiendo igual de rápido, pero «Guardando en tu cuenta…» solo sale si tarda más de 5 segundos.
- Si no hay conexión o no se pudo guardar, se avisa enseguida, como antes.

## Corrector propio: todo el guion, dos idiomas y omitir — 2026-12-29

- Guionero revisa el guion entero al abrirlo, no solo la línea donde se escribe.
- Acepta palabras en español y en inglés, los nombres del guion, risas y letras alargadas («nooo», «ashhh»).
- Al tocar una palabra subrayada salen hasta tres correcciones y **Omitir**. Lo omitido va con la cuenta a los otros dispositivos y se puede volver a marcar en **Configuración → Palabras omitidas**.
- Los diccionarios van dentro de la app: funciona sin internet y nada de lo escrito sale del dispositivo. Licencias en `ortografia/LICENCIAS.md`.
- Deshacer una corrección vuelve a esa palabra en vez de saltar al final del guion.

## Un solo formato y corrector de palabras — 2026-12-29

- **Corrector.** Las palabras mal escritas se subrayan y se corrigen tocándolas, con el corrector del propio teléfono o navegador. En la computadora, un segundo clic derecho abre sus sugerencias. No marca escenas, nombres de personajes ni transiciones, y se apaga en Configuración.

- **Se quitó escribir «por partes»** y sus plantillas (Short, Tutorial, Vlog). Todo guion usa el formato clásico y al crear uno ya no hay que elegir nada.
- Los guiones que se escribieron por partes se abren en formato clásico con todo su texto. Lo pegado con gancho, voz en off o B-roll se sigue ordenando solo.
- El teleprompter y la lista de edición están a mano desde el principio. Quien no los quiera los quita en Configuración.
- Cada escena muestra en su tarjeta cuánto se habla en ella.

## Guionero como app: sin saltos al abrir, sin internet y con actualizaciones — 2026-12-29

- **Pantalla de carga.** Al abrir se ve el logo y, cuando todo está en su sitio, el guion. Ya no aparecen la pantalla de la otra pestaña ni los botones a medio colocar. En la pantalla de inicio del iPhone abre directo.
- **Se instala.** Icono propio en el teléfono y la computadora. En **Configuración → App** están los pasos, la versión y «Buscar actualización».
- **Abre sin internet.** La app queda guardada en el dispositivo. Lo que se escribe sin conexión se guarda y se sube solo al volver, sin recargar.
- **Actualizaciones.** Si sale una versión con Guionero abierto, aparece «Actualizar»: guarda, cambia y vuelve al mismo guion. Con «Luego», entra sola la próxima vez que se abra. Una versión se instala entera o no se instala.
- El punto de la cuenta ya no sale rojo mientras conecta ni se queda en amarillo con un guion vacío.
- **Formato clásico por defecto,** también para YouTube. Escribir por partes (gancho, a cámara, voz en off, B-roll) queda como opción al crear un guion o en **Proyecto**. Los guiones que ya eran por partes siguen igual.

## Cambiar de cuenta ya no quita guiones — 2026-12-29

- **Error grave corregido:** al entrar con otra cuenta en el mismo dispositivo y volver a la primera, la lista salía vacía. Los guiones seguían en la nube, pero Guionero creía que ya los tenía y no los bajaba. Ahora, si falta la copia de un guion en el dispositivo, se baja siempre. Quien los vio desaparecer los recupera al abrir Guionero con su cuenta.
- **Cada cuenta con lo suyo.** Al cambiar de cuenta ya no se pregunta si borrar: los guiones de la anterior se guardan aparte en el dispositivo, incluido lo que no se había subido, y vuelven al entrar con ella. No se mezclan ni se suben a la otra.
- El cambio se hace en una sola operación: si el dispositivo no tiene espacio, no se cambia de cuenta y los guiones quedan como estaban.
- Google Drive va con cada cuenta: la conexión de una no pasa a la otra.
- Un guion que solo tiene notas en Node o comentarios ya no se toma por un guion vacío.

## Guion de YouTube, primera frase, guiones largos y menú Exportar — 2026-12-29

- **Guion de YouTube.** Cada quien elige: en la hoja en blanco, al crear un guion o en **Proyecto** (YouTube / Clásico). Los guiones de antes siguen como estaban y se puede cambiar sin perder texto.
  - Se escribe por partes (gancho, pasos, llamada a la acción…) y lo normal es seguir hablando: Enter deja otra línea de lo que se dice. Hay botones para **Parte**, **A cámara**, **Voz en off**, **B-roll**, **Texto**, **Acción** y **Persona**. «VOZ EN OFF» y «A CÁMARA» se ponen solos cuando cambia la voz.
  - Plantillas de Short, tutorial y vlog, con una pista en gris en cada parte vacía.
  - Se ve cuánto dura cada parte y, aparte, el gancho. El teleprompter y la lista de edición están a mano sin activarlos.
  - No hay tipos de línea nuevos (`guionero-youtube.js`): el PDF, la cuenta y las versiones anteriores de Guionero entienden el guion. El tipo se guarda en `studio.guionMode`, y solo si es de YouTube.
- **Pegar** un guion con «GANCHO», «VOZ EN OFF», «En cámara», «B-ROLL», «Texto en pantalla» o «CTA» pone cada cosa en su línea.
- **Duración:** marcaba 0:00 si se escribía sin elegir «Diálogo». Si el guion no tiene diálogos, personajes ni escenas INT./EXT., ahora cuenta lo escrito, y el teleprompter lo muestra.
- **Primera frase:** quien empezaba a escribir sin más veía su saludo en mayúsculas, como encabezado de escena. Si es una frase, al pulsar Enter queda como texto normal.
- **Guiones largos:** escribir se quedaba atrás. Con 1000 líneas, cada letra tarda unas cuatro veces menos. Desde 120 líneas, el repaso del guion espera a una pausa corta al escribir, y se hace enseguida al salir.
- **Exportar:** PDF, EPUB y el archivo de Guionero están en un solo botón. En el teléfono, el título del guion ya cabe.
- **Paint:** en teléfonos de 360 px, el botón de nuevo lienzo quedaba casi fuera de la pantalla.
- Se quitó el SYNC antiguo (correo y contraseña de Firebase), que estaba escondido, y se borran las credenciales que hubiera dejado en el navegador.
- `tests/youtube-mode.cjs` lo prueba en escritorio, Android e iPhone.

## Paint sin bordes y zoom en las imágenes del Script — 2026-12-28

- **Paint** ya no tiene un borde invisible: la hoja crece sola hacia cualquier lado (también hacia arriba y a la izquierda) cuando se dibuja cerca del borde o se deja algo fuera. Antes los trazos se cortaban arriba y a la izquierda de la hoja. Con el lápiz en la mano, la hoja cubre siempre lo que se ve, así que se puede empezar un trazo, un texto o una forma en cualquier sitio. Ya no se ve la línea suave que marcaba el borde.
- Al crecer hacia arriba o a la izquierda, lo dibujado se corre junto con la vista: nada se mueve en la pantalla. Deshacer también deja todo en su sitio. Las capas guardan dónde empiezan (`ox`, `oy`) y la hoja guarda cuánto se corrió (`origin`).
- Un teléfono no aguanta un lienzo de más de unos 16 millones de píxeles. Al llegar a ese tamaño se recorta el espacio vacío lejos del dibujo; solo si el dibujo mismo ya es así de grande, Paint avisa y no crece más.
- **Script:** al abrir una imagen con doble toque o doble clic, uno se mueve por ella con un dedo o el ratón y la acerca o la aleja pellizcando, con Ctrl + rueda o con los botones − y +, como en Paint. El botón del porcentaje vuelve a la imagen entera y el doble toque acerca justo ahí. Solo se cierra con la **×** (o Escape): tocar fuera ya no la cierra.
- `tests/paint-infinite.cjs` prueba la hoja sin bordes en escritorio, Android e iPhone, y `tests/script-images.cjs` el zoom de la imagen grande.

## Borrar proyectos desde la lista — 2026-12-27

- En **Proyecto → Abrir**, el botón de la lista dice siempre **Proyectos**. Antes llevaba el nombre del guion abierto, que ya sale arriba.
- El recuadro de cada proyecto cubre todo su nombre y su fecha, aunque ocupen varias líneas. Antes las filas se encogían y se pisaban cuando había muchos.
- Cada proyecto tiene una **×** que pregunta «¿Quieres eliminarlo?» y lo borra. También tiene una casilla: se marca con un toque, o se aprieta y se arrastra para marcar todas las que haya hasta ahí. **Eliminar** borra los marcados de una vez.
- Con la cuenta de Google, se borran también de la cuenta y de los otros dispositivos, aunque estuvieran apagados o este no tuviera conexión. Queda una marca con la fecha para que ninguna copia vieja los vuelva a subir. Si después de borrarlo se siguió escribiendo en él en otro dispositivo, se conserva lo escrito. Los archivos de Google Drive no se tocan.
- Se puede borrar el guion que está abierto: se abre el más reciente de los que quedan, o uno en blanco.
- `tests/project-list.cjs` lo prueba en escritorio, Android e iPhone, y `tests/account-sync.cjs` el borrado entre dispositivos.

## Impresión limpia y diez pinceles artísticos — 2026-12-27

- **Imprimir y PDF:** en el papel sale solo el guion, en hoja blanca con letra negra y el número de cada página arriba a la derecha. Antes, desde el teléfono, salían también la barra de tipos, los botones y las pestañas, y el texto se cortaba a la derecha. Los colores elegidos para el Script no se imprimen ni cambian en la pantalla. El sombreado sale solo si está marcado **Incluir sombreado al exportar**.
- Las hojas son tamaño carta, con las columnas de un guion. Los diálogos que siguen en otra hoja llevan (MORE) y (CONT'D). Escenas y nombres van sin negrita, como en un guion impreso; la negrita que pone el usuario se conserva.
- En iPhone y iPad, **PDF** abre el menú de compartir con un archivo PDF: desde ahí se imprime o se guarda. En los demás se abre la ventana de impresión de siempre (`guionero-print.js`).
- **Paint** tiene diez pinceles nuevos: carboncillo, grafito, tinta, caligrafía, acuarela, óleo, pincel seco, aerosol, crayón y salpicadura. Están en la bandeja y en un botón que los muestra juntos con una prueba de cada uno (`guionero-brushes.js`). El borrador queda siempre a la vista.
- `tests/print-paper.cjs` y `tests/paint-brushes.cjs` lo prueban en escritorio, Android e iPhone.

## Iconos propios y panel lateral por secciones — 2026-12-27

- El panel lateral tiene ahora una tira de iconos con cinco secciones, y cada cosa está en la suya: **Proyecto** (título, nuevo guion, abrir y guardar), **Escenas** (una tarjeta por escena, con lo primero que pasa en ella), **Personajes**, **Herramientas** (estructura, copia para el editor, teleprompter y lista de edición) y **Cuenta** (tu cuenta y Configuración). Es igual en el teléfono y en la computadora, y también está completo en Node y Paint.
- Cada tipo de línea (escena, personaje, diálogo, intro, acción, parentética y transición) tiene su propio icono en la barra del teléfono, también con el teclado abierto, y en «¿Qué vas a escribir?». También los botones de arriba, las pestañas y cada opción del panel. Son dibujos SVG propios que toman los colores del tema.
- Con la cuenta abierta, el panel dice **Guardado en tu cuenta**. Antes salía «No guardado» en rojo aunque la cuenta ya lo tuviera: hablaba de la biblioteca del navegador, que se guarda cada 20 minutos o al pulsar **Guardar ahora**.
- Archivos nuevos: `guionero-panel.css` y `guionero-panel.js`. Los botones son los de siempre, con los mismos IDs. `tests/sidebar-scroll.cjs` prueba cada sección en escritorio, Android e iPhone.

## Botón de comentarios más claro y mayúscula al empezar — 2026-12-27

- El globito para comentar una línea era un dibujo suelto, pegado al borde de la pantalla y más abajo que su línea en el teléfono. Ahora es un botón pequeño con fondo y borde, dentro de la hoja, a la altura de la línea y separado del texto. Se puede tocar un poco por fuera. En el teléfono, el margen izquierdo de la hoja creció 17 px para darle sitio.
- Al empezar a escribir una acción, un diálogo o una parentética, la primera letra sale en mayúscula. Solo esa letra: el resto queda como se escribe. No cambia lo que ya estaba escrito, lo pegado, ni los nombres, escenas, transiciones e intro.
- `tests/script-comments.cjs` y `tests/writing-aids.cjs` lo prueban en escritorio, Android e iPhone.

## Sin un trozo de otra hoja al final del guion — 2026-12-26

- En el teléfono, si el guion acababa cerca del final de una hoja, debajo se veía un trozo de otra hoja vacía que no existía. Parecían líneas vacías por borrar, pero al tocarlo el cursor iba al final del último diálogo. Era el papel en blanco que se añade para poder subir la última línea: se pasaba del final de la hoja. Ahora la hoja termina donde le toca y ahí se para la pantalla. La hoja siguiente aparece cuando de verdad escribes en ella.
- El margen de abajo del guion podía asomar unos píxeles de la hoja siguiente, con su número, también en la computadora. Ya no.
- `tests/mobile-script-end-room.cjs` lo prueba con guiones de 44 largos distintos en Android, iPhone y escritorio.

## Tocar una línea borrada te deja en esa línea — 2026-12-26

- En el iPhone, al tocar una línea que habías borrado (por ejemplo arriba del título), la pantalla saltaba al final del guion y marcaba la última línea. Safari dejaba el cursor entre líneas, fuera de toda línea, y la app tomaba la última como la activa. Ahora el cursor entra en la línea que tocaste, la pantalla se queda ahí y lo que escribes va a esa línea.
- `tests/script-tap-empty-line.cjs` lo prueba en iPhone 13, iPhone SE, Android y escritorio.

## Dos pestañas no mezclan guiones, «Descartar cambios» y Ctrl+Z — 2026-12-23

- Con dos pestañas en guiones distintos, lo escrito en una se guardaba encima del guion de la otra, también en la cuenta. Ahora Guionero se usa en una sola pestaña a la vez: la nueva espera a que la otra guarde, y la otra queda en pausa con el botón **Usar Guionero aquí** (`guionero-tabs.js` y `otra-pestana.html`).
- Al cambiar de guion, **Descartar cambios** guardaba los cambios igual. Ahora el guion vuelve a su último guardado, también en la cuenta.
- Ctrl+Z (Cmd+Z en Mac) deshace de una vez un guion pegado, el Enter, borrar todo y el cambio de tipo de línea; lo escrito se deshace por palabras. Se rehace con Ctrl+Y o Ctrl+Mayús+Z. Antes quitaba solo una línea de lo pegado. Cada guion tiene su historial, y se vacía al recargar o si llega un cambio de otro dispositivo (`guionero-undo.js`).
- `tests/tabs-undo-discard.cjs` prueba las tres cosas en escritorio, y las pestañas también en Android y iPhone.

## Entrar una sola vez, y Configuración → Cuenta — 2026-12-23

- Guionero ya no abre la ventana de Google cada vez que entras. La abría Google Drive: su permiso dura una hora y se renovaba con el primer toque en la página. Con la cuenta de Guionero, los guiones se guardan en la cuenta y la copia en Drive espera a que toques su botón.
- La sesión sigue abierta al cerrar el navegador y volver otro día, hasta que la cierres.
- En **Configuración** hay un apartado **Cuenta** con el correo con el que entraste y **Cerrar sesión**, que pregunta antes.
- En Chrome, Edge y Brave, Guionero le pide al navegador que no borre sus datos cuando falte espacio.
- `tests/google-drive-sync.cjs` prueba que al volver a entrar no se abre la ventana de Google, y `tests/account-sync.cjs` prueba la sesión y el apartado Cuenta.

## Mover imágenes a otra línea o página, verlas en grande, y tamaño fijo en el teléfono — 2026-12-21

- Al pasar el cursor sobre las imágenes del Script aparece el botón «⠿ Mover» arriba a la izquierda (en el teléfono se ve siempre). Mantenlo presionado y arrastra: una línea azul marca dónde quedarán, entre dos líneas del guion. Al soltar, las imágenes quedan ahí, también en otra página. Si llegas al borde de la pantalla, la hoja se desliza sola. Con el botón seleccionado, las flechas arriba y abajo del teclado las mueven una línea.
- Si las llevas a otra página, en Node la imagen pasa a estar conectada a esa página. Y si en Node conectas una imagen a otra página, el Script la muestra en esa página. Si esa página ya tenía imágenes, se juntan en la misma fila.
- La línea vacía que quedaba debajo de la imagen para seguir escribiendo no se queda sola cuando la mueves.
- Doble clic sobre una imagen (en el teléfono, doble toque) la abre en grande encima de todo. Se cierra con ×, tocando fuera, con doble clic o con Escape.
- En el teléfono las imágenes ya no se encogen para que quepan 3: todas tienen el mismo tamaño (150 px de ancho); van una al lado de la otra las que caben y las demás bajan. En la computadora siguen 3 a lo ancho.
- `tests/script-images.cjs` prueba mover con el teclado y arrastrando a otra página (con mouse y con el dedo), que Node lo refleje y al revés, la imagen en grande, y el tamaño en el teléfono.

## Imágenes pequeñas y en fila en el Script — 2026-12-21

- En el Script, las imágenes de una página ya no salen dentro de un cuadro grande oscuro con «REFERENCIAS VISUALES · PÁGINA 01». Cada imagen es un recuadro pequeño (168 px de ancho en la computadora), y con una sola imagen solo se ve ese recuadro.
- Varias imágenes de una página van una al lado de la otra, 3 a lo ancho; las demás bajan a la fila siguiente. En el teléfono, las 3 se encogen para caber a lo ancho de la hoja.
- Ya no salen letreros debajo de cada imagen (el nombre o «⇉ Merge»). El nombre sigue al pasar el ratón y para los lectores de pantalla.
- La imagen deja poco espacio con el texto: el mismo de una línea en blanco, como entre dos partes del guion.
- Las imágenes se cambian de puesto desde el Script: cada una tiene ‹ y › (en la computadora aparecen al pasar el ratón; en el teléfono se ven siempre). En la computadora también se puede arrastrar una imagen encima de otra. El orden se guarda en la conexión de cada imagen con su página, así Node y Script muestran lo mismo y sigue igual en otros dispositivos. Mover imágenes no cambia el texto.
- `tests/script-images.cjs` lo prueba en escritorio (Chromium y WebKit), Android 360 e iPhone SE, con la hoja normal y en modo nocturno.

## Sin la etiqueta «Merge» suelta en el Script — 2026-12-20

- Debajo de una imagen de Merge en el Script salía una segunda etiqueta «⇉ Merge» (y «▰» con el nombre del fondo, si la página estaba en uno), como un mensaje suelto. Eran etiquetas de organización de Node; ya no se ponen en el Script. El nombre del Merge sigue en la tarjeta de la imagen.
- `tests/node-images.cjs` comprueba que no hay etiquetas sueltas en el Script.

## Paint blanco, «Mandar a Node» y una imagen directo a una página — 2026-12-20

- Paint siempre fue blanco con puntitos, pero el modo nocturno de Brave (y la extensión Dark Reader) lo oscurecía y cambiaba también el color de la hoja del Script. `index.html` ahora lleva `<meta name="darkreader-lock">`: Guionero ya tiene su modo oscuro, así que esos navegadores no le cambian los colores. Paint queda blanco con puntitos y la hoja del Script con su color (#2c3b48).
- En Paint, el botón de compartir tiene una sola opción, «Mandar a Node»: el lienzo pasa a Node como nodo de imagen, que se conecta a un Merge o directo a una página. «Actualizar la copia en Node» y «Exportar imagen PNG» pasaron al menú de «Más opciones». En la galería y en la barra de lo seleccionado también dice «Mandar a Node».
- En Node, al arrastrar una línea ya no hay que soltarla justo encima del punto pequeño: vale soltarla cerca del punto o encima del nodo, y se usa el punto de ese nodo que acepta la conexión. Así la salida azul de una imagen se conecta directo a la entrada azul de una página. El Merge sigue para juntar varias imágenes en una página.
- `tests/node-images.cjs` prueba soltar la línea azul de la imagen encima de la página en escritorio, Android e iPhone.

## Sin la × junto a los números de página, y sin pantalla oscura al final — 2026-12-20

- Junto al número de cada hoja del Script ya no aparece el botón × para borrar esa página: era grande y estorbaba, sobre todo en el teléfono.
- Una página se sigue pudiendo borrar desde Node: abre la página y pulsa «Eliminar página».
- En el iPhone, al deslizar hasta el final de la última hoja, la pantalla parpadeaba y se quedaba oscura. Para repartir las hojas, Guionero quitaba todos los márgenes de cambio de hoja y los volvía a poner, aunque nada hubiera cambiado. Ahora mide sin tocar nada, calcula dónde cae cada línea y solo cambia los márgenes que de verdad cambian. Si no escribiste nada, la página no se toca.
- La pantalla solo sigue a la línea donde escribes cuando esa línea pasa a la hoja siguiente, no cada vez que se reparten las hojas.
- `tests/script-page-layout.cjs` comprueba que junto a los números no hay botones, que repartir las hojas sin cambios no toca la página, y que al escribir y al borrar las líneas quedan en la hoja correcta.

## Al bajar al final de la última hoja, Guionero ya no te sube solo — 2026-12-20

- En el teléfono, al deslizar hasta el final de la última hoja, la pantalla saltaba sola al principio de esa hoja.
- La causa: para repartir las hojas, Guionero quita un momento los márgenes de cambio de hoja y vuelve a medir. Mientras tanto el guion es más corto y, si estabas al final, el navegador te subía; Safari del iPhone no volvía a bajar. Ahora se guarda dónde estabas y se vuelve ahí al terminar.
- Además, las hojas solo se vuelven a repartir cuando cambia el ancho de la ventana, no cuando la barra del navegador aparece o desaparece al deslizar.
- Prueba nueva en `tests/script-page-layout.cjs`: al final de un guion largo, repartir las hojas, cambiar el alto de la ventana y volver a dibujar el guion no mueven la pantalla (iPhone 13, Android y escritorio).

## Hojas separadas en el guion, como en un programa de guiones — 2026-12-20

- El guion se ve repartido en hojas: entre una hoja y otra hay una franja, y cada hoja tiene margen arriba y abajo. Antes la raya del cambio de página podía cortar una línea por la mitad; ahora ninguna línea queda cortada ni metida en los márgenes.
- El número de página va arriba a la derecha de cada hoja, con punto («2.»), como en un guion.
- El nombre del personaje nunca se queda solo al final de una hoja: baja con su paréntesis y su diálogo. Un encabezado de escena tampoco se queda solo.
- Si un personaje sigue hablando en la hoja siguiente (varios párrafos de diálogo seguidos), al final de la hoja aparece (MORE) y arriba de la siguiente «NOMBRE (CONT'D)». Se dibujan aparte: no entran en el texto del guion ni en las copias.
- En el teléfono la hoja también se ve como un guion: letra de 16 px, una línea entera en blanco entre partes, el diálogo al 15 % con 70 % de ancho, el paréntesis al 25 % y el nombre al 35 %, sin centrar. Antes el diálogo ocupaba casi todo el ancho y el nombre iba centrado.
- Al imprimir o guardar como PDF no quedan huecos: la impresora hace sus propias hojas.
- Archivo nuevo `guionero-script-pages.js`; las medidas de las hojas están en `guionero-script-page.css` (`--guionero-page-gap`, `--guionero-page-top`, `--guionero-page-bottom`).
- `tests/script-page-layout.cjs` prueba un guion largo en escritorio (Chromium y WebKit), Android e iPhone: ninguna línea cortada, el nombre baja con su diálogo, (MORE) y (CONT'D) en su lugar, número arriba de cada hoja y nada de esto al imprimir.

## Hoja de guion estándar en la computadora y en el PDF — 2026-12-20

- En la computadora, la hoja del guion se reparte como una página de guion de verdad (carta, Courier de 12 puntos, 10 letras por pulgada):
  - Escena y acción a 1,5" del borde izquierdo y 1" del derecho: unas 60 letras por línea.
  - Diálogo de 35 letras por línea, 10 letras más adentro que la acción (antes le cabían unas 49).
  - Paréntesis 15 letras más adentro, de 25 letras de ancho.
  - El nombre del personaje ya no va centrado: empieza siempre en la misma columna, 20 letras más adentro.
  - Una línea entera en blanco entre una parte y otra (antes media), ninguna entre el nombre, su paréntesis y su diálogo, y dos antes de cada escena.
  - La letra es más grande (17,2 px en la hoja de 880 px), para que quepan las mismas letras por línea que en el papel. El tamaño de letra de Configuración la sigue agrandando o achicando.
- Imprimir o guardar como PDF sale con esas mismas medidas en pulgadas, desde la computadora y desde el teléfono.
- Si la ventana de la computadora es estrecha, el diálogo, el paréntesis y el nombre se acomodan para no salirse de la hoja.
- Prueba nueva `tests/script-page-layout.cjs` con la página modelo (Diane y Rufo) en escritorio (Chromium, WebKit y Windows con Courier New de verdad), Android (Pixel 7) e iPhone 13, en pantalla y al imprimir.

## Parentética solo con la emoción al pegar un guion — 2026-12-20

- Al pegar un guion hecho por una IA, el paréntesis bajo el nombre del personaje se queda solo con cómo se siente o cómo dice la línea: «(serio)», «(en voz baja)», «(con miedo)», «(susurrando)».
- Lo que el personaje hace o lo que se ve pasa a una línea de Acción justo antes de su nombre, con las mismas palabras. «(Levantas un vaso, serio)» queda como la acción «Levantas un vaso.», luego ENMA y luego «(serio)».
- Ninguna acción queda entre el nombre y su diálogo. Si el gesto llega después de que el personaje ya habló, la acción va debajo de ese diálogo y, si sigue hablando, su nombre se escribe otra vez.
- «(normal, como si nada)», «(casi llorando)» o «(impactada)» se quedan en el paréntesis.
- Funciona en los guiones de cine (nombre en su línea o NOMBRE: diálogo) y en los guiones de YouTube con indicaciones entre corchetes.
- Una indicación como «a cámara» o «empapado» también pasa a acción, porque no es una emoción.
- Solo cambia lo que se pega. Lo que escribes a mano en una parentética no se toca.

## Comentarios en las líneas del guion — 2026-12-20

- Junto a la línea donde escribes aparece un globito. Al tocarlo se abre un panel: escribes el comentario y pulsas Enter (Mayús+Enter hace un salto de línea; en el teléfono también sirve la flecha de enviar).
- Cada comentario muestra quién lo escribió (el nombre de la cuenta de Google, o «Tú») y cuándo, con **Resolver**, **Quitar** y **Responder**. Quitar pide confirmar. Los resueltos se esconden y se ven con **Ver resueltos**; desde ahí se pueden **Reabrir**.
- Las líneas con comentarios abiertos muestran el globito relleno (con el número si hay más de uno). En la computadora, Ctrl+Alt+M abre los comentarios de la línea del cursor y Escape los cierra.
- Los comentarios se guardan con el guion (`localState.comments`): van en la biblioteca, en los archivos `.guionero`, en Google Drive y en la cuenta de Google, y aparecen en vivo en los otros dispositivos. No entran en el texto del guion, el PDF, el EPUB, el teleprompter ni la copia para el editor.
- Cada comentario recuerda su línea; si el guion se vuelve a dibujar o se agregan líneas arriba, vuelve a la misma línea por su texto y su posición. Si la línea se borra, el comentario se muestra en la línea más cercana en vez de perderse.
- Los colores siguen los de la hoja del editor, así que se ven igual de bien en la hoja blanca y en la oscura.
- Archivos nuevos `guionero-comments.js` y `guionero-comments.css`; en `index.html` solo se cargan y se guarda el dato con el guion. Pruebas nuevas `tests/comments-unit.cjs` y `tests/script-comments.cjs` (computadora, Android, iPhone 13 e iPhone SE, con capturas), y un paso de comentarios en vivo en `tests/account-sync.cjs`.

## Hoja de escribir oscura con letras blancas — 2026-12-20

- La hoja donde se escribe el guion ahora es azul grisáceo (#2c3b48, el color de la foto de referencia) con letras blancas, en modo claro y en modo nocturno. El formato no cambia: tipo de letra, tamaños, mayúsculas, sangrías y márgenes de escenas, acciones, personajes, paréntesis, diálogos y transiciones siguen igual.
- La raya entre páginas, el borde de la hoja, el cursor y el texto guía de las líneas vacías siguen el color de la hoja para verse sobre el fondo oscuro. La línea donde escribes se ve un poco más clara (#31465b), como en la foto.
- Quien tenía la hoja blanca de antes sin haberla cambiado pasa a la hoja oscura una sola vez. Un color elegido a mano en Configuración se respeta, y desde Configuración se puede volver a la hoja blanca.
- En Configuración (Editor Script → Fondo del editor) se puede elegir el color de la hoja que uno prefiera. Antes, si el fondo elegido era claro y la letra se ajustaba sola, ese fondo no se guardaba al volver a abrir; ahora sí.
- Imprimir o guardar como PDF sigue saliendo en papel blanco con letra negra. Los menús, el teleprompter y la copia para el editor de video no cambian.
- Prueba nueva `tests/script-dark-page.cjs` en computadora, Android (Pixel 7) e iPhone 13.

## Nodos de imagen en Node — 2026-12-20

- «Enviar a Node» desde el menú de un lienzo en la galería de Paint mandaba un cuadro en blanco. Guardaba el lienzo mientras todavía se estaba cargando. Ahora manda el dibujo, y el dibujo guardado tampoco se toca.
- Node recibe solo la parte dibujada del lienzo, con un margen. Antes recibía el lienzo entero de 2400 × 1600, y un dibujo pequeño casi no se veía en el nodo ni en Script. Un lienzo o una capa vacíos ya no crean un nodo en blanco.
- La imagen enviada aparece en la parte de Node que se ve, seleccionada, con un aviso de cómo unirla a una página.
- En el teléfono las líneas salían separadas de sus puntos (los nodos son más estrechos que en la computadora). Ahora cada línea sale del centro de su punto en cualquier pantalla.
- Dos toques sobre un nodo abren su editor también en el iPhone, donde el doble clic no llegaba.
- El panel de un nodo de imagen ya no incrusta el Paint antiguo, que en el teléfono no tenía herramientas y no cambiaba la imagen. Ahora muestra la imagen, permite cambiar el nombre, abrir su lienzo en Paint, actualizarla con lo que tiene el lienzo, desactivarla o eliminarla.
- En el teléfono, Ajustar vista y Ordenar páginas dejan libre el botón «Opciones de Node», que tapaba la parte de arriba de los nodos. Ordenar coloca los Merge junto a las páginas y no lejos a la derecha.
- La vista previa de las imágenes tiene tamaño fijo y fondo de cuadros claros, así se ven las imágenes pequeñas o transparentes, también con el tema oscuro.
- Prueba nueva `tests/node-images.cjs` en escritorio, Android 360 e iPhone SE.

## Los teléfonos cargan la versión nueva al momento — 2026-12-20

- Los archivos de Guionero (`guionero-*.js` y `.css`) se cargan con `?v=` en `index.html`. Así, al publicar un cambio, el navegador no sigue usando una copia vieja guardada de esos archivos (GitHub Pages deja que se guarden unos 10 minutos). Cambia el número de `?v=` cuando cambies esos archivos.

## Google Drive sin avisos con la cuenta de Google — 2026-12-20

- Con la cuenta de Google de Guionero, los guiones ya se sincronizan entre dispositivos por la cuenta. Google Drive pasa a ser solo una copia: siempre guarda la versión de este navegador y ya no muestra «Este guion cambió en dos lugares» al abrir Guionero ni al escribir. La versión anterior queda en el historial de versiones de Drive.
- Sin la cuenta (por ejemplo, en otra dirección), Drive sigue preguntando como antes.
- Prueba nueva en `tests/google-drive-sync.cjs`: con cuenta, Drive cambiado por otro dispositivo no abre ninguna ventana, ni al escribir ni al volver a abrir.

## Final del guion en el teléfono — 2026-12-20

- En el teléfono ya no se puede bajar hasta que el papel desaparece y solo queda fondo negro. Se baja hasta que la última línea queda arriba de la pantalla, sobre papel en blanco, y ahí se para.
- La causa era el número de la última página: se colocaba a la altura de una página entera aunque el papel fuera más corto, y estiraba la zona por la que se baja. Ahora el número se queda dentro del papel y el papel en blanco del final no cuenta como otra página.
- Con el teclado abierto, lo que se escribe sigue quedando por encima del teclado.
- Tocar el papel en blanco del final pone el cursor al final de la última línea.
- En la computadora no cambia nada.
- Prueba nueva `tests/mobile-script-end-room.cjs` en Android (Pixel 7 y 360 px), iPhone 13 e iPhone SE, con el teclado abierto y cerrado, y en escritorio.

## Enter en una línea que se escribió y se borró — 2026-12-20

- Si escribes en una línea y luego borras todo, Enter abre el cuadro de opciones (escena, personaje, acción…) igual que en una línea nueva. Antes, sobre todo en el iPhone, Enter no hacía nada.
- La causa: al borrar, el navegador deja una marca invisible que sostiene el cursor, y Guionero la quitaba en ese momento. Ahora se deja en la línea donde está el cursor; al guardar, esa línea cuenta como vacía.
- En una línea vacía, Mayúsculas+Enter también abre el cuadro (el teclado del iPhone activa Mayúsculas solo al empezar una frase), y cuentan como vacía los espacios invisibles que dejan algunos teclados.
- Con el cuadro abierto, otro Enter lo cierra y pasa a una línea nueva, como antes.
- Prueba nueva en `tests/script-enter-flow.cjs` (computadora, Android Pixel 7 e iPhone 13): escribir, borrar letra a letra o todo de una vez, y Enter.

## Entrar con Google y guiones sincronizados en vivo — 2026-12-20

- En la web publicada, Guionero pide entrar con una cuenta de Google (Firebase Authentication). La sesión se queda abierta en cada dispositivo; no hay que volver a entrar cada hora.
- Todos los guiones se guardan en la cuenta (Firebase Realtime Database) y aparecen en cualquier teléfono, tablet o computadora donde se entre con ella. Si un dispositivo solo tenía un guion vacío, abre el más reciente de la cuenta.
- Si el mismo guion está abierto en dos dispositivos, lo que se escribe en uno aparece en el otro en uno o dos segundos. Si se escribe en los dos exactamente a la vez, se queda el último cambio.
- La primera vez que se entra en un dispositivo, los guiones que ya tenía se suben a la cuenta sin borrar nada. Si un guion cambió aquí sin conexión y también en otro dispositivo, la versión de aquí se guarda aparte.
- Las imágenes y capas de Paint se suben una sola vez por contenido; el historial de deshacer de Paint no se sube.
- Botón nuevo **Cuenta** arriba (en el lugar del antiguo SYNC), con el estado y **Cerrar sesión**. Si en un dispositivo entra otra cuenta, sus guiones no se mezclan con los que ya había.
- Se quita el SYNC antiguo, que pedía clave de Firebase, correo y contraseña y guardaba un solo guion.
- Mientras `firebase` esté vacío en `guionero-config.js`, Guionero funciona como antes. Pasos en `docs/CUENTA_GOOGLE.md`.
- Prueba nueva `tests/account-sync.cjs` con un Firebase simulado: computadora, Android (Pixel 7) e iPhone 13 a la vez.

## Panel lateral que baja entero — 2026-12-19

- Todo el panel de la izquierda (o el menú ☰ en el teléfono) baja con la rueda del ratón, el panel táctil o el dedo. Las escenas y los personajes se ven completos debajo de la barra de búsqueda, que se queda donde estaba.
- La lista de escenas y personajes ya no es una cajita aparte con su propia barra, que en una pantalla baja quedaba de pocos píxeles y solo se movía con flechas pequeñas.
- Prueba nueva `tests/sidebar-scroll.cjs` en escritorio (1366×768 y 1280×620), Android (Pixel 7), iPhone 13 e iPhone SE.

## Arreglo del menú de escenas y de líneas vacías — 2026-12-18

- Al elegir INT., EXT. o INT./EXT. con el dedo en el iPhone, lo elegido queda escrito en la escena y el cursor se queda al lado para seguir escribiendo el lugar. El toque ya no elige otra opción ni mueve el cursor a la línea de abajo.
- Después de elegir INT. (o EXT.) solo se ofrecen los lugares que ya usaste, no otra vez INT./EXT.
- Enter sin elegir nada: con la lista de escena abierta en una línea vacía, o con el menú de tipos abierto, la lista se cierra, esa línea se queda vacía y se pasa a una línea nueva. En esa línea nueva, Enter vuelve a abrir el menú de tipos. En una escena con texto, Enter cierra la lista y pasa a la acción como siempre.

## Copia para el editor — 2026-12-18

- Nuevo botón **🎬 Copia para el editor** en GUIONES, debajo de Google Drive. Arma un archivo `.html` con el guion abierto que el editor de video abre en cualquier teléfono o computadora, sin cuenta: lista de edición, índice de escenas con enlaces y guion completo con las acciones (lo que se ve) y los diálogos (lo que se dice) en colores distintos.
- La lista de edición es la misma de Guionero (`window.GuioneroEditList.getItems()`): acciones en orden, agrupadas por escena, con las que ya marcaste como hechas y lo que se dice justo después. Cada acción lleva un número (A1, A2…) en la lista y en el guion, para encontrar rápido cada momento al cortar. Si esa lista no está, la copia la arma con las acciones de cada escena.
- En el teléfono, **Compartir…** abre la hoja de compartir (WhatsApp, correo, etc.); en la computadora, **Descargar** guarda el archivo. La copia es solo para leer, no lleva scripts y no se actualiza sola.

## Ayudas al escribir — 2026-12-18

- Personajes: al escribir un nombre (o al elegir PERSONAJE en una línea vacía) aparece una lista con los personajes que ya están en el guion, los más usados primero. Se elige tocándolo, o con las flechas y Enter.
- Escenas: al empezar una escena se sugieren INT. (interior), EXT. (exterior) e INT./EXT.; después de elegirlo aparecen los lugares que ya usaste con ese principio.
- Punto automático: al pulsar Enter al final de un diálogo o una acción que no termina en puntuación, se añade el punto. No se pone en personajes, parentéticas, escenas, transiciones ni intro, ni después de `?`, `!`, `…`, `:`, un emoji o una nota entre corchetes.
- Duración estimada: encima del guion (y en el menú lateral) se muestra cuánto durará el video según las palabras de los diálogos, a unas 150 palabras por minuto. No cuenta lo que va entre corchetes o paréntesis.

## Teleprompter y lista de grabación y edición — 2026-12-18

- Nueva sección **Herramientas de grabación** en Configuración con dos casillas, apagadas al principio: **Modo teleprompter** y **Lista de grabación y edición**. Al activarlas aparecen como botones en el menú, debajo de ESTRUCTURA y CONFIGURACIÓN. Los ajustes se recuerdan en el dispositivo.
- Teleprompter: pantalla negra con solo lo que se dice (diálogos, el nombre cuando cambia quien habla y las parentéticas en pequeño; sin acciones). Cuenta 3-2-1 y sube solo. Controles de velocidad, tamaño de letra, modo espejo, volver al inicio y cerrar; tocar el texto pausa o sigue. Teclado: espacio, flechas, + y −, Inicio y Esc. Mantiene la pantalla encendida donde el navegador lo permite.
- Lista de grabación y edición: junta sola todas las líneas de ACCIÓN del guion, en orden, agrupadas por escena, con lo que se dice justo después para encontrar el punto al editar. Se actualiza mientras se escribe. Cada acción se puede marcar como hecha. Se copia o se descarga como archivo de texto (.txt), que se abre en cualquier teléfono o PC.
- API para otras partes de Guionero: `window.GuioneroEditList` (`getItems`, `getSections`, `fromBlocks`, `toText`, `download`, `open`, `isEnabled`, evento `guionero-edit-list-change`), `window.GuioneroTeleprompter` y `window.GuioneroProduction`. Código en `guionero-production.js` y `guionero-production.css`.

## Pegar guiones de video para presentador — 2026-12-18

- Al pegar un guion de YouTube sin nombres de personaje (el texto hablado suelto y las indicaciones entre corchetes, paréntesis o en cursiva), el texto hablado va como diálogo del presentador. El nombre se toma de "soy Enma", "me llamo…" o "I'm…"; si no aparece, se usa PRESENTADOR.
- Las indicaciones cortas antes de hablar ("[Levantas un vaso, serio]") van como parentética; las largas o de edición ("[Zoom dramático. Efecto de trueno.]") como acción. Secciones como "[INTRO, a cámara]" o "**GANCHO (0:00–0:15)**" van como Intro, y un título entre comillas también.
- Las frases de la IA antes y después del guion ("Listo, aquí va…", "¿Quieres que…?") quedan como acción y no como diálogo.
- Prueba Android: los ids de toque se reducen a una cifra, porque el Chromium nuevo rechaza ids mayores de 15.

## Pegar guiones de una IA — 2026-12-18

- Al pegar en Script (o en el editor de página de Node) un guion copiado de Claude, ChatGPT, Gemini u otra IA, cada parte va a su tipo de línea: escena, acción, personaje, parentética, diálogo, transición e intro. Se quitan las marcas de Markdown (`**`, `*`, `#`, bloques de código) y se conserva la cursiva o negrita dentro de diálogos y acciones.
- Reconoce encabezados `INT./EXT.`, `ESCENA 1`, nombres en mayúsculas o en negrita (solos en su línea o con `NOMBRE: diálogo`), extensiones como `(V.O.)`, acotaciones entre paréntesis, corchetes o cursiva, transiciones como `CORTE A:`, `FADE OUT.` o `FIN`, y secciones de guion de video como `[INTRO]`. También lee el HTML que se copia al seleccionar texto en el chat.
- Solo se ordena lo que parece un guion (al menos tres líneas con escenas, transiciones o varios personajes con diálogo). Una frase, una lista o unas notas se pegan como antes.
- Copiar y pegar líneas dentro de Guionero conserva su tipo.

## Correcciones — 2026-12-14

- Seguridad: el saneamiento del texto Script ahora elimina todos los atributos de los `span` (por ejemplo `onmouseover` u `onclick`) que podían llegar desde un archivo `.guionero` importado o desde la sincronización, y conserva solo el sombreado permitido.
- Crear un guion nuevo desde Node o Paint vuelve a Script; la llamada anterior a `switchTab` nunca se ejecutaba porque esa función no es global.
- EPUB: las líneas de parentética ya no se exportan con el estilo de acción y la fecha de modificación es la de la exportación.
- Eliminadas claves duplicadas en el diccionario de traducción.

## Experiencia móvil Android — 2026-10-30

- Añadida detección Android basada en plataforma y capacidades táctiles; la nueva interfaz solo se activa en dispositivos Android táctiles.
- Añadida barra de navegación inferior y navegación lateral desplegable con áreas seguras de pantalla.
- Añadido modo de escritura enfocado para Script, con restauración de controles, selección de texto y ajuste al viewport visible cuando aparece el teclado.
- Reorganizado Notes con barra de opciones desplegable y panel de edición móvil.
- Reorganizado Paint con cajones temporales de herramientas, capas y objetos, barra flotante de zoom, porcentaje, Fit y vista 100%.
- El tablero de Paint es blanco en Android tanto en tema claro como oscuro; el canvas raster y las capas no se aplanan, y las exportaciones de capa conservan transparencia.
- Evita que un pinch de dos dedos convierta un arrastre de objeto en movimiento; el gesto de navegación cancela el gesto de un dedo antes de mover/zoomear la cámara.
- Ampliadas las pruebas de Chromium/Playwright a teléfono y tableta, vertical y horizontal, con comparación automatizada del escritorio frente al HTML previo de main.



## Revisión de Android para teléfonos — 2026-10-29

- Adaptado Paint a un panel de capas superior en orientación vertical para ampliar el área útil del lienzo.
- Conservada la disposición lateral de capas en horizontal y habilitado el menú lateral en teléfonos Android apaisados con ancho superior a 650 px.
- Aumentados a 42–44 px los controles táctiles de Android y limitado el alto de las barras para que el lienzo conserve espacio.
- Ampliada la batería Playwright a tres tamaños/orientaciones Android y a pulsaciones táctiles reales sobre los controles plegables de Paint.

## Versión consolidada — 2026-10-29

- Reunida la aplicación web en `index.html` para facilitar su publicación como repositorio.
- Incorporadas las mejoras recientes del selector de proyectos, importación de archivos `.guionero`, estructura narrativa y configuración.
- Endurecido el arranque de las mejoras opcionales para que un inicializador que falle no impida intentar inicializar los demás.
- Añadida una capa de acceso seguro al almacenamiento con alternativa de sesión cuando el almacenamiento del navegador no está disponible.
- Añadidos README, informe de validación, comprobación local y flujo de GitHub Actions.

Las pruebas actuales son de humo y de sintaxis; consulta `docs/VALIDATION.md` para conocer el alcance real.
