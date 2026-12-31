# Guionero Studio

Editor web de guiones con espacios de trabajo **Script**, **Node** y **Paint**. La aplicación se publica como sitio estático y no necesita un paso de compilación para abrirse.

## Empezar

1. Descarga o descomprime el repositorio completo, no solo `index.html`.
2. Abre `index.html` con una versión reciente de Chrome, Edge o Firefox, o sirve la carpeta desde un servidor HTTPS.
3. Crea un proyecto. Guionero guarda cambios en el almacenamiento del navegador; usa **Guardar como** para exportar un archivo `.guionero` con los datos de Script, Node y Paint.

El comportamiento del almacenamiento puede variar con el navegador, el modo privado y el uso de `file://`. Para proyectos importantes, conserva una exportación `.guionero` fuera del navegador.

## Estructura del repositorio

- `index.html`: documento principal, interfaz, estilos generales y la mayor parte de la lógica de la aplicación.
- `guionero-mobile-crossplatform.css` y `guionero-mobile-crossplatform.js`: estilos y adaptación de interacción para navegadores móviles táctiles. Ambos archivos se cargan desde `index.html`.
- `guionero-tabs.js` y `otra-pestana.html`: Guionero se usa en una sola pestaña a la vez, para no mezclar guiones.
- `guionero-print.js`: hojas de papel y PDF del guion.
- `guionero-brushes.js`: pinceles artísticos de Paint.
- `guionero-ortografia.js` y `ortografia/`: corrector en español e inglés. Los diccionarios se crean con `scripts/ortografia/crear.py`.
- `guionero-tildes.js` y `ortografia/`: tildes que dependen de la frase.
- `guionero-panel.css` y `guionero-panel.js`: iconos y panel lateral por secciones.
- `guionero-distribucion.css` y `guionero-distribucion.js`: reparto de la pantalla en computadora: menús, lista de guiones y barra de escritura encima de la hoja.
- `guionero-bienvenida.css` y `guionero-bienvenida.js`: bienvenida de la primera vez y repaso de cómo funciona.
- `guionero-buscar.js`: buscar y reemplazar en el guion.
- `guionero-versiones.js`: versiones anteriores del guion, guardadas en el dispositivo.
- `guionero-undo.js`: deshacer y rehacer en el guion.
- `guionero-google-drive.js`: guardado automático opcional en Google Drive.
- `guionero-comments.js` y `guionero-comments.css`: comentarios en las líneas del guion.
- `guionero-config.js`: configuración editable, como el ID de cliente de Google para Drive.
- `package.json`: declara el comando local `npm run check`; no declara dependencias de ejecución.
- `scripts/check-html.js`: revisa la sintaxis JavaScript embebida, IDs duplicados, elementos esenciales, política CSP y recursos móviles referenciados.
- `tests/`: pruebas automatizadas de navegador para escritorio, Android emulado, iPhone/WebKit y flujos del editor Script.
- `.github/workflows/`: validación en pull requests, auditoría móvil en ramas configuradas y publicación en GitHub Pages.
- `docs/VALIDATION.md`: alcance y límites de las pruebas.
- `docs/TECHNICAL_AUDIT.md`: mapa técnico de almacenamiento y hallazgos verificados.
- `CHANGELOG.md`: historial resumido de cambios.

La lógica todavía está repartida entre varios bloques JavaScript dentro de `index.html` y el puente móvil externo. No se ha migrado a módulos Vite.

## Características

- Formato clásico de guion para todo, también para YouTube.
- Se instala en el teléfono o la computadora, abre sin internet y avisa cuando hay una versión nueva.
- Editor Script con bloques de escena, acción, personaje, parentética, diálogo, transición e intro.
- Espacios de trabajo Node y Paint.
- Biblioteca de proyectos, cambio de proyecto, importación y exportación `.guionero`.
- Guardado local con respaldo de datos grandes mediante IndexedDB.
- Guardado automático opcional en Google Drive.
- Cuenta de Google con los guiones sincronizados entre dispositivos (Firebase Authentication y Realtime Database).
- Comentarios en las líneas del guion (globito junto a la línea) con Resolver, Quitar y Responder; se guardan y sincronizan con el guion.
- Exportación EPUB generada en el navegador.
- Exportación e importación de Fountain, e importación de guiones `.txt` (`guionero-fountain.js`).
- Exportación PDF mediante el cuadro de impresión del navegador (**Imprimir / Guardar como PDF**).

### Límites actuales

- La exportación PDF depende de la paginación y del diálogo de impresión del navegador. El editor muestra una numeración visual propia, pero no implementa un motor PDF con paginación y pies de página controlados por la aplicación.
- No hay manifiesto PWA ni service worker; GitHub Pages no ofrece actualmente una instalación PWA ni una caché offline administrada por Guionero.
- No se usa todavía la File System Access API para mantener un archivo sincronizado directamente con una carpeta elegida por el usuario. La exportación e importación de archivos sigue disponible mediante el selector y las descargas del navegador.

## Guardado y sincronización

### Guardado local

Script, el modelo Node/Paint y la biblioteca de proyectos son partes distintas del estado y tienen respaldos propios. La arquitectura actual conserva claves locales existentes por compatibilidad y usa IndexedDB para proyectos y datos gráficos grandes. No borres el almacenamiento del sitio sin exportar antes tus proyectos.

Los nombres de las claves, las bases IndexedDB y el orden de guardado se describen en [la auditoría técnica](docs/TECHNICAL_AUDIT.md). Esa separación explica por qué no es seguro fusionar todas las escrituras en una sola clave sin pruebas de migración y recuperación.

### Cuenta de Google y sincronización

En la web publicada se entra con una cuenta de Google y los guiones se guardan en esa cuenta (Firebase Authentication y Realtime Database). Lo que se escribe en un dispositivo aparece en los demás. La configuración está en `guionero-config.js` y los pasos en [docs/CUENTA_GOOGLE.md](docs/CUENTA_GOOGLE.md). El SYNC antiguo, con correo y contraseña de Firebase, se quitó el 2026-12-29.

### Guardado automático en Google Drive

Guionero puede guardar todos los guiones de tu biblioteca en una carpeta de tu Google Drive unos segundos después de cada cambio, sin servidor propio. Necesita un ID de cliente de Google Cloud que se crea una sola vez y se pega en `guionero-config.js`. Los pasos y el funcionamiento están en [docs/GOOGLE_DRIVE.md](docs/GOOGLE_DRIVE.md).

Solo pide el permiso `drive.file` (los archivos que crea Guionero). El permiso de Google dura una hora y se guarda en el almacenamiento del navegador; después, el botón pide reconectar con un toque. Antes de subir, Guionero compara la versión de Drive con la última que subió ese navegador y no sobrescribe cambios de otro dispositivo sin preguntar. El guardado local sigue siendo el principal.

La política CSP actual limita `object-src`, `base-uri` y los destinos `connect-src` necesarios para el funcionamiento local, Firebase y Google Drive. Es una defensa limitada de seguridad; por sí sola no sustituye la sanitización de contenido ni una política estricta de scripts.

## Validar el código

Se requiere Node.js. Ejecuta desde la raíz:

```bash
npm run check
```

La validación local revisa la sintaxis de JavaScript embebido, IDs duplicados, elementos esenciales, recursos móviles referenciados y algunos invariantes de seguridad. No equivale a probar exhaustivamente cada operación de la aplicación.

Los workflows principales son:

- `.github/workflows/guionero-browser-validation.yml`: validación en pull requests, incluida la batería Playwright.
- `.github/workflows/android-audit.yml`: pruebas de regresión móvil y comparación de escritorio para las ramas configuradas.
- `.github/workflows/static.yml`: despliegue de GitHub Pages desde `main`.

Las pruebas Playwright se instalan durante el workflow; no son dependencias de ejecución declaradas en `package.json`.

## Publicar en GitHub Pages

El workflow `static.yml` publica el contenido del repositorio desde la raíz. En GitHub, la fuente de Pages debe estar configurada para GitHub Actions. La URL publicada aparece en **Settings → Pages**.

## Licencia

Este repositorio no contiene actualmente un archivo `LICENSE`. No se debe asumir que el código puede copiarse, modificarse o redistribuirse libremente. El titular del proyecto debe elegir y añadir una licencia antes de conceder esos permisos.
