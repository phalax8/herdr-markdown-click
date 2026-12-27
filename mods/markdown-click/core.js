// Lógica pura del mod: no importa "herdr" ni "gpui-kit", para poder probarla con Node.
import { messages } from "./messages.js";

/**
 * @typedef {{ kind: "missing" | "unreadable", detail?: string }} Problem
 * @typedef {{ phase: "loading" | "ready" | "failed", text: string | null, problem: Problem | null }} DocumentState
 * @typedef {{ text: string | null } | { error: unknown }} Reading `text: null`: el fichero no existe.
 */

/** @type {DocumentState} */
export const LOADING = Object.freeze({ phase: "loading", text: null, problem: null });

/**
 * Estado del documento tras una lectura. Un fallo después de haber leído conserva el último texto.
 * @param {DocumentState} state
 * @param {Reading} reading
 * @returns {DocumentState}
 */
export function nextState(state, reading) {
  if (!("error" in reading) && reading.text !== null) return { phase: "ready", text: reading.text, problem: null };
  /** @type {Problem} */
  let problem = { kind: "missing" };
  if ("error" in reading) {
    const { error } = reading;
    problem = { kind: "unreadable", detail: error instanceof Error ? error.message : String(error) };
  }
  return { phase: state.text === null ? "failed" : "ready", text: state.text, problem };
}

/** Si dos estados se ven igual. */
export function sameState(/** @type {DocumentState} */ a, /** @type {DocumentState} */ b) {
  return a.phase === b.phase && a.text === b.text && a.problem?.kind === b.problem?.kind && a.problem?.detail === b.problem?.detail;
}

const isWindowsPath = (/** @type {string} */ path) => /^([a-z]:[\\/]|\\\\)/i.test(path);

/**
 * Nombre y carpeta de una ruta absoluta. La barra invertida solo separa en rutas
 * de Windows: en POSIX puede formar parte de un nombre.
 * @param {string} file
 */
export function splitPath(file) {
  const windows = isWindowsPath(file);
  const cut = windows ? Math.max(file.lastIndexOf("/"), file.lastIndexOf("\\")) : file.lastIndexOf("/");
  const root = cut === 0 || (windows && cut === 2 && file[1] === ":");
  return { name: file.slice(cut + 1), folder: file.slice(0, root ? cut + 1 : Math.max(cut, 0)) };
}

/** Un fichero sin nada que mostrar: vacío o solo con espacios. */
export const isEmpty = (/** @type {string} */ text) => text.trim() === "";

/**
 * El Markdown con cada imagen convertida en un enlace con su texto alternativo. Dentro de un
 * enlace, donde no cabe otro, queda solo el texto. No toca los bloques ni los fragmentos de código.
 * Es una lectura por líneas, no un analizador completo de Markdown.
 * @param {string} text
 */
export function withoutImages(text) {
  if (!text.includes("![")) return text;
  const references = new Set();
  // Las notas al pie ([^1]: …) no son destinos de una imagen.
  for (const [, label] of text.matchAll(/^[ \t>]*\[((?!\^)(?:[^\\\[\]]|\\.)+)\]:/gm)) references.add(referenceKey(label));

  let output = "";
  let paragraph = "";
  const flush = () => {
    output += inlineWithoutImages(paragraph, references);
    paragraph = "";
  };
  let fence = null;
  let inList = false;
  let afterBlank = true;
  let indentedCode = false;
  let inTable = false;
  let lastDepth = 0;
  // El código en línea no pasa de una celda a otra.
  const tableRow = (row) => row.split(/(?<!\\)(?=\|)/).map((cell) => inlineWithoutImages(cell, references)).join("");
  for (const line of text.match(/[^\n]*\n|[^\n]+/g)) {
    const quote = /^(?: {0,3}> ?)*/.exec(line)[0];
    const depth = quote.split(">").length - 1;
    let content = line.slice(quote.length);
    const blank = content.trim() === "";
    const indent = indentation(content);

    // Un bloque termina también al acabar la cita o la lista que lo contiene.
    if (fence && (depth < fence.depth || (fence.inList && !blank && indent === 0))) fence = null;
    if (fence) {
      output += line;
      const close = /^[ \t]*(`+|~+)[ \t\r\n]*$/.exec(content)?.[1];
      if (close && close[0] === fence.mark[0] && close.length >= fence.mark.length) fence = null;
      afterBlank = false;
      continue;
    }
    if (blank) {
      flush();
      output += line;
      afterBlank = true;
      inTable = false;
      continue;
    }
    if (depth !== lastDepth) {
      flush();
      inTable = false;
    }
    lastDepth = depth;

    const marker = /^[ \t]*(?:(?:[-+*]|\d{1,9}[.)])[ \t]+)+/.exec(content)?.[0];
    if (marker && (inList || indent < 4)) {
      flush();
      inTable = false;
      inList = true;
      content = content.slice(marker.length);
    } else if (indent === 0 && afterBlank) {
      inList = false;
    }
    // En una lista, la sangría puede ser solo la del elemento: ahí no se da por código.
    indentedCode = !inList && indent >= 4 && (afterBlank || indentedCode);
    afterBlank = false;
    if (indentedCode) {
      output += line;
      continue;
    }
    const open = /^[ \t]*(?:(`{3,})[^`]*|(~{3,}).*)$/s.exec(content);
    if (open && (inList || indent < 4)) {
      flush();
      // Sin sangría ni marcador, el bloque está fuera de la lista aunque la siga.
      fence = { mark: open[1] ?? open[2], depth, inList: inList && (indent > 0 || Boolean(marker)) };
      output += line;
      continue;
    }
    if (/^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?\s*$/.test(content) && content.includes("|") && paragraph) {
      // La línea anterior era la cabecera de una tabla.
      const header = paragraph.lastIndexOf("\n", paragraph.length - 2) + 1;
      const row = paragraph.slice(header);
      paragraph = paragraph.slice(0, header);
      flush();
      output += tableRow(row) + line;
      inTable = true;
      continue;
    }
    if (inTable) {
      output += tableRow(line);
      continue;
    }
    // Un encabezado, un subrayado o una línea divisoria no siguen en la línea de al lado.
    const alone = /^[ \t]*(?:#{1,6}(?:\s|$)|([-=*_])(?:[ \t]*\1)*\s*$)/.test(content);
    if (alone) flush();
    paragraph += line;
    if (alone) flush();
  }
  flush();
  return output;
}

const indentation = (content) => /^[ \t]*/.exec(content)[0].replaceAll("\t", "    ").length;
const referenceKey = (label) => label.trim().replace(/\s+/g, " ").toLowerCase();

const PLAIN = /[^\\!`[]*/y;
const MAX_DEPTH = 32;

/** `withoutImages` dentro de un párrafo. */
function inlineWithoutImages(text, references) {
  if (!text.includes("![")) return text;
  const { code, closing } = scanInline(text);
  const lastParenthesis = text.lastIndexOf(")");
  // Un destino puede ser largo (data:…): se limita el trabajo total, no cada destino.
  const budget = { left: 16 * text.length };

  /** Final de `(destino "título")` o de `[referencia]` tras el corchete `close`; -1 si no hay. */
  const targetEnd = (close, label) => {
    if (text[close + 1] === "(") return close < lastParenthesis ? destinationEnd(text, close + 1, budget) : -1;
    const end = closing.get(close + 1);
    const reference = end === undefined ? "" : text.slice(close + 2, end);
    if (!references.has(referenceKey(reference || label))) return -1;
    return end ?? close;
  };

  /** `plain`: sin enlaces, para el texto alternativo. `inLink`: las imágenes quedan en su texto. */
  const render = (from, to, { inLink = false, plain = false, depth = 0 } = {}) => {
    if (depth > MAX_DEPTH) return text.slice(from, to).replace(/!(?=\[)/g, "\\!");
    let result = "";
    for (let i = from; i < to; ) {
      const character = text[i];
      if (code.has(i)) {
        result += text.slice(i, code.get(i));
        i = code.get(i);
      } else if (character === "\\") {
        result += text.slice(i, i + 2);
        i += 2;
      } else if (character === "!" && text[i + 1] === "[") {
        const close = closing.get(i + 1);
        const end = close === undefined ? -1 : targetEnd(close, text.slice(i + 2, close));
        if (end < 0) {
          // No es una imagen: el escape conserva lo que se ve.
          result += "\\!";
          i += 1;
          continue;
        }
        const alt = render(i + 2, close, { inLink: true, plain: true, depth: depth + 1 }).trim() || messages.image;
        const shortcut = end === close || end === close + 2;
        const target = shortcut ? `[${text.slice(i + 2, close)}]` : text.slice(close + 1, end + 1);
        result += inLink ? alt : `[${alt}]${target}`;
        i = end + 1;
      } else if (character === "!" && text[i + 1] === "!") {
        // Que no forme una imagen con el enlace que pueda venir después.
        result += "\\!";
        i += 1;
      } else if (character === "[" && /[([]/.test(text[closing.get(i) + 1] ?? "")) {
        const close = closing.get(i);
        const inner = render(i + 1, close, { inLink: true, plain, depth: depth + 1 });
        const end = plain ? targetEnd(close, text.slice(i + 1, close)) : -1;
        result += end < 0 ? `[${inner}]` : inner;
        i = Math.max(end, close) + 1;
      } else {
        // Hasta el siguiente carácter que pueda importar, de una vez.
        PLAIN.lastIndex = i + 1;
        const next = Math.min(to, i + 1 + PLAIN.exec(text)[0].length);
        result += text.slice(i, next);
        i = next;
      }
    }
    return result;
  };
  return render(0, text.length);
}

/** Fragmentos de código (inicio → final) y corchetes emparejados (apertura → cierre). */
function scanInline(text) {
  /** @type {Map<number, number[]>} */
  const runs = new Map();
  for (const { 0: run, index } of text.matchAll(/`+/g)) {
    if (!runs.has(run.length)) runs.set(run.length, []);
    runs.get(run.length).push(index);
  }
  const code = new Map();
  const closing = new Map();
  const open = [];
  const used = new Map();
  for (let i = 0; i < text.length; ) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === "`") {
      const length = runLength(text, i);
      const starts = runs.get(length) ?? [];
      let next = used.get(length) ?? 0;
      while (next < starts.length && starts[next] < i + length) next += 1;
      used.set(length, next);
      const end = next < starts.length ? starts[next] + length : i + length;
      code.set(i, end);
      i = end;
      continue;
    }
    if (text[i] === "[") open.push(i);
    else if (text[i] === "]" && open.length) closing.set(open.pop(), i);
    i += 1;
  }
  return { code, closing };
}

function runLength(text, start) {
  let end = start;
  while (text[end] === "`") end += 1;
  return end - start;
}

/** Posición del paréntesis que cierra el de `start`; -1 si no se cierra. */
function destinationEnd(text, start, budget) {
  let depth = 0;
  let quote = "";
  for (let i = start; i < text.length && budget.left > 0; i += 1) {
    budget.left -= 1;
    const character = text[i];
    if (character === "\\") i += 1;
    else if (quote) quote = character === quote ? "" : quote;
    else if (/["']/.test(character) && /\s/.test(text[i - 1])) quote = character;
    else if (character === "<" && /[(\s]/.test(text[i - 1])) quote = ">";
    else if (character === "(") depth += 1;
    else if (character === ")" && (depth -= 1) === 0) return i;
  }
  return -1;
}

/**
 * @typedef {{ code: number, stdout: string, stderr: string }} ExecResult
 * @typedef {{ path: string, relative: string }} MarkdownFile `path` es absoluta.
 * @typedef {{ files: MarkdownFile[], partial: boolean }} Listing
 */

/**
 * "not a git repository (or any of the parent directories): .git", en cualquier idioma: las
 * traducciones conservan ": .git" y el nombre de la variable. Un repositorio dañado da otro mensaje.
 */
const NO_REPOSITORY = /[:\uff1a]\s*\.git(?=\s|$)|GIT_DISCOVERY_ACROSS_FILESYSTEM/;

/**
 * Qué dice `git rev-parse --is-inside-work-tree` de una carpeta. Si git no puede leer el
 * repositorio (`safe.directory`, configuración dañada…), no se sabe qué ignora: es un error, no
 * una carpeta sin git.
 * @param {ExecResult} result
 * @returns {{ kind: "repository" | "unversioned" } | { kind: "blocked", detail: string }}
 */
export function detectRepository({ code, stdout, stderr }) {
  if (code === 0 && stdout.trim() === "true") return { kind: "repository" };
  // Con código 0 y "false", la carpeta está dentro de .git o en un repositorio sin copia de trabajo.
  if (code === 0 || NO_REPOSITORY.test(stderr)) return { kind: "unversioned" };
  return { kind: "blocked", detail: stderr.trim() || messages.exitCode(code) };
}

/** Bytes a los que `exec` corta la salida, sin avisar y con código 0. */
const MAX_OUTPUT = 8 * 1024 * 1024;

/** Si un texto ocupa en UTF-8 el máximo de `exec`. Cada unidad de la cadena ocupa entre 1 y 3 bytes. */
function fillsOutput(/** @type {string} */ text) {
  if (text.length * 3 < MAX_OUTPUT) return false;
  let bytes = text.length;
  for (let i = 0; i < text.length; i += 1) {
    const unit = text.charCodeAt(i);
    // Un carácter fuera del plano básico son dos unidades (sustitutos) y cuatro bytes.
    if (unit > 0x7f) bytes += unit > 0x7ff && (unit < 0xd800 || unit > 0xdfff) ? 2 : 1;
  }
  return bytes >= MAX_OUTPUT;
}

/**
 * Los elementos de una salida separada por NUL, o `null` si está cortada: cada uno termina en NUL,
 * así que falta el último o, si el corte cae justo entre dos, se ha llegado al máximo.
 * @param {string} output
 */
export function splitNul(output) {
  if (output === "") return [];
  return output.endsWith("\0") && !fillsOutput(output) ? output.slice(0, -1).split("\0") : null;
}

/**
 * Las rutas de `git ls-files -t` que están en el disco. Cada una lleva delante su marca y un
 * espacio; "S" (skip-worktree) solo indica que el fichero falta si la copia es
 * parcial: también se pone a mano para ocultar cambios de un fichero que sí está.
 * @param {string[]} tagged
 * @param {boolean} sparse
 */
export const checkedOut = (tagged, sparse) => tagged.filter((entry) => !(sparse && entry.startsWith("S "))).map((entry) => entry.slice(2));

/**
 * Los `.md` de una carpeta a partir de rutas relativas a ella, con "/" como separador:
 * sin repetidos, sin los borrados del disco, sin rutas de fuera y en orden.
 * @param {string} folder ruta absoluta
 * @param {string[]} paths
 * @param {string[]} [deleted]
 * @returns {MarkdownFile[]}
 */
export function markdownFiles(folder, paths, deleted = []) {
  const windows = isWindowsPath(folder);
  const separator = windows ? "\\" : "/";
  const base = folder.endsWith("/") || (windows && folder.endsWith("\\")) ? folder : folder + separator;
  const inside = (/** @type {string} */ path) =>
    !path.startsWith("/") && !(windows && isWindowsPath(path)) && !path.split(windows ? /[\\/]/ : "/").includes("..");
  const gone = new Set(deleted);
  return [...new Set(paths)]
    .filter((path) => /\.md$/i.test(path) && !gone.has(path) && inside(path))
    .map((relative) => ({ relative, path: base + (windows ? relative.replaceAll("/", separator) : relative), key: relative.toLowerCase() }))
    .sort((a, b) => compare(a.key, b.key) || compare(a.relative, b.relative))
    .map(({ path, relative }) => ({ path, relative }));
}

/** Un texto literal de PowerShell. También trata como comillas simples las tipográficas: se duplican todas. */
export const powershellLiteral = (/** @type {string} */ text) => `'${text.replace(/['\u2018-\u201b]/g, "$&$&")}'`;

/**
 * Lo que responde el recorrido de PowerShell, con las rutas separadas por "/". Devuelve `null` si
 * la salida no se entiende, por ejemplo por llegar cortada.
 * @param {string} output
 * @returns {{ paths: string[], partial: boolean } | { error: string } | null}
 */
export function parseWalk(output) {
  try {
    const { error, files, partial } = JSON.parse(output);
    if (error) return { error };
    // PowerShell puede dejar una lista de un elemento en el elemento, y una vacía en null.
    const paths = [files ?? []].flat().map((path) => path.replaceAll("\\", "/"));
    return { paths, partial: partial === true };
  } catch {
    return null;
  }
}

/**
 * La carpeta actual de un space: la de su primera terminal o, sin terminales, donde se creó.
 * @param {{ folder: string, tabs: { id: string }[] }} space
 * @param {{ tab: string, cwd: string | null }[]} panes
 */
export function spaceFolder(space, panes) {
  const tabs = new Set(space.tabs.map(({ id }) => id));
  return panes.find(({ tab, cwd }) => cwd && tabs.has(tab))?.cwd || space.folder || null;
}

/**
 * Los ficheros cuya ruta contiene todas las palabras de la búsqueda.
 * @param {MarkdownFile[]} files
 * @param {string} query
 */
export function filterFiles(files, query) {
  const words = query.toLowerCase().replaceAll("\\", "/").split(/\s+/).filter(Boolean);
  if (!words.length) return files;
  return files.filter(({ relative }) => {
    const path = relative.toLowerCase();
    return words.every((word) => path.includes(word));
  });
}

/** El índice siguiente o anterior, dando la vuelta en los extremos. */
export const moveSelection = (/** @type {number} */ index, /** @type {number} */ step, /** @type {number} */ count) => (index + step + count) % count;

const compare = (/** @type {string} */ a, /** @type {string} */ b) => (a < b ? -1 : a > b ? 1 : 0);
