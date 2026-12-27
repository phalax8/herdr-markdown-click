import { div } from "gpui-kit";
import { h_flex, v_flex, Input, InputState, Scrollbar, v_virtual_list, VirtualListScrollHandle } from "gpui-base";
import { checking, closeOverlay, focused, panes, props, spaces, theme } from "herdr";
import { filterFiles, moveSelection, spaceFolder, splitPath } from "./core.js";
import { listMarkdown } from "./listing.js";
import { messages } from "./messages.js";
import { openViewer } from "./open.js";

const ROW = 28;

/** La superposición que lista los `.md` del space activo y abre el elegido. */
export class Picker {
  constructor() {
    /** @type {"loading" | "ready" | "failed"} */
    this.phase = "loading";
    this.message = "";
    this.detail = "";
    this.partial = false;
    /** @type {import("./core.js").MarkdownFile[]} */
    this.files = [];
    this.shown = this.files;
    this.selected = 0;
    this.closed = false;
  }

  init(cx) {
    // Se guardan al abrir: el listado tarda y el foco puede cambiar mientras tanto.
    const space = spaces().find(({ active }) => active) ?? null;
    this.space = space?.id ?? null;
    this.pane = focused()?.pane ?? null;
    this.input = InputState.new({ placeholder: messages.filter });
    this.input.on("change", (_event, cx) => this.filter(cx));
    this.input.on("submit", () => this.open(this.shown[this.selected]));
    this.scroll = VirtualListScrollHandle.new();
    this.focus = cx.focus_handle();
    if (!space) return this.fail(messages.noSpace);
    if (space.machine !== null) return this.fail(messages.remoteSpace);
    this.folder = spaceFolder(space, panes());
    if (!this.folder) return this.fail(messages.cannotReadFolder, messages.unknownFolder);
    this.input.focus();
    if (checking()) return;
    cx.spawn(async (cx) => {
      try {
        const { files, partial } = await listMarkdown(this.folder);
        if (this.closed) return;
        Object.assign(this, { phase: "ready", files, partial });
        this.filter(cx);
      } catch (error) {
        if (this.closed) return;
        this.fail(messages.cannotReadFolder, error instanceof Error ? error.message : String(error));
        cx.notify();
      }
    });
  }

  /** Con un error no hay nada que filtrar: el foco pasa a la superposición, para que Esc la cierre. */
  fail(message, detail = "") {
    Object.assign(this, { phase: "failed", message, detail });
    this.focus.focus();
  }

  close() {
    this.closed = true;
    this.input.release();
    this.scroll.release();
  }

  dismiss() {
    const { overlay } = props() ?? {};
    if (overlay) closeOverlay(overlay);
  }

  filter(cx) {
    this.shown = filterFiles(this.files, this.input.value());
    this.selected = 0;
    if (this.shown.length) this.scroll.scroll_to_item(0);
    cx.notify();
  }

  move(step, cx) {
    if (!this.shown.length) return;
    this.selected = moveSelection(this.selected, step, this.shown.length);
    const top = this.selected * ROW;
    const start = this.scroll.offset().y;
    const visible = top >= start && top + ROW <= start + this.scroll.viewport_size().height;
    if (!visible) this.scroll.scroll_to_item(this.selected, "center");
    cx.notify();
  }

  open(file) {
    if (!file || this.closed) return;
    // El panel puede haberse cerrado mientras se elegía.
    const pane = panes().some(({ pane }) => pane === this.pane) ? this.pane : null;
    this.dismiss();
    openViewer({ file: file.path, pane, space: this.space });
  }

  onKey(event, cx) {
    if (event.key === "escape") this.dismiss();
    else if (event.key === "down") this.move(1, cx);
    else if (event.key === "up") this.move(-1, cx);
    else return;
    cx.stop_propagation();
  }

  row(file, on, colors) {
    const { name, folder } = splitPath(file.relative);
    return h_flex()
      .h(ROW)
      .w_full()
      .px(10)
      .gap(8)
      .items_center()
      .rounded(6)
      .cursor_pointer()
      .when(on, (row) => row.bg(colors.hover))
      .hover((style) => style.bg(colors.hover))
      .child(div().flex_none().max_w(360).truncate().text_color(colors.foreground).child(name))
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(colors.muted).child(folder));
  }

  body(colors) {
    const note = (text) => div().px(10).py(6).text_color(colors.muted).child(text);
    if (this.phase === "loading") return note(messages.searching);
    if (this.phase === "failed") {
      return v_flex()
        .gap(6)
        .child(div().text_color(colors.blocked).child(this.message))
        .children(this.detail ? [div().text_color(colors.muted).child(this.detail)] : []);
    }
    if (!this.files.length) return note(messages.noMarkdown(this.folder));
    if (!this.shown.length) return note(messages.noMatches);
    const list = v_virtual_list(
      "files",
      this.shown.length,
      ROW,
      (index) => this.shown[index].path,
      ({ start, end }) => this.shown.slice(start, end).map((file, index) => this.row(file, start + index === this.selected, colors)),
    )
      .size_full()
      .track_scroll(this.scroll)
      .on_item_click((path) => this.open(this.shown.find((file) => file.path === path)));
    return div().relative().size_full().child(list).child(Scrollbar.vertical("files").absolute().inset_0());
  }

  render() {
    const colors = theme();
    const failed = this.phase === "failed";
    return v_flex()
      .id("picker")
      .track_focus(this.focus)
      .on_key_down((event, cx) => this.onKey(event, cx))
      .size_full()
      .p(14)
      .gap(10)
      .bg(colors.popover)
      .text_color(colors.foreground)
      .text_size(13)
      .child(div().flex_none().text_size(15).font_semibold().child(messages.pickTitle))
      .children(failed ? [] : [this.search(colors)])
      .children(this.partial ? [div().flex_none().text_size(12).text_color(colors.blocked).child(messages.partial)] : [])
      .child(div().flex_1().min_h(0).w_full().child(this.body(colors)));
  }

  search(colors) {
    return h_flex()
      .h(34)
      .flex_none()
      .px(10)
      .items_center()
      .rounded(8)
      .border_1()
      .border_color(colors.accent)
      .bg(colors.background)
      .child(Input.new(this.input).flex_1().h_full().text_size(13).text_color(colors.foreground));
  }
}
