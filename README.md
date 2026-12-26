# Lorem en un clic

Extensión para Chrome (123 o posterior) y Firefox (142 o posterior) que llena campos con texto de relleno desde el propio campo.

- **Clic en el logo:** inserta un texto a la medida: corto en un input, párrafos en un textarea y un valor válido en correo, teléfono, dirección web, número y fecha.
- **Doble clic o mantener presionado:** abre las opciones (párrafos, oraciones, palabras o caracteres, cantidad, largo). El texto cambia en vivo dentro del campo.
- **Editores enriquecidos:** funciona en TinyMCE, CKEditor 4 y 5, Quill, TipTap, ProseMirror, Lexical, Slate, Draft.js, Gutenberg (WordPress) y cualquier `contenteditable`. Inserta párrafos de verdad y Deshacer devuelve lo que había con su formato.
- **Máximo del campo:** se toma de `maxlength`, de los atributos de las bibliotecas de validación comunes, del `pattern` o de textos cercanos como "máx. 60" o "0/250". Si la página recorta el texto, la extensión lo aprende para la siguiente vez.
- **Convive con otras extensiones:** si un gestor de contraseñas ya puso su botón en el campo, el logo se coloca al lado.
- **No aparece** en contraseñas, tarjetas, códigos de un solo uso, campos bloqueados o de solo lectura, ni editores de código.
- **Botón de la barra:** la apaga en un sitio y restablece los ajustes del clic.

No usa internet ni recopila datos. Las preferencias se guardan en el navegador. Ver la [política de privacidad](PRIVACIDAD.md).

## Instalar para uso propio

```bash
npm install
npm run build
```

**Chrome:** abre `chrome://extensions`, activa *Modo de desarrollador*, pulsa *Cargar descomprimida* y elige `dist/chrome`. Se queda instalada.

**Firefox:** abre `about:debugging#/runtime/this-firefox`, pulsa *Cargar complemento temporal* y elige `dist/firefox/manifest.json`. Se quita al cerrar Firefox; para dejarla fija, Mozilla tiene que firmarla (ver [tienda/publicar.md](tienda/publicar.md)).

Las pestañas que ya estaban abiertas hay que recargarlas.

## Desarrollo

| Comando | Qué hace |
| --- | --- |
| `npm run build` | Genera `dist/chrome` y `dist/firefox` |
| `npm test` | Pruebas unitarias |
| `npm run test:e2e` | Pruebas con Chrome y Firefox reales |
| `npm run test:gutenberg` | Pruebas con Gutenberg; la primera vez descarga unos 400 MB en `pruebas/gutenberg` |
| `npm run zip` | Crea los `.zip` para las tiendas y el del código fuente |
| `node scripts/iconos.mjs` | Regenera los PNG desde `iconos/logo.svg` |

| Archivo | Contenido |
| --- | --- |
| `src/contenido.js` | Logo, clics, avisos y coordinación |
| `src/campo.js` | Qué campos se llenan, su máximo, valores válidos y escritura |
| `src/editor.js` | Reconoce los editores enriquecidos y habla con el puente |
| `src/puente.js` | Escribe en cada editor con su propia API; corre junto al código de la página |
| `src/generador.js` | Texto lorem ipsum, sin DOM |
| `src/popup.js` | Popup de opciones |
| `src/posicion.js` | Lugar del logo y del popup, tema claro u oscuro |
| `src/almacen.js` | Preferencias |
| `src/ajustes.*` | Ventana del botón de la barra |
| `scripts/construir.mjs` | Diferencias entre los dos navegadores |

## Reconstruir los paquetes de las tiendas

```bash
npm ci
npm run build
```

El resultado queda en `dist/chrome` y `dist/firefox`, idéntico a lo publicado. Comprobado en Linux x64 con Node 22.23.2 y npm 10.9.8.

## Límites conocidos

- En un editor enriquecido se reemplaza todo su contenido, igual que en un textarea. En Gutenberg, solo el bloque donde está el cursor; al pedir varios párrafos, cada uno es un bloque.
- Los editores que dibujan su propio texto, como Google Docs, no están soportados.
- En un editor que limpia lo que se pega, los párrafos quedan como él los deje.
- Un límite que solo valida el servidor no se puede detectar.
- El logo se dibuja encima del campo: en un campo lleno puede tapar las últimas letras.

## Contribuir

Los forks, reportes y cambios son bienvenidos: ver [CONTRIBUTING.md](CONTRIBUTING.md).

## Licencia

[MIT](LICENSE)
