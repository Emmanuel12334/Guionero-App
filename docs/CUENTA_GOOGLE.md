# Entrar con Google y guiones sincronizados

En la web publicada (`https://emmanuel12334.github.io/Guionero-App/`), Guionero pide entrar con una cuenta de Google. Todos los guiones quedan en esa cuenta y se abren en cualquier teléfono, tablet o computadora donde entres con ella. Si el mismo guion está abierto en dos dispositivos, lo que escribes en uno aparece en el otro en uno o dos segundos.

Funciona con Firebase (plan gratuito Spark): **Authentication** para entrar con Google y **Realtime Database** para guardar y sincronizar.

## 1. Crear el proyecto de Firebase (una sola vez)

1. Entra en [console.firebase.google.com](https://console.firebase.google.com) con tu cuenta de Google y pulsa **Crear un proyecto**. Si te ofrece usar un proyecto de Google Cloud que ya tienes, elige **Guionero**. Google Analytics no hace falta.
2. En la página del proyecto, pulsa el icono **</>** para añadir una app web, llámala `Guionero web` y deja sin marcar Firebase Hosting.
3. **Authentication → Comenzar → Método de acceso → Google**: actívalo, elige tu correo de asistencia y guarda.
4. **Authentication → Configuración → Dominios autorizados**: añade `emmanuel12334.github.io`.
5. **Realtime Database → Crear base de datos**: ubicación en Estados Unidos, modo bloqueado. En **Reglas**, pega esto y pulsa **Publicar**:

```json
{
  "rules": {
    "users": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": "auth != null && auth.uid === $uid"
      }
    }
  }
}
```

Con estas reglas, cada cuenta solo puede leer y cambiar sus propios guiones.

## 2. Poner la configuración en Guionero

En **Configuración del proyecto → General**, baja hasta tu app web y copia el bloque `firebaseConfig`. Pégalo en `guionero-config.js`, en `firebase:` (en lugar de `null`). Debe tener al menos `apiKey`, `authDomain`, `databaseURL` y `projectId`. Estos datos no son secretos: lo que protege los guiones son las reglas del paso 5.

Si `databaseURL` no aparece, cópialo de la parte de arriba de **Realtime Database** (termina en `firebaseio.com` o `firebasedatabase.app`).

## Quién puede entrar

Si tu app de Google Cloud está **en prueba**, solo pueden entrar los correos de la lista de usuarios de prueba (Google Auth Platform → Público). Para que cualquiera pueda entrar, pulsa **Publicar app** ahí. Cada persona tiene su propio espacio y no ve los guiones de las demás.

## Cómo funciona

- El navegador sigue guardando todo, así que sin Internet puedes seguir escribiendo en un dispositivo donde ya entraste. Los cambios se suben cuando vuelve la conexión.
- La primera vez que entras en un dispositivo, los guiones que ya tenía se suben a tu cuenta sin borrar nada.
- Si escribes en el mismo guion en dos dispositivos exactamente a la vez, se queda el último cambio. Si un guion cambió en un dispositivo sin conexión y también en otro, la versión del primero se guarda aparte con «(versión de este dispositivo)» en el título.
- Al eliminar un proyecto de la lista se borra de la cuenta y de todos tus dispositivos. No se puede deshacer. En la cuenta queda solo una marca con la fecha, para que un dispositivo que estaba apagado no lo vuelva a subir. Si en otro dispositivo se siguió escribiendo en él después de borrarlo, se conserva.
- Las imágenes y las capas de Paint se guardan una sola vez por contenido; el historial de deshacer de Paint se queda en cada dispositivo.
- Se entra una sola vez por dispositivo: la sesión sigue abierta aunque cierres el navegador. Se pierde si borras los datos del sitio o si el navegador está configurado para borrarlos al cerrar.
- **Configuración → Cuenta → Cerrar sesión** (o el botón **Cuenta** de arriba) cierra la sesión en ese dispositivo. Cada cuenta tiene sus propios guiones: si después entra otra, los de la primera se guardan aparte en el dispositivo (también lo que no llegó a subirse) y vuelven al entrar de nuevo con ella. Cambiar de cuenta nunca borra ni mezcla guiones, y cada cuenta usa su propia conexión de Google Drive.
- Si a un dispositivo le falta la copia de un guion que está en la cuenta, se baja otra vez.
- Google Drive sigue disponible como copia aparte en tu Drive.
- En otras direcciones (un archivo abierto en tu equipo, pruebas automáticas) Guionero no pide cuenta. Se cambia con `signInHosts` en `guionero-config.js`.

## Límites del plan gratuito

Realtime Database gratis guarda hasta 1 GB y permite descargar 10 GB al mes. Un guion de texto ocupa muy poco; lo que más pesa son las imágenes y los dibujos de Paint.
