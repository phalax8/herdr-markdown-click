import assert from "node:assert/strict";
import { test } from "node:test";
import { LOADING, nextState, sameState, splitPath } from "../mods/markdown-click/core.js";
import { messages } from "../mods/markdown-click/messages.js";

test("visor-markdown:R3.3 el documento empieza cargando, sin texto ni problema", () => {
  assert.deepEqual(LOADING, { phase: "loading", text: null, problem: null });
});

test("visor-markdown:R3.1 una lectura correcta deja el texto listo, sin cambiarlo", () => {
  const text = "# Título\r\n\r\n**Ñandú**\n";
  assert.deepEqual(nextState(LOADING, { text }), { phase: "ready", text, problem: null });
});

test("un fichero vacío se ha leído bien", () => {
  assert.deepEqual(nextState(LOADING, { text: "" }), { phase: "ready", text: "", problem: null });
});

test("visor-markdown:R3.5 un fichero que no existe es un fallo", () => {
  assert.deepEqual(nextState(LOADING, { text: null }), { phase: "failed", text: null, problem: { kind: "missing" } });
});

test("visor-markdown:R3.5 un fallo de lectura conserva su detalle", () => {
  for (const error of [new Error("demasiado grande"), "demasiado grande"]) {
    assert.deepEqual(nextState(LOADING, { error }), {
      phase: "failed",
      text: null,
      problem: { kind: "unreadable", detail: "demasiado grande" },
    });
  }
});

test("visor-markdown:R3.5 el mensaje de error incluye la ruta", () => {
  assert.ok(messages.cannotRead("C:\\docs\\guía.md").includes("C:\\docs\\guía.md"));
});

test("splitPath separa nombre y carpeta en Windows y POSIX", () => {
  const cases = [
    ["C:\\docs\\mi guía.md", "mi guía.md", "C:\\docs"],
    ["C:/docs/a.md", "a.md", "C:/docs"],
    ["C:\\docs/sub\\a.md", "a.md", "C:\\docs/sub"],
    ["C:\\a.md", "a.md", "C:\\"],
    ["\\\\servidor\\recurso\\a.md", "a.md", "\\\\servidor\\recurso"],
    ["/home/ana/a.md", "a.md", "/home/ana"],
    ["/a.md", "a.md", "/"],
    ["/home/ana/con\\barra.md", "con\\barra.md", "/home/ana"],
  ];
  for (const [file, name, folder] of cases) assert.deepEqual(splitPath(file), { name, folder }, file);
});

test("visor-markdown:R4.1 una lectura posterior trae el texto nuevo", () => {
  const before = nextState(LOADING, { text: "a" });
  assert.ok(sameState(before, nextState(before, { text: "a" })));
  const after = nextState(before, { text: "b" });
  assert.deepEqual(after, { phase: "ready", text: "b", problem: null });
  assert.ok(!sameState(before, after));
});

test("visor-markdown:R4.3 un fallo tras haber leído conserva el texto, aunque estuviera vacío", () => {
  for (const text of ["a", ""]) {
    const before = nextState(LOADING, { text });
    assert.deepEqual(nextState(before, { text: null }), { phase: "ready", text, problem: { kind: "missing" } });
    assert.deepEqual(nextState(before, { error: "x" }), { phase: "ready", text, problem: { kind: "unreadable", detail: "x" } });
  }
});

test("visor-markdown:R4.4 una lectura correcta retira el problema", () => {
  const lost = nextState(nextState(LOADING, { text: "a" }), { text: null });
  assert.deepEqual(nextState(lost, { text: "a" }), { phase: "ready", text: "a", problem: null });
  const failed = nextState(LOADING, { text: null });
  assert.deepEqual(nextState(failed, { text: "b" }), { phase: "ready", text: "b", problem: null });
});
