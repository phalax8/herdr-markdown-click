import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { herdr } from "./herdr.js";
import { parseWalk, powershellLiteral } from "../mods/markdown-click/core.js";

const { listMarkdown } = await import("../mods/markdown-click/listing.js");

const relatives = ({ files }) => files.map(({ relative }) => relative);

/** Sin git: responde a lo que recorra la carpeta y guarda las órdenes. */
function unversioned(walk) {
  const calls = [];
  herdr.exec = async (command, args, options) => {
    if (command === "git") throw new Error("program not found");
    calls.push({ command, args, options });
    return walk();
  };
  return calls;
}
const reply = (stdout, code = 0, stderr = "") => () => ({ code, stdout, stderr });

beforeEach(() => herdr.reset());

test("la ruta se escapa para PowerShell, también con comillas tipográficas", () => {
  assert.equal(powershellLiteral("C:\\a [b] $c\\d's ‘e’ ‚f‛"), "'C:\\a [b] $c\\d''s ‘‘e’’ ‚‚f‛‛'");
});

test("la respuesta de PowerShell admite cero, uno o varios ficheros", () => {
  assert.deepEqual(parseWalk('{"files":[],"partial":false}'), { paths: [], partial: false });
  assert.deepEqual(parseWalk('{"files":null,"partial":false}'), { paths: [], partial: false });
  assert.deepEqual(parseWalk('{"files":"a.md","partial":false}'), { paths: ["a.md"], partial: false });
  assert.deepEqual(parseWalk('{"files":["a b\\\\ñ.md","[c].MD"],"partial":true}'), { paths: ["a b/ñ.md", "[c].MD"], partial: true });
  assert.deepEqual(parseWalk('{"error":"denegado"}'), { error: "denegado" });
  assert.equal(parseWalk('{"files":["a.m'), null);
  assert.equal(parseWalk(""), null);
});

test("visor-markdown:R2.2 en Linux, macOS y WSL recorre la carpeta con find", async () => {
  const calls = unversioned(reply("./docs/guía.md\0./it's [a] b.MD\0"));
  const expected = { files: [{ relative: "docs/guía.md", path: "/p/docs/guía.md" }, { relative: "it's [a] b.MD", path: "/p/it's [a] b.MD" }], partial: false };
  assert.deepEqual(await listMarkdown("/p"), expected);
  Object.assign(herdr, { platform: "windows", wsl: "Ubuntu" });
  assert.deepEqual(await listMarkdown("/p"), expected);
  for (const { command, args } of calls) {
    assert.equal(command, "sh");
    assert.equal(args.at(-1), "/p");
    assert.ok(!args[1].includes("/p"), "la ruta va como argumento, no dentro de la orden");
  }
});

test("con find, una subcarpeta ilegible deja la lista parcial y una raíz ilegible es un error", async () => {
  unversioned(reply("./a.md\0", 1, "find: ./privada: Permission denied"));
  assert.deepEqual(await listMarkdown("/p"), { files: [{ relative: "a.md", path: "/p/a.md" }], partial: true });
  unversioned(reply("", 9, "ls: Permission denied\n"));
  await assert.rejects(listMarkdown("/p"), { message: "No se han podido listar los ficheros: ls: Permission denied" });
});

test("visor-markdown:R2.6 si el recorrido no arranca, tarda demasiado o llega cortado, dice la causa", async () => {
  unversioned(() => { throw new Error("timed out"); });
  await assert.rejects(listMarkdown("/p"), /No se han podido listar los ficheros: timed out/);
  unversioned(reply("./a.md\0./b"));
  await assert.rejects(listMarkdown("/p"), /cortada/);
  herdr.platform = "windows";
  unversioned(reply('{"files":["a.m'));
  await assert.rejects(listMarkdown("C:\\p"), /cortada/);
  unversioned(reply("", 1, "bloqueado"));
  await assert.rejects(listMarkdown("C:\\p"), /bloqueado/);
  unversioned(reply('{"error":"Acceso denegado"}'));
  await assert.rejects(listMarkdown("C:\\p"), /Acceso denegado/);
});

// Con el programa del sistema de verdad: PowerShell en Windows y find en los demás.

const windows = process.platform === "win32";
const real = (command, args, options) =>
  new Promise((done, fail) =>
    execFile(command, args, { ...options, encoding: "utf8" }, (error, stdout, stderr) =>
      typeof error?.code === "string" ? fail(error) : done({ code: error?.code ?? 0, stdout, stderr })));
const NAME = windows ? "it's ‘raro’ [a] $b ñ" : "it's ‘raro’ [a] $b \\ ñ";
let root;
let folder;
const write = (...parts) => {
  mkdirSync(join(...parts, ".."), { recursive: true });
  writeFileSync(join(...parts), "texto\n");
};
const lock = (path) => windows ? execFileSync("icacls", [path, "/deny", "*S-1-1-0:(RD)"]) : execFileSync("chmod", ["000", path]);
const unlock = (path) => windows ? execFileSync("icacls", [path, "/reset"]) : execFileSync("chmod", ["755", path]);

before(() => {
  root = realpathSync.native(mkdtempSync(join(tmpdir(), "markdown-click-")));
  folder = join(root, NAME);
  write(folder, "README.md");
  write(folder, "nota.mdx");
  write(folder, "docs", "muy dentro", "guía.MD");
  write(folder, "carpeta.md", "no.txt");
  write(folder, ".git", "interno.md");
  write(root, "fuera", "ajeno.md");
  symlinkSync(join(root, "fuera"), join(folder, "enlace.md"), "junction");
  mkdirSync(join(root, "vacía"));
});
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 5 }));

function useSystem() {
  herdr.platform = windows ? "windows" : "linux";
  // El temporal podría estar dentro de un repositorio.
  herdr.exec = async (command, args, options) =>
    command === "git" ? { code: 128, stdout: "", stderr: "fatal: not a git repository (or any of the parent directories): .git" } : real(command, args, options);
}

test("visor-markdown:R2.2 visor-markdown:R2.4 recorre las subcarpetas sin seguir enlaces a otras de fuera", async () => {
  useSystem();
  const [full, empty] = await Promise.all([listMarkdown(folder), listMarkdown(join(root, "vacía"))]);
  assert.deepEqual(relatives(full), ["docs/muy dentro/guía.MD", "README.md"]);
  assert.equal(full.files[1].path, join(folder, "README.md"));
  assert.equal(full.partial, false);
  assert.deepEqual(empty, { files: [], partial: false });
});

test("visor-markdown:R2.6 una subcarpeta ilegible deja la lista parcial; una raíz ilegible o inexistente es un error", async (t) => {
  if (process.getuid?.() === 0) return t.skip("root lee cualquier carpeta");
  useSystem();
  const mixed = join(root, "mixta");
  const locked = join(mixed, "privada");
  write(mixed, "a.md");
  write(locked, "b.md");
  lock(locked);
  try {
    const [partial] = await Promise.all([
      listMarkdown(mixed),
      assert.rejects(listMarkdown(locked), /No se han podido listar los ficheros: ./),
      assert.rejects(listMarkdown(join(root, "no existe")), /No se han podido listar los ficheros: ./),
    ]);
    assert.deepEqual([relatives(partial), partial.partial], [["a.md"], true]);
  } finally {
    unlock(locked);
  }
});
