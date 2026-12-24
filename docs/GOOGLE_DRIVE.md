# Guardar automáticamente en Google Drive

Guionero puede guardar todos tus guiones en tu Google Drive, solo, unos segundos después de cada cambio. Sigue guardando también en el navegador, así que si no hay Internet no se pierde nada: se sube a Drive cuando vuelve la conexión.

Para que funcione hace falta un **ID de cliente** de Google Cloud. Es gratis, se crea una sola vez y lo haces tú desde tu cuenta de Google. Guionero no tiene servidor propio: el permiso queda entre tu navegador y Google.

## 1. Crear el permiso en Google Cloud

1. Entra en [console.cloud.google.com](https://console.cloud.google.com) con la cuenta de Google donde quieres guardar los guiones. Si es la primera vez, Google te pedirá aceptar sus condiciones.
2. Arriba, abre el selector de proyectos y crea un proyecto nuevo llamado **Guionero**. Asegúrate de que queda seleccionado.
3. Ve a **APIs y servicios → Biblioteca**, busca **Google Drive API** y pulsa **Habilitar**.
4. Ve a **Google Auth Platform** (en algunas cuentas se llama **Pantalla de consentimiento de OAuth**) y pulsa **Comenzar**:
   - Nombre de la app: `Guionero`.
   - Correo de asistencia: tu correo.
   - Público: **Externo**.
   - Información de contacto: tu correo.
5. En **Público** (o **Usuarios de prueba**), añade tu propio correo como usuario de prueba. Mientras la app esté «en prueba», solo las cuentas de esa lista pueden conectar Guionero con Drive.
6. En **Clientes** (o **Credenciales → Crear credenciales → ID de cliente de OAuth**):
   - Tipo de aplicación: **Aplicación web**.
   - Nombre: `Guionero web`.
   - **Orígenes autorizados de JavaScript**: `https://emmanuel12334.github.io`
     (solo el dominio, sin `/Guionero-App` al final).
   - No hace falta poner nada en «URI de redireccionamiento autorizados».
7. Pulsa **Crear** y copia el **ID de cliente**. Termina en `.apps.googleusercontent.com`.

El ID de cliente **no es secreto**: puede estar en el código público. El **secreto del cliente** sí lo es; Guionero no lo necesita, así que no lo copies en ningún sitio.

Si también abres Guionero desde otra dirección (por ejemplo un servidor local para pruebas), añade esa dirección en «Orígenes autorizados de JavaScript».

## 2. Poner el ID de cliente en Guionero

Guionero ya trae puesto el ID de cliente del proyecto de Google Cloud de Guionero. Si alguna vez creas otro, tienes dos formas de cambiarlo:

- **Para todos tus dispositivos (recomendado):** en GitHub, abre `guionero-config.js`, pulsa el lápiz para editar, pega el ID entre las comillas de `googleClientId` y guarda el cambio en `main`. GitHub Pages publica la versión nueva en unos minutos.
- **Solo en este navegador:** en Guionero, pulsa **Google Drive** en la barra de GUIONES y pega el ID en la ventana que aparece.

## 3. Conectar

1. En Guionero, pulsa **Google Drive** → **Conectar con Google**.
2. Elige tu cuenta. Como la app está en prueba, Google avisará de que «Google no ha verificado esta aplicación»: es normal porque la app es tuya. Pulsa **Continuar**.
3. Marca la casilla que da acceso a Google Drive y acepta.

Listo. El botón muestra en qué estado está:

| Botón | Qué significa |
|---|---|
| **En Drive ✓** | El guion abierto está guardado en Drive. |
| **Drive: pendiente** / **Guardando en Drive…** | Hay cambios que se están subiendo. |
| **Reconectar Drive** | Google pide renovar el permiso (ver abajo). Se renueva solo con tu siguiente toque en la página, o tocando este botón. Tus cambios siguen guardados en el navegador. |
| **Revisar Drive** | Drive tiene otra versión del guion (por ejemplo, la cambiaste en el teléfono). Guionero no la sobrescribe hasta que eliges. |
| **Drive: sin conexión** | No hay Internet; se subirá cuando vuelva. |

## Otras personas

El ID de cliente se configura una sola vez, en `guionero-config.js`. Las demás personas solo pulsan **Google Drive → Conectar con Google** y eligen su cuenta; cada una guarda en su propio Drive.

Mientras la app de Google Cloud esté **en prueba**, solo pueden conectarse los correos añadidos como usuarios de prueba (hasta 100). Para abrirlo a cualquiera, en **Google Auth Platform → Público** pulsa **Publicar app**. Como Guionero solo pide `drive.file`, no hace falta la revisión de seguridad de Google que se exige a los permisos amplios.

## Cómo funciona

- **Con la cuenta de Google de Guionero** (ver `docs/CUENTA_GOOGLE.md`), los guiones se sincronizan entre dispositivos por la cuenta y Drive es solo una copia: guarda siempre la versión de este navegador sin preguntar. La versión anterior queda en el historial de versiones de Drive.
- Cada guion es un archivo `.guionero` dentro de la carpeta **Guionero** de tu Drive. Puedes descargarlo y abrirlo con **Importar proyecto**.
- Guionero solo pide el permiso `drive.file`: puede ver y cambiar **solo los archivos que crea él mismo**, no el resto de tu Drive.
- **Varios dispositivos:** en el otro dispositivo, conecta Drive y usa **Google Drive → Abrir un guion de Drive**. Desde ahí, los dos dispositivos actualizan el mismo archivo. Si los dos cambian el mismo guion, Guionero te pregunta cuál guardar y no borra nada sin que lo elijas. Drive guarda además el historial de versiones del archivo durante unos 30 días.
- **Todos los guiones:** al conectar se suben todos los guiones de tu biblioteca, no solo el abierto. Los que no están abiertos se revisan otra vez cada pocos minutos y al cambiar de guion. Si uno de ellos cambió en otro dispositivo, Guionero no lo toca hasta que lo abras y elijas qué hacer.
- **Renovar el permiso:** como Guionero no tiene servidor, Google entrega un permiso que dura una hora. Al abrir Guionero de nuevo, o después de una hora escribiendo, tu siguiente toque en la página lo renueva solo: verás abrirse y cerrarse una ventanita de Google, sin volver a pedir permisos. Si esa ventana se cierra o el navegador la bloquea, el botón dirá **Reconectar Drive** y un toque en él lo arregla.
- **Con la cuenta de Guionero** no se abre ninguna ventana al tocar la página: la copia en Drive queda en pausa cuando caduca el permiso y sigue cuando tocas **Reconectar Drive**. Tus guiones se siguen guardando en tu cuenta.
- **Desconectar:** Google Drive → **Desconectar**. Los archivos que ya están en Drive se quedan allí.

## Si algo falla

- **«El navegador bloqueó la ventana de Google»:** permite ventanas emergentes para `emmanuel12334.github.io`.
- **Error `redirect_uri_mismatch` o `origin_mismatch`:** el origen autorizado del paso 6 no coincide. Debe ser exactamente `https://emmanuel12334.github.io`.
- **Error `access_denied` o «la app no ha completado el proceso de verificación»:** añade tu correo como usuario de prueba (paso 5).
- **Error 403 de Drive:** revisa que la Google Drive API esté habilitada en el proyecto (paso 3).
