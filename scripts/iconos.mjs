// Convierte iconos/logo.svg en los PNG del manifest con el Chrome instalado.
import puppeteer from "puppeteer-core";
import { readFile } from "node:fs/promises";

const carpeta = new URL("../iconos/", import.meta.url).pathname;
const svg = await readFile(carpeta + "logo.svg", "utf8");
const navegador = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const pagina = await navegador.newPage();
for (const lado of [16, 32, 48, 128]) {
  await pagina.setViewport({ width: lado, height: lado });
  await pagina.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  await pagina.screenshot({ path: `${carpeta}${lado}.png`, omitBackground: true });
}
await navegador.close();
