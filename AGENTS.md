# Lorem en un clic

Extensión para Chrome y Firefox (Manifest V3, JavaScript sin framework, esbuild) que llena campos con texto de relleno.

## Documentos

| Documento | Cuándo leerlo |
| --- | --- |
| [README.md](README.md) | Qué hace, comandos, archivos y límites conocidos |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Antes de cambiar código: reglas, pruebas y formato de los commits |
| [docs/publicar.md](docs/publicar.md) | Antes de sacar una versión o tocar algo de Chrome Web Store o Firefox: pasos, textos de la ficha y qué hacer si la rechazan |
| [PRIVACIDAD.md](PRIVACIDAD.md) | Al cambiar lo que la extensión lee, guarda o pide |

## Publicación

- La versión se cambia solo en `package.json`; `npm run zip` genera los paquetes en `dist/`.
- Un cambio en permisos, datos o funciones visibles obliga a actualizar `docs/publicar.md` y, si toca datos, `PRIVACIDAD.md`. Las tiendas comparan la ficha con lo que hace la extensión.
- Enviar a revisión, aceptar acuerdos y certificar el uso de datos requiere el visto bueno de quien administra las cuentas.
- No cambies la dirección de `PRIVACIDAD.md` ni el `id` de Firefox en `scripts/construir.mjs`: las tiendas dependen de ellos.
