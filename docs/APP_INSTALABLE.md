# Guionero como app: sin internet y actualizaciones

- `index.html` pinta la pantalla de carga y `guionero-app.js` la quita cuando la página deja de moverse.
- `sw.js` guarda la app en el dispositivo. **Es un archivo generado:** después de cambiar cualquier archivo de la app, ejecuta `node scripts/crear-sw.js` y súbelo con el cambio. Las pruebas de la propuesta fallan si se olvida, porque sin eso los dispositivos no se enteran de la versión nueva.
- `sw.js` lleva la huella de cada archivo. El dispositivo solo acepta una versión si todos coinciden, así que nunca mezcla dos.
- La versión nueva se descarga en segundo plano y espera. Con Guionero abierto sale el aviso «Actualizar»; si no se toca, entra al abrir la próxima vez.
- En `localhost` no se activa, para no estorbar al desarrollar (`offlineOnLocalhost: true` en `GUIONERO_CONFIG` lo activa).
- En el iPhone, la app de la pantalla de inicio tiene su propio almacén, separado de Safari: la primera vez hay que entrar con la cuenta, y los guiones bajan de ella.
