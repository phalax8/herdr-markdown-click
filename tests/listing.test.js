import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { herdr } from "./herdr.js";
import { checkedOut, detectRepository, markdownFiles, splitNul } from "../mods/markdown-click/core.js";

const { listMarkdown } = await import("../mods/markdown-click/listing.js");

const relatives = (files) => files.map(({ relative }) => relative);

test("la salida separada por NUL conserva espacios, tildes y saltos de línea", () => {
  assert.deepEqual(splitNul("con espacio.md\0añó.MD\0a\nb.md\0"), ["con espacio.md", "añó.MD", "a\nb.md"]);
  assert.deepEqual(splitNul(""), []);
});

test("una salida que no termina en NUL está cortada", () => {
  assert.equal(splitNul("uno.md\0do"), null);
});

test("una salida que llega al máximo de herdr-app está cortada aunque termine en NUL", () => {
  // El máximo son bytes: las tildes, los ideogramas y los emojis ocupan más de uno.
  for (const chunk of ["abcdefghijkl.md\0", "áéíóúñ.md\0", "漢字漢字.md\0", "😀😀😀.md\0"]) {
    const size = Buffer.byteLength(chunk);
    const fits = Math.floor((8 * 1024 * 1024 - 1) / size);
    assert.equal(splitNul(chunk.repeat(fits))?.length, fits, chunk);
    assert.equal(splitNul(chunk.repeat(fits + 1)), null, chunk);
  }
});

test("visor-markdown:R2.2 la lista trae rutas absolutas, sin repetidos ni borrados y en orden", () => {
  const files = markdownFiles("C:\\proyecto", ["docs/b.md", "README.md", "añó.MD", "docs/b.md", "docs/borrado.md", "sub/módulo/a b.md"], ["docs/borrado.md"]);
  assert.deepEqual(files, [
    { relative: "añó.MD", path: "C:\\proyecto\\añó.MD" },
    { relative: "docs/b.md", path: "C:\\proyecto\\docs\\b.md" },
    { relative: "README.md", path: "C:\\proyecto\\README.md" },
    { relative: "sub/módulo/a b.md", path: "C:\\proyecto\\sub\\módulo\\a b.md" },
  ]);
  assert.deepEqual(markdownFiles("C:\\proyecto", []), []);
});

test("las rutas absolutas se forman también en POSIX y en la raíz de una unidad", () => {
  assert.equal(markdownFiles("/home/ana", ["docs/a\\b.md"])[0].path, "/home/ana/docs/a\\b.md");
  assert.equal(markdownFiles("/", ["a.md"])[0].path, "/a.md");
  assert.equal(markdownFiles("C:\\", ["a.md"])[0].path, "C:\\a.md");
});

test("solo entran ficheros .md, con cualquier combinación de mayúsculas", () => {
  assert.deepEqual(relatives(markdownFiles("/p", ["a.md", "b.MD", "c.mdx", "d.md/e.txt", "modulo.md/", "md"])), ["a.md", "b.MD"]);
});

test("visor-markdown:R2.4 se descarta lo que queda fuera de la carpeta", () => {
  assert.deepEqual(relatives(markdownFiles("/p", ["../a.md", "b/../../c.md", "/etc/d.md", "e..f/g..md"])), ["e..f/g..md"]);
  assert.deepEqual(relatives(markdownFiles("C:\\p", ["..\\a.md", "D:/b.md", "\\\\servidor\\c.md", "ok.md"])), ["ok.md"]);
});

test("de los ficheros seguidos se descartan los que una copia parcial no ha extraído", () => {
  const tagged = ["H a.md", "S fuera/b.md", "M S c.md"];
  assert.deepEqual(checkedOut(tagged, true), ["a.md", "S c.md"]);
  assert.deepEqual(checkedOut(tagged, false), ["a.md", "fuera/b.md", "S c.md"]);
});

test("visor-markdown:R2.7 solo es una carpeta sin git si git lo dice; los demás fallos llevan su causa", () => {
  const stderr = "fatal: detected dubious ownership in repository\n\tgit config --global --add safe.directory C:/p\n";
  assert.deepEqual(detectRepository({ code: 128, stdout: "", stderr }), { kind: "blocked", detail: stderr.trim() });
  assert.deepEqual(detectRepository({ code: 0, stdout: "true\n", stderr: "" }), { kind: "repository" });
  for (const stderr of [
    "fatal: not a git repository (or any of the parent directories): .git\n",
    "fatal: no es un repositorio git (ni ninguno de los directorios superiores): .git\n",
    "fatale: .git non è un repository Git (né lo è alcuna delle directory genitrici)\n",
    "fatal: 不是 Git 仓库（或者任何父目录）：.git\n",
    "fatal: not a git repository (or any parent up to mount point /)\nStopping at filesystem boundary (GIT_DISCOVERY_ACROSS_FILESYSTEM not set).\n",
  ]) assert.deepEqual(detectRepository({ code: 128, stdout: "", stderr }), { kind: "unversioned" }, stderr);
  for (const stderr of [
    "fatal: bad config line 8 in file .git/config",
    "fatal: Expected git repo version <= 1, found 99",
    "fatal: not a git repository: (NULL)",
    "fatal: invalid gitfile format: C:/p/.git",
  ]) assert.deepEqual(detectRepository({ code: 128, stdout: "", stderr }), { kind: "blocked", detail: stderr });
  // Dentro de .git
  assert.deepEqual(detectRepository({ code: 0, stdout: "false\n", stderr: "" }), { kind: "unversioned" });
});

/** Responde a la detección que hay un repositorio, y a `ls-files` con `listing`. */
const repository = (listing) => async (_command, args) =>
  args.includes("rev-parse") ? { code: 0, stdout: "true\n", stderr: "" } : listing(args);

beforeEach(() => herdr.reset());

test("visor-markdown:R6.1 todas las órdenes de git son de solo lectura", async () => {
  const calls = [];
  const answer = repository(() => ({ code: 0, stdout: "", stderr: "" }));
  herdr.exec = (command, args, options) => {
    calls.push({ command, args, options });
    return answer(command, args);
  };
  assert.deepEqual(await listMarkdown("/p"), { files: [], partial: false });
  assert.equal(calls.length, 5);
  for (const { command, args, options } of calls) {
    assert.equal(command, "git");
    assert.deepEqual(args.slice(0, 3), ["--no-optional-locks", "-c", "core.fsmonitor=false"]);
    assert.ok(["rev-parse", "ls-files"].includes(args[3]) || args.slice(3, 6).join(" ") === "config --type=bool --get");
    assert.deepEqual(options, { cwd: "/p" });
  }
});

test("si git falla, tarda demasiado o su salida llega cortada, rechaza con la causa", async () => {
  herdr.exec = repository(() => ({ code: 128, stdout: "", stderr: "fatal: índice dañado\n" }));
  await assert.rejects(listMarkdown("/p"), { message: "Git no ha podido listar los ficheros: fatal: índice dañado" });
  herdr.exec = repository(() => ({ code: 3, stdout: "", stderr: "" }));
  await assert.rejects(listMarkdown("/p"), /código 3/);
  herdr.exec = repository(() => { throw new Error("timed out"); });
  await assert.rejects(listMarkdown("/p"), /Git no ha podido listar los ficheros: timed out/);
  herdr.exec = repository(() => ({ code: 0, stdout: "H a.md\0H b.m", stderr: "" }));
  await assert.rejects(listMarkdown("/p"), /cortada/);
});

test("visor-markdown:R2.6 rechaza si git no se fía de la carpeta", async () => {
  herdr.exec = async () => ({ code: 128, stdout: "", stderr: "fatal: … safe.directory …" });
  await assert.rejects(listMarkdown("/p"), /safe\.directory/);
});

test("visor-markdown:R2.7 si la detección falla con git instalado, rechaza con la causa y no lista nada", async () => {
  const calls = [];
  herdr.exec = async (_command, args) => {
    calls.push(args);
    if (args[0] === "--version") return { code: 0, stdout: "git version 2", stderr: "" };
    throw new Error("timed out");
  };
  await assert.rejects(listMarkdown("/p"), { message: "Git no ha podido listar los ficheros: timed out" });
  assert.equal(calls.length, 2);
});

// Con git de verdad, en un repositorio temporal.

let root;
let repo;
const real = (command, args, options) =>
  new Promise((done, fail) =>
    execFile(command, args, { ...options, encoding: "utf8" }, (error, stdout, stderr) =>
      typeof error?.code === "string" ? fail(error) : done({ code: error?.code ?? 0, stdout, stderr })));
const git = async (cwd, ...args) => {
  const { code, stderr } = await real("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "protocol.file.allow=always", "-c", "commit.gpgsign=false", ...args], { cwd });
  assert.equal(code, 0, stderr);
};
const write = (folder, files) => {
  for (const file of files) {
    mkdirSync(join(folder, file, ".."), { recursive: true });
    writeFileSync(join(folder, file), "texto\n");
  }
};

before(async () => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "markdown-click-")));
  const module = join(root, "origen");
  repo = join(root, "repo");
  write(module, ["dentro.md"]);
  await git(module, "init", "-q");
  await git(module, "add", ".");
  await git(module, "commit", "-qm", "módulo");
  write(repo, ["README.md", "con espacio.md", "añó.MD", "nota.mdx", "docs/x/seguido.md", "docs/borrado.md", "carpeta.md/no.txt", "ignorada/i.md"]);
  writeFileSync(join(repo, ".gitignore"), "ignorada/\n*.tmp.md\n");
  await git(repo, "init", "-q");
  await git(repo, "submodule", "--quiet", "add", module, "modulo");
  await git(repo, "add", ".");
  await git(repo, "commit", "-qm", "repo");
  rmSync(join(repo, "docs/borrado.md"));
  write(repo, ["docs/nuevo.md", "docs/borrador.tmp.md"]);
});
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

test("visor-markdown:R2.2 visor-markdown:R2.7 un repositorio lista los seguidos y los nuevos, no los ignorados ni los borrados", async () => {
  herdr.exec = real;
  const { files, partial } = await listMarkdown(repo);
  assert.deepEqual(relatives(files), ["añó.MD", "con espacio.md", "docs/nuevo.md", "docs/x/seguido.md", "modulo/dentro.md", "README.md"]);
  assert.equal(partial, false);
  for (const { path } of files) assert.equal(readFileSync(path, "utf8").trim(), "texto");
});

test("visor-markdown:R2.7 un repositorio dañado muestra la causa y no se lista como carpeta sin git", async () => {
  const broken = join(root, "roto");
  write(broken, ["a.md"]);
  await git(broken, "init", "-q");
  appendFileSync(join(broken, ".git/config"), "[roto\n");
  const commands = [];
  herdr.exec = (command, ...rest) => { commands.push(command); return real(command, ...rest); };
  await assert.rejects(listMarkdown(broken), /Git no ha podido listar los ficheros: .*config/);
  assert.deepEqual(commands, ["git"]);
});

test("visor-markdown:R2.4 desde una subcarpeta solo salen sus ficheros, relativos a ella", async () => {
  herdr.exec = real;
  const { files } = await listMarkdown(join(repo, "docs"));
  assert.deepEqual(files, [
    { relative: "nuevo.md", path: join(repo, "docs", "nuevo.md") },
    { relative: "x/seguido.md", path: join(repo, "docs", "x", "seguido.md") },
  ]);
});

test("visor-markdown:R6.1 listar no toca el índice de git ni los ficheros", async () => {
  herdr.exec = real;
  const stamps = () => [".git/index", "README.md", "docs/nuevo.md"].map((file) => statSync(join(repo, file)).mtimeMs);
  const before = stamps();
  await listMarkdown(repo);
  assert.deepEqual(stamps(), before);
});

test("visor-markdown:R2.2 un fichero marcado a mano con skip-worktree sigue en la lista", async () => {
  herdr.exec = real;
  const copy = join(root, "marcado");
  await git(root, "clone", "-q", repo, copy);
  await git(copy, "update-index", "--skip-worktree", "README.md");
  assert.ok(relatives((await listMarkdown(copy)).files).includes("README.md"));
});

test("visor-markdown:R2.2 una copia parcial solo lista lo que está en el disco", async () => {
  herdr.exec = real;
  const partial = join(root, "parcial");
  await git(root, "clone", "-q", "--no-checkout", repo, partial);
  await git(partial, "sparse-checkout", "set", "docs");
  await git(partial, "checkout", "-q");
  const { files } = await listMarkdown(partial);
  assert.deepEqual(relatives(files), ["añó.MD", "con espacio.md", "docs/borrado.md", "docs/x/seguido.md", "README.md"]);
  await git(partial, "sparse-checkout", "set", "--no-cone", "/docs/x/");
  assert.deepEqual(relatives((await listMarkdown(partial)).files), ["docs/x/seguido.md"]);
});
