// Configuración de Guionero.
//
// Guardado automático en Google Drive (opcional):
// pega entre las comillas el «ID de cliente» de OAuth que creaste en Google Cloud.
// Termina en .apps.googleusercontent.com y no es secreto, así que puede estar en este archivo público.
// NUNCA pongas aquí el «secreto del cliente» ni ninguna contraseña.
// Los pasos están en docs/GOOGLE_DRIVE.md.
window.GUIONERO_CONFIG = Object.assign({
  googleClientId: '334698335204-ejghovevak7u7lkoo4tlk4005130cqrl.apps.googleusercontent.com',
  // Carpeta de tu Drive donde Guionero guarda los proyectos. Se crea sola la primera vez.
  googleDriveFolderName: 'Guionero',

  // Cuenta de Google con Firebase (inicio de sesión obligatorio y guiones sincronizados en vivo).
  // Pega aquí el bloque firebaseConfig de tu app web de Firebase (Configuración del proyecto → General).
  // Estos datos no son secretos: lo que protege tus guiones son las reglas de Realtime Database.
  // Si lo cambias a null, Guionero funciona como antes, solo con el guardado del navegador.
  // Los pasos están en docs/CUENTA_GOOGLE.md.
  firebase: {
    apiKey: 'AIzaSyCgKOtveftoNG_6om7rKi5WeutCddiCQ4s',
    authDomain: 'guionero-208be.firebaseapp.com',
    databaseURL: 'https://guionero-208be-default-rtdb.firebaseio.com',
    projectId: 'guionero-208be',
    storageBucket: 'guionero-208be.firebasestorage.app',
    messagingSenderId: '556958952257',
    appId: '1:556958952257:web:f22958e253ab2704684fc0'
  },
  // Direcciones donde se pide entrar con Google. En otras (por ejemplo, un archivo abierto en tu equipo
  // o las pruebas automáticas) Guionero se abre sin pedir cuenta.
  signInHosts: ['emmanuel12334.github.io']
}, window.GUIONERO_CONFIG || {});
