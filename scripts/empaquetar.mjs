// Crea los .zip que se suben a cada tienda, más el código fuente que pide Mozilla al revisar.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url).pathname;
const { version } = JSON.parse(readFileSync(raiz + "package.json", "utf8"));
for (const navegador of ["chrome", "firefox"]) {
  execFileSync("zip", ["-qr", `../lorem-${navegador}-${version}.zip`, "."], { cwd: `${raiz}dist/${navegador}` });
}
execFileSync("zip", ["-qr", `dist/lorem-codigo-fuente-${version}.zip`,
  "src", "iconos", "scripts", "manifest.json", "package.json", "package-lock.json", "README.md", "LICENSE"], { cwd: raiz });
console.log("Listo: dist/*.zip");
