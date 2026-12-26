# Publicar

`npm run zip` deja en `dist/` los tres archivos necesarios. La versión se cambia en `package.json`.

## Chrome Web Store

1. Registro de desarrollador en <https://chrome.google.com/webstore/devconsole> (pago único de 5 USD).
2. Subir `lorem-chrome-<versión>.zip`.
3. Llenar la ficha con los textos de abajo y las imágenes de esta carpeta.
4. Publicar la política de privacidad en una dirección web y ponerla en la ficha.

Pedir acceso a todos los sitios puede alargar la revisión.

## Firefox

1. Cuenta en <https://addons.mozilla.org/developers/> (gratis).
2. Subir `lorem-firefox-<versión>.zip`. Con "On your own", Mozilla solo lo firma y devuelve un `.xpi` instalable para uso propio; con "On this site" se publica.
3. Como el código va empaquetado con esbuild, adjuntar `lorem-codigo-fuente-<versión>.zip`. Para reconstruirlo: `npm ci && npm run build`.

## Textos de la ficha

**Nombre:** Lorem en un clic

**Resumen:** Llena cualquier campo con texto de relleno: un clic inserta lorem ipsum a la medida; doble clic o mantener abre las opciones.

**Descripción:**

> Para quien prueba o diseña formularios. Al entrar en un campo aparece un pequeño logo: un clic y el campo queda lleno con un texto del tamaño correcto.
>
> - Texto corto en los inputs y párrafos en los textareas
> - También en editores como TinyMCE, CKEditor, Quill, TipTap o los bloques de WordPress
> - Respeta el máximo de caracteres del campo
> - Valores válidos para correo, teléfono, dirección web, número y fecha
> - Doble clic, o mantener presionado, para elegir párrafos, oraciones, palabras o caracteres exactos
> - Botón para llenar justo hasta el máximo y opción para pasarse a propósito
> - Deshacer en un clic
>
> No aparece en contraseñas ni en datos de tarjeta. No usa internet ni recopila datos.

**Propósito único:** insertar texto de relleno en campos de formularios.

**Justificación de permisos**

- *Acceso a todos los sitios:* el logo tiene que aparecer dentro de los campos de cualquier página que la persona esté probando.
- *Script en el contexto de la página (`world: "MAIN"`):* los editores enriquecidos solo aceptan cambios por su propia API de JavaScript. Ese script solo escribe el texto de relleno y lo deshace.
- *storage:* guarda los ajustes del clic y los sitios donde se apagó.
- *activeTab:* permite que la ventana del botón sepa en qué sitio está, para apagarla ahí.

## Política de privacidad

> Lorem en un clic no recopila, guarda ni envía datos personales ni el contenido de las páginas. Lee el campo en uso solo para saber su tipo y su máximo de caracteres y para poder deshacer, dentro del navegador. Las preferencias (ajustes del clic y sitios donde se apagó) se guardan en el navegador y se borran al desinstalar la extensión.
