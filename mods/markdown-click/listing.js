import { exec, settings, window } from "herdr";
import { checkedOut, detectRepository, markdownFiles, parseWalk, powershellLiteral, splitNul } from "./core.js";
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
  if (repository.kind === "unversioned") return walk(folder);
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

/**
 * Recorre `$p` sin entrar en enlaces ni en `.git`. Las carpetas de OneDrive también son puntos de
 * reanálisis, pero no tienen LinkType y sí se recorren. Si falla la raíz, responde con el error.
 */
const WINDOWS_WALK = `
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
$root = [IO.DirectoryInfo]::new($p)
$skip = $root.FullName.TrimEnd('\\').Length + 1
$files = [Collections.Generic.List[string]]::new()
$partial = $false
$pending = [Collections.Generic.Stack[IO.DirectoryInfo]]::new()
$pending.Push($root)
while ($pending.Count) {
  $folder = $pending.Pop()
  try { $entries = $folder.GetFileSystemInfos() }
  catch {
    if ($folder -eq $root) { @{ error = $_.Exception.GetBaseException().Message } | ConvertTo-Json -Compress; exit }
    $partial = $true
    continue
  }
  foreach ($entry in $entries) {
    if ($entry -is [IO.DirectoryInfo]) {
      $link = ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $entry.LinkType
      if (-not $link -and $entry.Name -ne '.git') { $pending.Push($entry) }
    } elseif ($entry.Name.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase)) { $files.Add($entry.FullName.Substring($skip)) }
  }
}
@{ files = $files.ToArray(); partial = $partial } | ConvertTo-Json -Compress`;

/** Lo mismo con `find`, que no sigue enlaces: de ellos, solo lista los que llevan a un fichero. Termina con 9 si no se puede leer la raíz. */
const POSIX_WALK = `cd -- "$1" && ls >/dev/null || exit 9
exec find . -name .git -prune -o -iname '*.md' \\( -type f -o -type l -exec test -f {} \\; \\) -print0`;

/**
 * Los `.md` de una carpeta sin git.
 * @param {string} folder
 * @returns {Promise<import("./core.js").Listing>}
 */
async function walk(folder) {
  // Con WSL, "este equipo" es la distribución: ahí las rutas y los programas son de Linux.
  const windows = window()?.platform === "windows" && !settings()?.wsl;
  let result;
  try {
    result = windows
      ? await exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", `$p = ${powershellLiteral(folder)}${WINDOWS_WALK}`])
      : await exec("sh", ["-c", POSIX_WALK, "markdown-click", folder]);
  } catch (error) {
    throw new Error(messages.listFailed(reason(error)));
  }
  const { paths, partial } = windows ? windowsPaths(result) : posixPaths(result);
  return { files: markdownFiles(folder, paths), partial };
}

const failure = (/** @type {import("./core.js").ExecResult} */ { code, stderr }) =>
  new Error(messages.listFailed(stderr.trim() || messages.exitCode(code)));

/** @param {import("./core.js").ExecResult} result */
function windowsPaths(result) {
  if (result.code !== 0) throw failure(result);
  const found = parseWalk(result.stdout);
  if (!found) throw new Error(messages.listFailed(messages.cutOutput));
  if ("error" in found) throw new Error(messages.listFailed(found.error));
  return found;
}

/** `find` termina con 1 si no ha podido leer alguna subcarpeta. @param {import("./core.js").ExecResult} result */
function posixPaths(result) {
  if (result.code > 1) throw failure(result);
  const paths = splitNul(result.stdout);
  if (!paths) throw new Error(messages.listFailed(messages.cutOutput));
  return { paths: paths.map((path) => path.replace(/^\.\//, "")), partial: result.code === 1 };
}
