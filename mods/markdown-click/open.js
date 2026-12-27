import { run } from "herdr";
import { splitPath } from "./core.js";

/**
 * Abre el visor a la derecha de un panel o, si no hay panel que dividir, en una pestaña.
 * @param {{ file: string, pane: string | null, space: string | null }} target
 */
export function openViewer({ file, pane, space }) {
  const viewer = { mod: "markdown-click", props: { file } };
  if (pane) run("pane.split", { direction: "right", pane, ...viewer });
  else run("tab.new", { name: splitPath(file).name, ...(space ? { space } : {}), ...viewer });
}
