import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, test } from "node:test";
import { all, fakeContext, herdr, texts } from "./herdr.js";
import { filterFiles, moveSelection, spaceFolder } from "../mods/markdown-click/core.js";
import { messages } from "../mods/markdown-click/messages.js";

const { default: Markdown } = await import("../mods/markdown-click/main.js");

const SPACE = { id: "s1", active: true, machine: null, folder: "/creado", tabs: [{ id: "t1" }, { id: "t2" }] };
const PANES = [
  { pane: "ajeno", tab: "t9", cwd: "/otro" },
  { pane: "mod", tab: "t1", cwd: null, mod: "x" },
  { pane: "p1", tab: "t2", cwd: "/p" },
  { pane: "p2", tab: "t1", cwd: "/segunda" },
];
const FILES = ["docs/guía.md", "docs/uso.md", "README.md"];

const gitWith = (files) => async (_command, args) => {
  const stdout = args.includes("rev-parse") ? "true\n" : args.includes("--cached") ? files.map((file) => `H ${file}\0`).join("") : "";
  return { code: 0, stdout, stderr: "" };
};

beforeEach(() => {
  herdr.reset();
  Object.assign(herdr, { props: { overlay: "o1" }, spaces: [{ id: "s0", active: false }, SPACE], panes: PANES, focused: { pane: "p1" }, exec: gitWith(FILES) });
});

/** Abre el mod como lo hace la paleta: sin `file`. */
async function open() {
  const cx = fakeContext();
  const view = new Markdown();
  view.init(undefined, cx);
  await cx.settle();
  const picker = view.content;
  return {
    cx, view, picker,
    texts: () => texts(view.render()),
    key: (key) => all(view.render())[0].props.on_key_down({ key }, cx),
    type: (text) => { picker.input.set_value(text); picker.input.emit("change", cx); },
    enter: () => picker.input.emit("submit", cx),
  };
}
const opened = (file, pane = "p1") => [
  ["closeOverlay", "o1"],
  ["pane.split", { direction: "right", pane, mod: "markdown-click", props: { file } }],
];

test("visor-markdown:R2.1 la paleta ofrece un comando que abre el selector", async () => {
  const { palette, overlay } = JSON.parse(readFileSync(new URL("../mods/markdown-click/mod.json", import.meta.url), "utf8"));
  const [{ title, command, args }] = palette;
  assert.deepEqual({ title, command, args }, { title: "Abrir fichero Markdown", command: "mod.open", args: { name: "markdown-click" } });
  assert.equal(overlay.kind, "dialog");
  assert.ok((await open()).texts().includes(messages.pickTitle));
});

test("la carpeta del space es la de su primera terminal o, sin terminales, donde se creó", () => {
  assert.equal(spaceFolder(SPACE, PANES), "/p");
  assert.equal(spaceFolder(SPACE, []), "/creado");
  assert.equal(spaceFolder({ ...SPACE, folder: "" }, []), null);
});

test("el filtro busca todas las palabras en la ruta, sin distinguir mayúsculas", () => {
  const files = FILES.map((relative) => ({ relative, path: `/p/${relative}` }));
  const names = (query) => filterFiles(files, query).map(({ relative }) => relative);
  assert.deepEqual(names("  "), FILES);
  assert.deepEqual(names("GUÍA docs"), ["docs/guía.md"]);
  assert.deepEqual(names("readme"), ["README.md"]);
  assert.deepEqual(names("docs\\uso"), ["docs/uso.md"]);
  assert.deepEqual(names("nada"), []);
});

test("la selección da la vuelta en ambos extremos", () => {
  assert.equal(moveSelection(0, 1, 3), 1);
  assert.equal(moveSelection(2, 1, 3), 0);
  assert.equal(moveSelection(0, -1, 3), 2);
});

test("visor-markdown:R2.2 lista los .md de la carpeta del space activo", async () => {
  const folders = new Set();
  const answer = gitWith(FILES);
  herdr.exec = (command, args, options) => { folders.add(options.cwd); return answer(command, args); };
  const { texts } = await open();
  assert.deepEqual([...folders], ["/p"]);
  const shown = texts();
  for (const text of ["guía.md", "uso.md", "README.md", "docs"]) assert.ok(shown.includes(text), text);
});

test("mientras busca lo indica", async () => {
  herdr.exec = () => new Promise(() => {});
  assert.ok((await open()).texts().includes(messages.searching));
});

test("visor-markdown:R2.3 con el teclado se abre el elegido al lado del panel enfocado", async () => {
  const { key, enter } = await open();
  key("down");
  key("down");
  key("up");
  enter();
  assert.deepEqual(herdr.calls, opened("/p/docs/uso.md"));
});

test("visor-markdown:R2.3 con el ratón se abre el fichero pulsado", async () => {
  const { view } = await open();
  const list = all(view.render()).find(({ kind }) => kind === "list");
  list.props.on_item_click("/p/README.md");
  assert.deepEqual(herdr.calls, opened("/p/README.md"));
});

test("al filtrar, Intro abre el primer resultado; sin resultados no abre nada", async () => {
  const { type, enter, texts, key } = await open();
  key("down");
  type("nada");
  assert.ok(texts().includes(messages.noMatches));
  key("down");
  enter();
  assert.deepEqual(herdr.calls, []);
  type("readme");
  enter();
  assert.deepEqual(herdr.calls, opened("/p/README.md"));
});

test("sin panel enfocado, o si se ha cerrado mientras tanto, se abre en una pestaña del space", async () => {
  const tab = ["tab.new", { name: "guía.md", space: "s1", mod: "markdown-click", props: { file: "/p/docs/guía.md" } }];
  herdr.focused = null;
  (await open()).enter();
  assert.deepEqual(herdr.calls[1], tab);
  herdr.calls = [];
  herdr.focused = { pane: "p1" };
  const { enter } = await open();
  herdr.panes = [];
  enter();
  assert.deepEqual(herdr.calls[1], tab);
});

test("Esc cierra sin abrir nada", async () => {
  (await open()).key("escape");
  assert.deepEqual(herdr.calls, [["closeOverlay", "o1"]]);
});

test("la selección que queda fuera de la vista se desplaza hasta verse", async () => {
  herdr.exec = gitWith(Array.from({ length: 50 }, (_, i) => `${String(i).padStart(2, "0")}.md`));
  const { key, picker } = await open();
  picker.scroll.requests = [];
  key("down");
  assert.deepEqual(picker.scroll.requests, []);
  key("up");
  key("up");
  assert.deepEqual(picker.scroll.requests, [[49, "center"]]);
});

test("visor-markdown:R2.5 una carpeta sin .md lo indica", async () => {
  herdr.exec = gitWith([]);
  assert.ok((await open()).texts().includes("No hay ficheros .md en /p."));
});

test("visor-markdown:R2.6 sin space activo, sin carpeta o si no se puede listar, dice la causa", async () => {
  herdr.exec = async () => ({ code: 128, stdout: "", stderr: "fatal: … safe.directory …" });
  const shown = (await open()).texts();
  assert.ok(shown.includes(messages.cannotReadFolder));
  assert.ok(shown.some((text) => text.includes("safe.directory")));

  herdr.exec = () => assert.fail("no debe listar");
  herdr.spaces = [{ ...SPACE, folder: "" }];
  herdr.panes = [];
  assert.ok((await open()).texts().includes(messages.unknownFolder));
  herdr.spaces = [];
  assert.ok((await open()).texts().includes(messages.noSpace));
});

test("visor-markdown:R2.8 un space de otra máquina no se lista y lo explica", async () => {
  herdr.exec = () => assert.fail("no debe listar");
  herdr.spaces = [{ ...SPACE, machine: "servidor" }];
  assert.ok((await open()).texts().includes(messages.remoteSpace));
});

test("avisa si el listado es parcial", async () => {
  const { picker, texts } = await open();
  assert.ok(!texts().includes(messages.partial));
  picker.partial = true;
  assert.ok(texts().includes(messages.partial));
});

test("herdr-app check no ejecuta programas", async () => {
  herdr.checking = true;
  herdr.exec = () => assert.fail("no debe listar");
  assert.ok((await open()).texts().includes(messages.searching));
});

test("cerrar mientras busca libera los estados y descarta el resultado", async () => {
  const answer = Promise.withResolvers();
  herdr.exec = () => answer.promise;
  const { view, picker, cx } = await open();
  await view.close();
  answer.resolve({ code: 128, stdout: "", stderr: "safe.directory" });
  await cx.settle();
  assert.ok(picker.input.released && picker.scroll.released);
  assert.equal(picker.phase, "loading");
  assert.equal(cx.notified, 0);
});
