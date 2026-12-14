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
  googleDriveFolderName: 'Guionero'
}, window.GUIONERO_CONFIG || {});
