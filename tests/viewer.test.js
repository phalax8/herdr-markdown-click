import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { all, fakeContext, herdr, texts } from "./herdr.js";

const { Viewer } = await import("../mods/markdown-click/viewer.js");

beforeEach(() => herdr.reset());

const SOURCE = "# Título\n\n*énfasis* ![img](a.png) <b>x</b>\n";

/** Un visor abierto; `load()` termina la primera lectura. */
function open(read = async () => SOURCE) {
  herdr.read = read;
  const cx = fakeContext();
  const viewer = new Viewer("C:\\p\\guía.md");
  viewer.init(cx);
  const find = (kind) => all(viewer.render()).find((element) => element.kind === kind);
  const button = () => all(viewer.render()).find((element) => element.props.id === "toggle-mode");
  return { viewer, cx, find, button, load: () => cx.settle(), click: () => button().props.on_click({}, cx) };
}

test("visor-markdown:R3.3 mientras lee muestra el indicador de carga", async () => {
  const { viewer, load } = open();
  assert.ok(texts(viewer.render()).includes("Cargando…"));
  await load();
  assert.ok(!texts(viewer.render()).includes("Cargando…"));
});

test("visor-markdown:R1.2 visor-markdown:R2.3 el fichero se abre en la vista renderizada", async () => {
  const { find, load } = open();
  await load();
  assert.equal(find("markdown").args[1], SOURCE.replace("![", "["));
  assert.equal(find("editor"), undefined);
});

test("visor-markdown:R3.5 un fichero ilegible muestra la ruta y el motivo", async () => {
  const { viewer, load } = open(async () => { throw new Error("demasiado grande"); });
  await load();
  const shown = texts(viewer.render());
  assert.ok(shown.includes("No se puede leer C:\\p\\guía.md"));
  assert.ok(shown.includes("demasiado grande"));
});

test("visor-markdown:R3.4 un fichero vacío muestra su mensaje en las dos vistas", async () => {
  const { viewer, load, click } = open(async () => "");
  await load();
  assert.ok(texts(viewer.render()).includes("El fichero no tiene contenido."));
  click();
  assert.ok(texts(viewer.render()).includes("El fichero no tiene contenido."));
});

test("visor-markdown:R5.1 el botón dice a qué vista lleva", async () => {
  const { button, load, click } = open();
  await load();
  assert.deepEqual(texts(button()), ["Ver código fuente"]);
  click();
  assert.deepEqual(texts(button()), ["Ver renderizado"]);
});

test("visor-markdown:R5.2 visor-markdown:R5.3 el botón alterna en los dos sentidos", async () => {
  const { cx, find, load, click } = open();
  await load();
  const before = cx.notified;
  click();
  assert.equal(cx.notified, before + 1);
  assert.ok(find("editor"));
  assert.equal(find("markdown"), undefined);
  click();
  assert.ok(find("markdown"));
  assert.equal(find("editor"), undefined);
  click();
  assert.equal(herdr.editors.length, 1);
});

test("visor-markdown:R5.4 el código fuente es el texto literal, sin resaltar Markdown", async () => {
  const { load, click } = open();
  await load();
  click();
  assert.equal(herdr.editors[0].options.value, SOURCE);
  assert.equal(herdr.editors[0].options.language, "txt");
});

test("visor-markdown:R5.2 alternar antes de que termine la lectura abre el código fuente", async () => {
  const { find, load, click } = open();
  click();
  await load();
  assert.ok(find("editor"));
});

test("visor-markdown:R6.2 visor-markdown:R6.3 el código fuente es de solo lectura y no hay acción de guardar", async () => {
  const { viewer, load, click } = open();
  await load();
  click();
  assert.equal(herdr.editors[0].options.readonly, true);
  assert.equal(all(viewer.render()).filter((element) => element.props.on_click).length, 1);
  assert.deepEqual(herdr.calls, []);
});

test("al cerrar libera el editor", async () => {
  const { viewer, load, click } = open();
  await load();
  click();
  viewer.close();
  assert.ok(herdr.editors[0].released);
});

test("visor-markdown:R4.1 visor-markdown:R4.2 un cambio se ve en la vista activa, sin cambiar de vista", async () => {
  const { cx, find, load, click } = open();
  await load();
  herdr.read = async () => "nuevo";
  herdr.watches.at(-1).change();
  await cx.advance(250);
  assert.equal(find("markdown").args[1], "nuevo");
  click();
  herdr.read = async () => "más nuevo";
  herdr.watches.at(-1).change();
  await cx.advance(250);
  assert.equal(find("markdown"), undefined);
  assert.equal(find("editor").args[0].value, "más nuevo");
  assert.equal(herdr.editors.length, 1);
});

test("visor-markdown:R4.2 un cambio con el código fuente oculto se ve al volver a él", async () => {
  const { cx, find, load, click } = open();
  await load();
  click();
  click();
  herdr.read = async () => "nuevo";
  herdr.watches.at(-1).change();
  await cx.advance(250);
  click();
  assert.equal(find("editor").args[0].value, "nuevo");
});

test("visor-markdown:R4.3 visor-markdown:R4.4 el aviso acompaña al último contenido y se retira al volver el fichero", async () => {
  const { viewer, cx, find, load } = open(async () => "texto");
  const notice = "El fichero ya no está disponible. Se muestra el último contenido leído.";
  await load();
  herdr.read = async () => null;
  herdr.watches.at(-1).change();
  await cx.advance(400);
  assert.ok(texts(viewer.render()).includes(notice));
  assert.equal(find("markdown").args[1], "texto");
  herdr.read = async () => "ha vuelto";
  await cx.advance(2000);
  assert.ok(!texts(viewer.render()).includes(notice));
  assert.equal(find("markdown").args[1], "ha vuelto");
});
