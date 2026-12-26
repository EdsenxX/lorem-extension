// Genera dist/chrome y dist/firefox a partir del mismo código.
import { build } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";

const raiz = new URL("../", import.meta.url).pathname;
const { version } = JSON.parse(await readFile(raiz + "package.json", "utf8"));
const base = { ...JSON.parse(await readFile(raiz + "manifest.json", "utf8")), version };

const manifiestos = {
  chrome: { ...base, minimum_chrome_version: "123" },
  firefox: {
    ...base,
    browser_specific_settings: {
      gecko: {
        id: "{7c0d1f0a-3b0e-4f53-9b7e-5a1c2f7e9d41}",
        strict_min_version: "142.0",
        data_collection_permissions: { required: ["none"] },
      },
    },
  },
};

await rm(raiz + "dist", { recursive: true, force: true });
for (const [navegador, manifiesto] of Object.entries(manifiestos)) {
  const salida = `${raiz}dist/${navegador}/`;
  await mkdir(salida, { recursive: true });
  const comun = { bundle: true, charset: "utf8", target: navegador === "chrome" ? "chrome123" : "firefox142", logLevel: "warning" };
  await Promise.all([
    build({ ...comun, entryPoints: [raiz + "src/contenido.js"], outfile: salida + "contenido.js", format: "iife", loader: { ".css": "text" } }),
    build({ ...comun, entryPoints: [raiz + "src/puente.js"], outfile: salida + "puente.js", format: "iife" }),
    build({ ...comun, entryPoints: [raiz + "src/ajustes.js"], outfile: salida + "ajustes.js", format: "esm" }),
    cp(raiz + "src/ajustes.html", salida + "ajustes.html"),
    cp(raiz + "src/ajustes.css", salida + "ajustes.css"),
    cp(raiz + "iconos", salida + "iconos", { recursive: true, filter: (f) => !f.endsWith(".svg") }),
    writeFile(salida + "manifest.json", JSON.stringify(manifiesto, null, 2) + "\n"),
  ]);
}
console.log("Listo: dist/chrome y dist/firefox");
