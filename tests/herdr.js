// "herdr", "gpui-kit" y "gpui-base" solo existen dentro de herdr-app: aquí se simula lo que usa el mod.
import { registerHooks } from "node:module";

const noExec = async (command) => { throw new Error(`exec sin simular: ${command}`); };

/** Lo que el mod ha pedido (`calls`) y lo que recibe al leer (`read`). */
export const herdr = (globalThis.herdrStub = {
  calls: [],
  editors: [],
  read: async () => "# Hola",
  /** Lo que hace `exec(command, args, options)`. */
  exec: noExec,
  /** Vigilancias pedidas: `change()` avisa y `fail()` las hace fallar. */
  watches: [],
  watchError: null,
  visible: true,
  checking: false,
  platform: "linux",
  wsl: undefined,
  props: {},
  spaces: [],
  panes: [],
  focused: null,
  reset() {
    Object.assign(this, { watches: [], watchError: null, visible: true, checking: false, platform: "linux", wsl: undefined, props: {}, spaces: [], panes: [], focused: null });
    this.calls = [];
    this.editors = [];
    this.read = async () => "# Hola";
    this.exec = noExec;
  },
});

/** Un `cx` con reloj propio: `advance(ms)` deja pasar el tiempo sin esperar de verdad. */
export function fakeContext() {
  let sleepers = [];
  const settle = async () => {
    for (let i = 0; i < 5; i += 1) await new Promise((done) => setImmediate(done));
  };
  const cx = {
    focus_handle: () => ({ focus() {} }),
    stop_propagation() {},
    now: 0,
    notified: 0,
    notify: () => { cx.notified += 1; },
    spawn: (run) => { cx.task = run(cx); },
    sleep: (ms) => new Promise((wake) => sleepers.push({ at: cx.now + ms, wake })),
    settle,
    async advance(ms) {
      const end = cx.now + ms;
      await settle();
      for (;;) {
        const due = sleepers.filter(({ at }) => at <= end).sort((a, b) => a.at - b.at)[0];
        if (!due) break;
        sleepers = sleepers.filter((sleeper) => sleeper !== due);
        cx.now = due.at;
        due.wake();
        await settle();
      }
      cx.now = end;
    },
  };
  return cx;
}

globalThis.watchStub = (folder) => {
  if (herdr.watchError) return Object.assign(Promise.reject(herdr.watchError), { cancel() {} });
  const { promise, resolve, reject } = Promise.withResolvers();
  const watch = { folder, cancelled: false, change: () => resolve([folder]), fail: () => reject(new Error("vigilancia")) };
  herdr.watches.push(watch);
  return Object.assign(promise, { cancel: () => { watch.cancelled = true; resolve([]); } });
};

/** Un elemento guarda cada llamada encadenada y sus hijos. */
globalThis.elementStub = (kind, ...args) => {
  const element = { kind, args, props: {}, nodes: [] };
  return new Proxy(element, {
    get: (target, name, self) =>
      name in target
        ? target[name]
        : (...values) => {
            if (name === "child") target.nodes.push(values[0]);
            else if (name === "children") target.nodes.push(...values[0]);
            else if (name === "when") { if (values[0]) values[1](self); }
            else target.props[name] = values.length > 1 ? values : values[0];
            return self;
          },
  });
};

/** Un estado de la interfaz que se puede liberar. */
globalThis.retainedStub = (state) => Object.assign(state, { released: false, release() { this.released = true; return true; } });

/** El elemento y todos los que contiene. */
export const all = (element) =>
  typeof element === "object" ? [element, ...element.nodes.flatMap(all)] : [];
/** Todos los textos que contiene. */
export const texts = (element) =>
  typeof element === "object" ? element.nodes.flatMap(texts) : [String(element)];

const modules = {
  herdr: `
    const stub = globalThis.herdrStub;
    export const run = (name, args) => { stub.calls.push([name, args]); };
    export const notify = (toast) => { stub.calls.push(["notify", toast]); };
    export const readTextFile = (path) => stub.read(path);
    export const exec = (command, args, options) => stub.exec(command, args, options);
    export const watchFolder = (folder) => globalThis.watchStub(folder);
    export const closeOverlay = (id) => { stub.calls.push(["closeOverlay", id]); };
    export const props = () => stub.props;
    export const spaces = () => stub.spaces;
    export const panes = () => stub.panes;
    export const focused = () => stub.focused;
    export const checking = () => stub.checking;
    export const window = () => ({ visible: stub.visible, platform: stub.platform });
    export const theme = () => new Proxy({}, { get: (_, name) => "color:" + name });
    export const settings = () => ({ font_family: "Mono", font_size: 13, wsl: stub.wsl });
  `,
  "gpui-kit": `
    export const div = () => globalThis.elementStub("div");
    export class View {}
  `,
  "gpui-base": `
    export const h_flex = () => globalThis.elementStub("h_flex");
    export const v_flex = () => globalThis.elementStub("v_flex");
    export const TextView = { markdown: (id, text) => globalThis.elementStub("markdown", id, text) };
    export const Editor = { new: (state) => globalThis.elementStub("editor", state) };
    export const Input = { new: (state) => globalThis.elementStub("input", state) };
    export const InputState = { new: () => {
      const handlers = {};
      return globalThis.retainedStub({
        text: "", focus() {}, value() { return this.text; }, set_value(text) { this.text = text; },
        on(event, handler) { handlers[event] = handler; }, emit(event, cx) { handlers[event]({}, cx); },
      });
    } };
    export const Scrollbar = { vertical: (id) => globalThis.elementStub("scrollbar", id) };
    // Dibuja todas las filas; en la aplicación solo se piden las visibles.
    export const v_virtual_list = (id, count, size, key, draw) =>
      globalThis.elementStub("list", id).children(draw({ start: 0, end: count }));
    export const VirtualListScrollHandle = { new: () => globalThis.retainedStub({
      requests: [], offset: () => ({ x: 0, y: 0 }), viewport_size: () => ({ width: 600, height: 280 }),
      scroll_to_item(...request) { this.requests.push(request); },
    }) };
    export const EditorState = { new: (options) => {
      const state = { options, value: options.value, set_value(text) { this.value = text; }, released: false, release() { this.released = true; return true; } };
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
