# Publicar en Chrome Web Store y Firefox

| | Chrome Web Store | Firefox (AMO) |
| --- | --- | --- |
| Panel | [Developer Dashboard](https://chrome.google.com/webstore/devconsole) | [Centro de Desarrolladores](https://addons.mozilla.org/developers/) |
| Ficha | [podohpocibimchbjodjgjiclmmknkkob](https://chromewebstore.google.com/detail/podohpocibimchbjodjgjiclmmknkkob) | [lorem-en-un-clic](https://addons.mozilla.org/firefox/addon/lorem-en-un-clic/) |
| Primer envío | 1.2.0, 26 de diciembre de 2026 | 1.2.0, 26 de diciembre de 2026 |
| Archivo | `lorem-chrome-<versión>.zip` | `lorem-firefox-<versión>.zip` y `lorem-codigo-fuente-<versión>.zip` |
| Revisión | De unos días a varias semanas | Hasta 24 horas; más si la revisan a mano |
| Costo | Pago único al registrarse | Gratis |

Las dos cuentas necesitan verificación en dos pasos. Publicar solo puede hacerlo quien tenga acceso a ellas.

## Publicar una versión nueva

1. Cambia `version` en `package.json` y corre `npm install --package-lock-only`. Las tiendas no aceptan repetir una versión. El número de `manifest.json` no se usa: la compilación lo reemplaza.
2. Corre las pruebas: `npm test` y `npm run test:e2e`. Si cambió algo de los bloques de WordPress, también `npm run test:gutenberg`.
3. Si cambió la interfaz, regenera las imágenes con `npm run build && node scripts/capturas.mjs`.
4. Si cambió lo que la extensión lee, guarda o pide, actualiza [PRIVACIDAD.md](../PRIVACIDAD.md) y los [textos](#textos-de-la-ficha).
5. Corre `npm run zip`. Los tres archivos quedan en `dist/`.
6. Sube cada paquete:
   - **Chrome:** abre la extensión, sube el `.zip` en **Package**, revisa **Privacy** y pulsa **Submit for review**.
   - **Firefox:** abre la extensión, pulsa **Subir nueva versión** y sigue desde el paso 3 de [Firefox](#firefox).
7. Cuando se publique, instálala desde cada tienda y pruébala en un formulario.

## Chrome Web Store

Así se hizo el primer envío. Sirve también para revisar cada pestaña.

1. **Cuenta.** En **Settings**: nombre público, correo de contacto verificado (se ve en la ficha) y declaración *Trader* o *Non-trader*. El panel no deja avanzar sin esa declaración, y a quien es *Trader* se le publican nombre legal, dirección y teléfono. Esta extensión está como *Non-trader*.
2. **Avisos.** En **Settings → Notifications**, enciende los de correo. Vienen apagados y sin ellos no llega el resultado de la revisión.
3. **Paquete.** **Items → New item** y elige el `.zip`. El nombre y el resumen salen de `manifest.json`.
4. **Store listing.** Descripción, categoría *Developer Tools*, idioma *Spanish*, `iconos/128.png`, las tres capturas y el mosaico de `tienda/`, página del proyecto y soporte.
5. **Privacy.** Propósito único, una justificación por permiso, ninguna casilla de datos, las tres certificaciones y la dirección de la política. Google anunció para enero de 2027 una casilla *I do not collect any user data*; cuando aparezca, hay que marcarla.
6. **Distribution.** Gratis, *Public* y todas las regiones.
7. **Test instructions.** Sin usuario ni contraseña; pega las instrucciones de abajo.
8. **Submit for review.** Aparece el aviso *Publishing will be delayed* por *Broad Host Permissions*. Es normal: el logo tiene que salir en cualquier página. Con la casilla de publicación automática marcada, se publica al aprobarse.

## Firefox

1. **Cuenta.** Acepta el acuerdo de distribución y las políticas de revisión, y pon el nombre visible.
2. **Distribución.** Elige **On this site**. Con **On your own**, Mozilla solo la firma y devuelve un `.xpi` que se reparte a mano.
3. **Paquete.** Sube `lorem-firefox-<versión>.zip` y espera la validación, que debe terminar sin errores ni advertencias. Deja marcado solo **Firefox**: en Android no se ha probado.
4. **Ficha.** Descripción, categoría *Desarrollo web*, correo y página de ayuda, licencia MIT, política de privacidad (pide el texto, no la dirección) y notas para revisores.
5. **Código fuente.** Se pide después de pulsar **Enviar versión**. Responde **Sí**, porque el código va empaquetado con esbuild, y adjunta `lorem-codigo-fuente-<versión>.zip`. Sin él la pueden rechazar.
6. **Imágenes.** Solo la primera vez y después de enviar: en **Editar página del producto** sube el icono, las capturas y la página del proyecto.

## Si la rechazan

| Tienda | Motivo | Qué hacer |
| --- | --- | --- |
| Chrome | *Purple Potassium*: permisos de más | Apelar con **Appeal** y las justificaciones de abajo |
| Chrome | *Yellow Zinc*: ficha incompleta | Revisar icono, capturas y descripción |
| Chrome | *Purple Lithium*: política de privacidad | Comprobar que la dirección abra sin sesión y esté en su campo |
| Firefox | No pueden reconstruir el paquete | Descomprimir el código fuente en otra carpeta, compilar y comparar con `dist/firefox` |

## Textos de la ficha

**Nombre:** Lorem en un clic

**Resumen:** Llena cualquier campo con texto de relleno: un clic inserta lorem ipsum a la medida; doble clic o mantener abre las opciones.

**Descripción:**

```text
Para quien prueba o diseña formularios. Al entrar en un campo aparece un pequeño logo: un clic y el campo queda lleno con un texto del tamaño correcto.

- Texto corto en los inputs y párrafos en los textareas
- También en editores como TinyMCE, CKEditor, Quill, TipTap o los bloques de WordPress
- Respeta el máximo de caracteres del campo
- Valores válidos para correo, teléfono, dirección web, número y fecha
- Doble clic, o mantener presionado, para elegir párrafos, oraciones, palabras o caracteres exactos
- Botón para llenar justo hasta el máximo y opción para pasarse a propósito
- Deshacer en un clic

No aparece en contraseñas ni en datos de tarjeta. No usa internet ni recopila datos.
```

**Títulos de las capturas (Firefox)**

1. Un clic en el logo llena el campo con texto a la medida
2. Doble clic, o mantener presionado, abre las opciones
3. Valores válidos para correo, teléfono, número y fecha

### Privacidad (Chrome)

**Propósito único**

```text
Insertar texto de relleno (lorem ipsum) en los campos de formularios, para quien los prueba o diseña.
```

**storage**

```text
Guarda las preferencias en el navegador: los ajustes del clic, los sitios donde se apagó la extensión y cuántas veces se mostró la ayuda inicial.
```

**activeTab**

```text
Permite que la ventana del botón de la barra sepa en qué sitio está la persona, para apagar o encender la extensión ahí.
```

**Host permission**

```text
El logo tiene que aparecer dentro de los campos de cualquier página que la persona esté probando, incluidos sitios locales o internos, así que no se puede limitar a una lista de dominios. Un segundo script corre en el contexto de la página porque los editores enriquecidos (TinyMCE, CKEditor, Quill, Slate y otros) solo aceptan cambios por su propia API de JavaScript; ese script solo escribe el texto de relleno y lo deshace. Nada de lo que se lee sale de la página.
```

### Para quien revisa

**Test instructions (Chrome)**

```text
No account needed. Open any page with a form, focus a text input or textarea and click the small logo inside the field to insert filler text. Double-click it, or press and hold, to open the options.
```

**Notas para revisores (Firefox).** Pon las versiones de Node y npm con las que compilaste.

```text
Build: Linux x64, Node 22.23.2, npm 10.9.8. Unzip the source package and run: npm ci && npm run build
The output is in dist/firefox and matches the uploaded package. The code is bundled (not minified) with esbuild. Same source: https://github.com/EdsenxX/lorem-extension

How to test: open any page with a form, focus a text input or textarea and click the small logo inside the field. Double-click it, or press and hold, to open the options.

Why it runs on all sites: the logo has to appear inside the fields of whatever page the user is testing.

Why there is a script in the MAIN world: rich text editors (TinyMCE, CKEditor, Quill, Slate and others) only accept changes through their own JavaScript API. That script only writes the filler text and undoes it.

The extension makes no network requests and collects no data. No account is needed.
```

### Direcciones

- **Política de privacidad:** <https://github.com/EdsenxX/lorem-extension/blob/main/PRIVACIDAD.md>
- **Página del proyecto:** <https://github.com/EdsenxX/lorem-extension>
- **Soporte:** <https://github.com/EdsenxX/lorem-extension/issues>
