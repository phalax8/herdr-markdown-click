import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { beforeEach, test } from "node:test";

// "herdr" solo existe dentro de herdr-app: aquí se simula lo que usa link.js.
const herdr = (globalThis.herdrStub = { calls: [], read: async () => "# Hola" });
const source = `
  const stub = globalThis.herdrStub;
  export const run = (name, args) => stub.calls.push([name, args]);
  export const notify = (toast) => stub.calls.push(["notify", toast]);
  export const readTextFile = (path) => stub.read(path);
`;
registerHooks({
  resolve: (specifier, context, next) =>
    specifier === "herdr"
      ? { url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true }
      : next(specifier, context),
});
const { handleLink } = await import("../mods/markdown-click/link.js");

const click = (link = {}, from = {}) => ({
  link: { kind: "file", raw: "docs/a.md", path: "C:\\p\\docs\\a.md", ...link },
  source: { terminal: "t1", machine: null, cwd: "C:\\p", pane: "p1", tab: "tb1", space: "s1", ...from },
});

beforeEach(() => {
  herdr.calls = [];
  herdr.read = async () => "# Hola";
});

test("visor-markdown:R1.1 abre el fichero a la derecha de la terminal del clic", async () => {
  assert.equal(await handleLink(click()), "handled");
  assert.deepEqual(herdr.calls, [
    ["pane.split", { direction: "right", pane: "p1", mod: "markdown-click", props: { file: "C:\\p\\docs\\a.md" } }],
  ]);
});

test("visor-markdown:R1.3 abre la ruta que herdr-app ha resuelto, no el texto del enlace", async () => {
  await handleLink(click({ raw: "./a.md", path: "C:\\otra\\a.md" }));
  assert.equal(herdr.calls[0][1].props.file, "C:\\otra\\a.md");
});

test("sin panel que dividir, abre una pestaña en el space de la terminal", async () => {
  await handleLink(click({}, { pane: null }));
  assert.deepEqual(herdr.calls, [
    ["tab.new", { name: "a.md", space: "s1", mod: "markdown-click", props: { file: "C:\\p\\docs\\a.md" } }],
  ]);
});

test("visor-markdown:R1.5 un fichero que no existe da un error con la ruta y no abre el visor", async () => {
  herdr.read = async () => null;
  assert.equal(await handleLink(click()), "handled");
  assert.deepEqual(herdr.calls, [["notify", { title: "No existe el fichero: C:\\p\\docs\\a.md", level: "error" }]]);
});

test("visor-markdown:R1.5 una ruta sin resolver da un error con el texto del enlace", async () => {
  assert.equal(await handleLink(click({ path: null })), "handled");
  assert.deepEqual(herdr.calls, [["notify", { title: "No existe el fichero: docs/a.md", level: "error" }]]);
});

test("visor-markdown:R3.5 un fichero ilegible abre el visor, que muestra el error", async () => {
  herdr.read = async () => {
    throw new Error("Text file exceeds 1 MiB");
  };
  assert.equal(await handleLink(click()), "handled");
  assert.equal(herdr.calls[0][0], "pane.split");
});

test("visor-markdown:R1.6 en una terminal de otra máquina deja pasar el clic sin abrir nada", async () => {
  assert.equal(await handleLink(click({ path: null }, { machine: "vps" })), "pass");
  assert.deepEqual(herdr.calls, []);
});

test("visor-markdown:R1.4 la regla solo acepta ficheros .md", () => {
  const { link_handlers: rules } = JSON.parse(readFileSync(new URL("../mods/markdown-click/mod.json", import.meta.url), "utf8"));
  assert.equal(rules.length, 1);
  assert.equal(rules[0].kind, "file");
  // Rust escribe la opción dentro del patrón; JavaScript, aparte.
  assert.ok(rules[0].pattern.startsWith("(?i)"));
  const pattern = new RegExp(rules[0].pattern.slice(4), "i");
  for (const path of ["a.md", "C:\\p\\LEEME.MD", "/p/mi guía.md"]) assert.ok(pattern.test(path), path);
  for (const path of ["a.mdx", "a.txt", "a.md.bak", "amd", "/p/a.md/b.txt"]) assert.ok(!pattern.test(path), path);
});
