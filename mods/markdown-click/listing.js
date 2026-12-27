import { exec } from "herdr";
import { checkedOut, detectRepository, markdownFiles, splitNul } from "./core.js";
import { messages } from "./messages.js";

/** Solo lectura: git no refresca su índice ni arranca un monitor de ficheros. */
const READ_ONLY = ["--no-optional-locks", "-c", "core.fsmonitor=false"];
const MARKDOWN = ["--", ":(icase)*.md"];

/**
 * Los ficheros `.md` de una carpeta de este equipo y de sus subcarpetas, sin los que git ignora.
 * Rechaza con una causa legible.
 * @param {string} folder ruta absoluta
 * @returns {Promise<import("./core.js").Listing>}
 */
export async function listMarkdown(folder) {
  const repository = await detect(folder);
  if (repository.kind === "blocked") throw new Error(messages.gitFailed(repository.detail));
  // Provisional: T8 recorre las carpetas sin git.
  if (repository.kind === "unversioned") throw new Error(messages.unversioned);
  // -t marca lo que una copia parcial (sparse checkout) no tiene en el disco, que --deleted omite.
  const [tracked, untracked, deleted, sparse] = await Promise.all([
    lsFiles(folder, "-t", "--cached", "--recurse-submodules"),
    lsFiles(folder, "--others", "--exclude-standard"),
    // Git no admite --recurse-submodules aquí: lo borrado dentro de un submódulo sigue en la lista.
    lsFiles(folder, "--deleted"),
    isSparse(folder),
  ]);
  return { files: markdownFiles(folder, [...checkedOut(tracked, sparse), ...untracked], deleted), partial: false };
}

const git = (/** @type {string} */ folder, /** @type {string[]} */ ...args) => exec("git", [...READ_ONLY, ...args], { cwd: folder });

const reason = (/** @type {unknown} */ error) => (error instanceof Error ? error.message : String(error));

const gitInstalled = () => exec("git", ["--version"]).then(() => true, () => false);

/** Si falla, se listan todos: es mejor ofrecer un fichero que falta que ocultar uno que está. */
const isSparse = (/** @type {string} */ folder) =>
  git(folder, "config", "--type=bool", "--get", "core.sparseCheckout").then(({ stdout }) => stdout.trim() === "true", () => false);

/** @param {string} folder */
async function detect(folder) {
  try {
    return detectRepository(await git(folder, "rev-parse", "--is-inside-work-tree"));
  } catch (error) {
    // Solo sin git se da por no versionada: con un tiempo agotado se podrían listar ficheros ignorados.
    if (await gitInstalled()) throw new Error(messages.gitFailed(reason(error)));
    return /** @type {const} */ ({ kind: "unversioned" });
  }
}

/**
 * @param {string} folder
 * @param {string[]} options
 */
async function lsFiles(folder, ...options) {
  let result;
  try {
    result = await git(folder, "ls-files", "-z", ...options, ...MARKDOWN);
  } catch (error) {
    throw new Error(messages.gitFailed(reason(error)));
  }
  if (result.code !== 0) throw new Error(messages.gitFailed(result.stderr.trim() || messages.exitCode(result.code)));
  const paths = splitNul(result.stdout);
  if (!paths) throw new Error(messages.gitFailed(messages.cutOutput));
  return paths;
}
