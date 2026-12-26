# Contribuir

Los reportes, ideas y cambios son bienvenidos.

## Reportar un problema

Abre un [issue](https://github.com/EdsenxX/lorem-extension/issues) con el navegador y su versión, la página o un HTML mínimo donde pasa, lo que esperabas y lo que ocurrió. Si es un editor enriquecido, di cuál. Tapa cualquier dato privado en las capturas.

## Proponer un cambio

1. Haz un fork y crea una rama.
2. Instala y compila con Node 20 o posterior: `npm ci && npm run build`.
3. Haz el cambio y agrega una prueba que falle sin él.
4. Corre `npm test` y `npm run test:e2e`. Si tocaste los bloques de WordPress, también `npm run test:gutenberg`.
5. Abre el pull request y explica qué cambia para quien usa la extensión.

Las pruebas usan el Chrome y el Firefox instalados. Si están en otra ruta, indícala con `CHROME_BIN` y `FIREFOX_BIN`.

## Reglas del proyecto

- La extensión no usa internet, no recopila datos y no pide más permisos. Un cambio que lo necesite se platica primero en un issue.
- Nada de dependencias en lo que se instala; las de `package.json` son para compilar y probar.
- El código, las pruebas y los commits van en español. Formato de los commits: `tipo(alcance): descripción`.

Al contribuir aceptas que tu aporte se publique con la [licencia MIT](LICENSE).
