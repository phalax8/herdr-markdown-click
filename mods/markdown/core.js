// Lógica pura del mod: no importa "herdr" ni "gpui-kit", para poder probarla con Node.

/**
 * @typedef {{ kind: "missing" | "unreadable", detail?: string }} Problem
 * @typedef {{ phase: "loading" | "ready" | "failed", text: string | null, problem: Problem | null }} DocumentState
 * @typedef {{ text: string | null } | { error: unknown }} Reading `text: null`: el fichero no existe.
 */

/** @type {DocumentState} */
export const LOADING = Object.freeze({ phase: "loading", text: null, problem: null });

/**
 * Estado del documento tras una lectura.
 * @param {DocumentState} _state
 * @param {Reading} reading
 * @returns {DocumentState}
 */
export function nextState(_state, reading) {
  if ("error" in reading) {
    const { error } = reading;
    const detail = error instanceof Error ? error.message : String(error);
    return { phase: "failed", text: null, problem: { kind: "unreadable", detail } };
  }
  if (reading.text === null) return { phase: "failed", text: null, problem: { kind: "missing" } };
  return { phase: "ready", text: reading.text, problem: null };
}

/**
 * Nombre y carpeta de una ruta absoluta. La barra invertida solo separa en rutas
 * de Windows: en POSIX puede formar parte de un nombre.
 * @param {string} file
 */
export function splitPath(file) {
  const windows = /^([a-z]:[\\/]|\\\\)/i.test(file);
  const cut = windows ? Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\")) : file.lastIndexOf("/");
  const root = cut === 0 || (windows && cut === 2 && file[1] === ":");
  return { name: file.slice(cut + 1), folder: file.slice(0, root ? cut + 1 : Math.max(cut, 0)) };
}
