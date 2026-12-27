import assert from "node:assert/strict";
import { test } from "node:test";
import { isEmpty, withoutImages } from "../mods/markdown-click/core.js";
import { messages } from "../mods/markdown-click/messages.js";

/** Cada caso: [entrada, salida]. */
function check(cases) {
  for (const [input, output] of cases) assert.equal(withoutImages(input), output, JSON.stringify(input));
}

test("visor-markdown:R3.1 las imágenes en línea pasan a ser enlaces con su texto alternativo", () => {
  check([
    ["Ver ![una foto](a.png) aquí", "Ver [una foto](a.png) aquí"],
    ['![a](b.png "Título (1)")', '[a](b.png "Título (1)")'],
    ["![a](<con espacio).png>)", "[a](<con espacio).png>)"],
    ["![a](b_(1).png) y ![c](d)", "[a](b_(1).png) y [c](d)"],
    ["![con **negrita**](a)", "[con **negrita**](a)"],
    ["![un [enlace](x) y ![otra](y)](z)", "[un enlace y otra](z)"],
    ["- ![a](b)\n> ![c](d)\n\n| ![e](f) |\n", "- [a](b)\n> [c](d)\n\n| [e](f) |\n"],
  ]);
});

test("visor-markdown:R3.1 una imagen sin texto alternativo se llama «imagen»", () => {
  check([
    ["![](a.png)", "[imagen](a.png)"],
    ["![ ][r]\n\n[r]: a.png", "[imagen][r]\n\n[r]: a.png"],
  ]);
});

test("visor-markdown:R3.1 las imágenes por referencia pasan a ser enlaces por referencia", () => {
  check([
    ["![a][Mi Ref]\n\n[mi ref]: b.png", "[a][Mi Ref]\n\n[mi ref]: b.png"],
    ["![logo][]\n\n[logo]: b.png", "[logo][logo]\n\n[logo]: b.png"],
    ["![logo]\n\n[logo]: b.png", "[logo][logo]\n\n[logo]: b.png"],
    ["![no definida] y ![a][nada]", "\\![no definida] y \\![a][nada]"],
  ]);
});

test("visor-markdown:R3.1 dentro de un enlace queda solo el texto de la imagen", () => {
  check([
    ["[![build](b.svg)](https://ci)", "[build](https://ci)"],
    ["[![](b.svg)](https://ci)", "[imagen](https://ci)"],
    ["[ver ![a][r]][r]\n\n[r]: x", "[ver a][r]\n\n[r]: x"],
  ]);
});

test("visor-markdown:R3.1 no cambia los bloques de código", () => {
  for (const text of [
    "```md\n![a](b)\n```\n",
    "~~~\n![a](b)\n```\n![a](b)\n~~~\n",
    "````\n```\n![a](b)\n````\n",
    "- uno\n\n  ```\n  ![a](b)\n  ```\n",
    "1. ```\n   ![a](b)\n   ```\n",
    "> ```\n> ![a](b)\n> ```\n",
    "Texto:\n\n    ![a](b)\n    ![c](d)\n",
    "```\r\n![a](b)\r\n```\r\n",
    "```\n![sin cerrar](b)\n",
    "- uno\n```md\n![a](b)\n```\n",
  ]) {
    assert.equal(withoutImages(text), text, JSON.stringify(text));
  }
});

test("visor-markdown:R3.1 cambia las imágenes que siguen a un bloque de código", () => {
  check([
    ["```\nx\n```\n![a](b)", "```\nx\n```\n[a](b)"],
    ["> ```\n> x\n![a](b)", "> ```\n> x\n[a](b)"],
    ["- ```\n  x\n\n![a](b)", "- ```\n  x\n\n[a](b)"],
    ["- uno\n\n    ![a](b)", "- uno\n\n    [a](b)"],
    ["párrafo\n    ![a](b)", "párrafo\n    [a](b)"],
  ]);
});

test("visor-markdown:R3.1 no cambia el código en línea", () => {
  check([
    ["`![a](b)` y ![c](d)", "`![a](b)` y [c](d)"],
    ["`` ` ![a](b) ``", "`` ` ![a](b) ``"],
    ["` sin cerrar ![a](b)", "` sin cerrar [a](b)"],
    ["` suelta\n\n![a](b) `", "` suelta\n\n[a](b) `"],
  ]);
});

test("visor-markdown:R3.1 una imagen incrustada larga también pasa a ser un enlace", () => {
  const data = `data:image/png;base64,${"A".repeat(200000)}`;
  check([
    [`![logo](${data})`, `[logo](${data})`],
    [`![](${data})`, `[imagen](${data})`],
    [`[![logo](${data})](https://a)`, "[logo](https://a)"],
  ]);
});

test("visor-markdown:R3.1 una nota al pie tras un «!» no es una imagen", () => {
  check([["¡Bien![^1]\n\n[^1]: Nota", "¡Bien\\![^1]\n\n[^1]: Nota"]]);
});

test("visor-markdown:R3.1 el código en línea no pasa de un bloque a otro", () => {
  check([
    ["- tecla ` abre\n- ![a](b) y `código`", "- tecla ` abre\n- [a](b) y `código`"],
    ["# Tecla `\n![a](b) `", "# Tecla `\n[a](b) `"],
    ["Tecla `\n---\n![a](b) `", "Tecla `\n---\n[a](b) `"],
    ["> tecla `\n\n> ![a](b) `", "> tecla `\n\n> [a](b) `"],
    ["tecla `\n> ![a](b) `", "tecla `\n> [a](b) `"],
    ["| ` | ![a](b) ` |\n|---|---|\n| ` | ![c](d) ` |\n", "| ` | [a](b) ` |\n|---|---|\n| ` | [c](d) ` |\n"],
    ["x | y\n--- | ---\n` | z\n![a](b) | `", "x | y\n--- | ---\n` | z\n[a](b) | `"],
    ["una `línea\n![a](b)` y otra", "una `línea\n![a](b)` y otra"],
    ["- uno\n```\nx\n```\n![a](b)", "- uno\n```\nx\n```\n[a](b)"],
  ]);
});

test("visor-markdown:R3.1 respeta los escapes y no crea imágenes nuevas", () => {
  check([
    ["\\![a](b)", "\\![a](b)"],
    ["\\\\![a](b)", "\\\\[a](b)"],
    ["¡Hola!![a](b)", "¡Hola\\![a](b)"],
    ["![a](sin cerrar", "\\![a](sin cerrar"],
    ["![sin cerrar", "\\![sin cerrar"],
    ["¡Hola! [a](b)", "¡Hola! [a](b)"],
  ]);
});

test("visor-markdown:R3.1 un texto enorme o muy anidado no bloquea la vista", () => {
  // Tiempo de CPU y no de reloj: no depende de lo ocupado que esté el equipo.
  const started = process.cpuUsage();
  for (const piece of ["![", "[", "![a](", "`", "![a](b)", "!", "|![a](b)", "- ![a](b)\n"]) withoutImages(piece.repeat(Math.floor(2 ** 17 / piece.length)) + "![");
  withoutImages(`${"![a](".repeat(20000)})`);
  withoutImages("![".repeat(20000) + "](x)".repeat(20000));
  const { user, system } = process.cpuUsage(started);
  assert.ok((user + system) / 1000 < 3000);
});

test("visor-markdown:R3.4 un fichero vacío o en blanco tiene su propio mensaje", () => {
  for (const text of ["", " \r\n\t\n", "\uFEFF"]) assert.ok(isEmpty(text));
  assert.ok(!isEmpty("a"));
  assert.equal(messages.empty, "El fichero no tiene contenido.");
});
