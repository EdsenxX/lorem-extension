// Ventana del botón de la barra: apagar la extensión en un sitio y ver o restablecer los ajustes del clic.
import { AJUSTES_CLIC } from "./campo.js";
import { guardar, leerPreferencias, sitioDe } from "./almacen.js";

const api = globalThis.browser ?? globalThis.chrome;
const $ = (id) => document.getElementById(id);
const SINGULAR = { parrafos: "párrafo", oraciones: "oración", palabras: "palabra", caracteres: "carácter" };
const PLURAL = { parrafos: "párrafos", oraciones: "oraciones", palabras: "palabras", caracteres: "caracteres" };

const describir = (a) =>
  `${a.cantidad} ${(a.cantidad === 1 ? SINGULAR : PLURAL)[a.unidad]}` + (a.unidad === "parrafos" ? `, largo ${a.largo}` : "");

function pintar(prefs) {
  $("corto").textContent = describir(prefs.clicCorto ?? AJUSTES_CLIC.corto);
  $("largo").textContent = describir(prefs.clicLargo ?? AJUSTES_CLIC.largo);
  $("restablecer").disabled = !prefs.clicCorto && !prefs.clicLargo;
}

const [prefs, pestanas] = await Promise.all([leerPreferencias(), api.tabs.query({ active: true, currentWindow: true })]);
const sitio = sitioDe(pestanas[0]?.url ?? "");
pintar(prefs);
$("sitio").textContent = sitio || "Esta página no admite extensiones";
$("activa").disabled = !sitio;
$("activa").checked = !!sitio && !prefs.sitiosApagados.includes(sitio);

$("activa").addEventListener("change", async (e) => {
  const { sitiosApagados } = await leerPreferencias();
  const otros = sitiosApagados.filter((s) => s !== sitio);
  await guardar({ sitiosApagados: e.target.checked ? otros : [...otros, sitio] });
});
$("restablecer").addEventListener("click", async () => {
  await guardar({ clicCorto: null, clicLargo: null });
  pintar(await leerPreferencias());
});
