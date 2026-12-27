// Ctrl+clic (Cmd+clic en macOS) en una ruta .md de la terminal; la regla está en mod.json.
import { notify, readTextFile } from "herdr";
import { messages } from "./messages.js";
import { openViewer } from "./open.js";

/** @param {import("herdr").LinkClick} click */
export async function handleLink({ link, source }) {
  if (source.machine !== null || link.kind !== "file") return "pass";
  if (link.path === null || !(await exists(link.path))) {
    notify({ title: messages.notFound(link.path ?? link.raw), level: "error" });
    return "handled";
  }
  openViewer({ file: link.path, pane: source.pane, space: source.space });
  return "handled";
}

/** Un fichero que existe pero no se puede leer cuenta: el visor muestra el motivo. */
async function exists(path) {
  try {
    return (await readTextFile(path)) !== null;
  } catch {
    return true;
  }
}
