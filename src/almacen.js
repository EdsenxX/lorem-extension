// Preferencias guardadas en el navegador. Nada sale del equipo.
const api = globalThis.browser ?? globalThis.chrome;

export const POR_OMISION = { clicCorto: null, clicLargo: null, sitiosApagados: [], ayudasVistas: 0 };

export async function leerPreferencias() {
  try {
    return { ...POR_OMISION, ...(await api.storage.local.get(POR_OMISION)) };
  } catch {
    return { ...POR_OMISION };
  }
}

// Tras actualizar la extensión, las pestañas viejas pierden acceso al almacén: no debe romper nada.
export async function guardar(cambios) {
  try {
    await api.storage.local.set(cambios);
  } catch { /* contexto invalidado */ }
}

export function alCambiarPreferencias(avisar) {
  api.storage.onChanged.addListener((cambios, area) => {
    if (area === "local") avisar(Object.fromEntries(Object.entries(cambios).map(([k, c]) => [k, c.newValue ?? POR_OMISION[k]])));
  });
}

export const sitioDe = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "file:" ? "archivos locales" : /^https?:$/.test(u.protocol) ? u.hostname : "";
  } catch {
    return "";
  }
};
