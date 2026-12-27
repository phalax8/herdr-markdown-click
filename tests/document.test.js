import assert from "node:assert/strict";
import { beforeEach, mock, test } from "node:test";
import { fakeContext, herdr } from "./herdr.js";

const { MarkdownDocument } = await import("../mods/markdown-click/document.js");

beforeEach(() => herdr.reset());

/** Un documento abierto, con el número de lecturas y de cambios avisados. */
async function open(read = async () => "a") {
  const cx = fakeContext();
  mock.method(Date, "now", () => cx.now);
  const seen = { reads: 0, changes: 0 };
  const reads = (next) => { herdr.read = async (path) => { seen.reads += 1; return next(path); }; };
  reads(read);
  const document = new MarkdownDocument("C:\\p\\a.md", () => { seen.changes += 1; });
  document.start(cx);
  await cx.settle();
  return { cx, document, seen, reads };
}

test("visor-markdown:R4.1 vigila la carpeta del fichero y relee 250 ms después de un aviso", async () => {
  const { cx, document, seen, reads } = await open();
  assert.equal(herdr.watches[0].folder, "C:\\p");
  reads(async () => "b");
  herdr.watches[0].change();
  await cx.advance(249);
  assert.equal(document.state.text, "a");
  await cx.advance(1);
  assert.equal(document.state.text, "b");
  assert.equal(seen.changes, 2);
  assert.equal(herdr.watches.length, 2);
});

test("arma la vigilancia antes de leer", async () => {
  let armed;
  await open(async () => { armed ??= herdr.watches.length; return "a"; });
  assert.equal(armed, 1);
});

test("no avisa si el contenido es el mismo", async () => {
  const { cx, seen } = await open();
  herdr.watches[0].change();
  await cx.advance(250);
  assert.deepEqual(seen, { reads: 2, changes: 1 });
});

test("visor-markdown:R4.1 sin avisos relee cada 10 s, con la misma vigilancia", async () => {
  const { cx, document, reads } = await open();
  reads(async () => "b");
  await cx.advance(9999);
  assert.equal(document.state.text, "a");
  await cx.advance(1);
  assert.equal(document.state.text, "b");
  assert.equal(herdr.watches.length, 1);
});

test("visor-markdown:R4.3 un reemplazo por borrado y renombrado no hace aparecer el aviso", async () => {
  const { cx, document, seen, reads } = await open();
  let gone = true;
  reads(async () => { if (gone) { gone = false; return null; } return "b"; });
  herdr.watches[0].change();
  await cx.advance(400);
  assert.deepEqual(document.state, { phase: "ready", text: "b", problem: null });
  assert.equal(seen.changes, 2);
});

test("visor-markdown:R4.3 visor-markdown:R4.4 si el fichero desaparece sondea cada 2 s y vuelve a vigilar cuando regresa", async () => {
  const { cx, document, reads } = await open();
  reads(async () => null);
  herdr.watches[0].change();
  await cx.advance(400);
  assert.deepEqual(document.state, { phase: "ready", text: "a", problem: { kind: "missing" } });
  assert.ok(herdr.watches.at(-1).cancelled);
  const armed = herdr.watches.length;
  reads(async () => "a");
  await cx.advance(2000);
  assert.equal(document.state.problem, null);
  await cx.advance(2000);
  assert.equal(herdr.watches.length, armed + 1);
});

test("visor-markdown:R4.4 un fichero que no existía al abrir se muestra cuando aparece", async () => {
  const { cx, document, reads } = await open(async () => null);
  assert.equal(document.state.phase, "failed");
  reads(async () => "b");
  await cx.advance(2000);
  assert.deepEqual(document.state, { phase: "ready", text: "b", problem: null });
});

test("visor-markdown:R4.1 sin vigilancia sondea cada 2 s y la reintenta a los 30 s", async () => {
  herdr.watchError = new Error("demasiadas carpetas");
  const { cx, document, reads } = await open();
  reads(async () => "b");
  await cx.advance(2000);
  assert.equal(document.state.text, "b");
  herdr.watchError = null;
  await cx.advance(27000);
  assert.equal(herdr.watches.length, 0);
  await cx.advance(3000);
  assert.equal(herdr.watches.length, 1);
});

test("con la ventana oculta no lee, y se pone al día al volver", async () => {
  const { cx, document, seen, reads } = await open();
  herdr.visible = false;
  await cx.advance(10000);
  reads(async () => "b");
  const before = seen.reads;
  await cx.advance(60000);
  assert.equal(seen.reads, before);
  herdr.visible = true;
  await cx.advance(2000);
  assert.equal(document.state.text, "b");
});

test("al cerrar cancela la vigilancia y termina sin leer más", async () => {
  const { cx, document, seen } = await open();
  document.stop();
  await cx.advance(60000);
  await cx.task;
  assert.ok(herdr.watches[0].cancelled);
  assert.equal(seen.reads, 1);
});

test("durante herdr-app check lee una vez y no vigila", async () => {
  herdr.checking = true;
  const { cx, seen } = await open();
  await cx.task;
  assert.equal(seen.reads, 1);
  assert.equal(herdr.watches.length, 0);
});
