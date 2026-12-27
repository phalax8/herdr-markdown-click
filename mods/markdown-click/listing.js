import { exec } from "herdr";
import { detectRepository, markdownFiles, splitNul } from "./core.js";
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
  const [tracked, untracked, deleted] = await Promise.all([
    lsFiles(folder, "--cached", "--recurse-submodules"),
    lsFiles(folder, "--others", "--exclude-standard"),
    // Git no admite --recurse-submodules aquí: lo borrado dentro de un submódulo sigue en la lista.
    lsFiles(folder, "--deleted"),
  ]);
  return { files: markdownFiles(folder, [...tracked, ...untracked], deleted), partial: false };
}

const git = (/** @type {string} */ folder, /** @type {string[]} */ ...args) => exec("git", [...READ_ONLY, ...args], { cwd: folder });

/** @param {string} folder */
async function detect(folder) {
  try {
    return detectRepository(await git(folder, "rev-parse", "--is-inside-work-tree"));
  } catch {
    // Git no está instalado o no ha podido arrancar en la carpeta.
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
    throw new Error(messages.gitFailed(error instanceof Error ? error.message : String(error)));
  }
  if (result.code !== 0) throw new Error(messages.gitFailed(result.stderr.trim() || messages.exitCode(result.code)));
  const paths = splitNul(result.stdout);
  if (!paths) throw new Error(messages.gitFailed(messages.cutOutput));
  return paths;
}
