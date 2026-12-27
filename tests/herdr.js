// "herdr", "gpui-kit" y "gpui-base" solo existen dentro de herdr-app: aquí se simula lo que usa el mod.
import { registerHooks } from "node:module";

/** Lo que el mod ha pedido (`calls`) y lo que recibe al leer (`read`). */
export const herdr = (globalThis.herdrStub = {
  calls: [],
  editors: [],
  read: async () => "# Hola",
  reset() {
    this.calls = [];
    this.editors = [];
    this.read = async () => "# Hola";
  },
});

/** Un elemento guarda cada llamada encadenada y sus hijos. */
globalThis.elementStub = (kind, ...args) => {
  const element = { kind, args, props: {}, children: [] };
  return new Proxy(element, {
    get: (target, name, self) =>
      name in target
        ? target[name]
        : (...values) => {
            if (name === "child") target.children.push(values[0]);
            else target.props[name] = values.length > 1 ? values : values[0];
            return self;
          },
  });
};

/** El elemento y todos los que contiene. */
export const all = (element) =>
  typeof element === "object" ? [element, ...element.children.flatMap(all)] : [];
/** Todos los textos que contiene. */
export const texts = (element) =>
  typeof element === "object" ? element.children.flatMap(texts) : [String(element)];

const modules = {
  herdr: `
    const stub = globalThis.herdrStub;
    export const run = (name, args) => { stub.calls.push([name, args]); };
    export const notify = (toast) => { stub.calls.push(["notify", toast]); };
    export const readTextFile = (path) => stub.read(path);
    export const theme = () => new Proxy({}, { get: (_, name) => "color:" + name });
    export const settings = () => ({ font_family: "Mono", font_size: 13 });
  `,
  "gpui-kit": `export const div = () => globalThis.elementStub("div");`,
  "gpui-base": `
    export const h_flex = () => globalThis.elementStub("h_flex");
    export const v_flex = () => globalThis.elementStub("v_flex");
    export const TextView = { markdown: (id, text) => globalThis.elementStub("markdown", id, text) };
    export const Editor = { new: (state) => globalThis.elementStub("editor", state) };
    export const EditorState = { new: (options) => {
      const state = { options, released: false, release() { this.released = true; return true; } };
      globalThis.herdrStub.editors.push(state);
      return state;
    } };
  `,
};
registerHooks({
  resolve: (specifier, context, next) =>
    specifier in modules
      ? { url: `data:text/javascript,${encodeURIComponent(modules[specifier])}`, shortCircuit: true }
      : next(specifier, context),
});
