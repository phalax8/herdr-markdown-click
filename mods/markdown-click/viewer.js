import { div } from "gpui-kit";
import { h_flex, v_flex, Editor, EditorState, TextView } from "gpui-base";
import { settings, theme } from "herdr";
import { isEmpty, splitPath, withoutImages } from "./core.js";
import { MarkdownDocument } from "./document.js";
import { messages } from "./messages.js";

/** El panel que muestra un fichero Markdown. */
export class Viewer {
  constructor(file) {
    this.file = file;
    this.name = splitPath(file).name;
    /** @type {"rendered" | "source"} */
    this.mode = "rendered";
    this.editor = null;
    this.document = new MarkdownDocument(file, (cx) => {
      this.prepareEditor();
      cx.notify();
    });
  }

  /** El texto sin imágenes; se calcula una vez por contenido, no en cada `render`. */
  markdown(text) {
    if (this.rendered?.text !== text) this.rendered = { text, markdown: withoutImages(text) };
    return this.rendered.markdown;
  }

  init(cx) {
    this.document.start(cx);
  }

  close() {
    this.document.stop();
    this.editor?.release();
    this.editor = null;
  }

  toggle(cx) {
    this.mode = this.mode === "rendered" ? "source" : "rendered";
    this.prepareEditor();
    cx.notify();
  }

  /** El editor solo se puede tocar fuera de `render`, y no hace falta hasta ver el código fuente. */
  prepareEditor() {
    const { text } = this.document.state;
    if (this.editor && this.editorText !== text) this.editor.set_value(text);
    this.editorText = text;
    if (this.editor || this.mode !== "source" || text === null) return;
    // "txt" y no "markdown": el texto se ve literal, sin negritas ni cursivas.
    this.editor = EditorState.new({ language: "txt", value: text, readonly: true, soft_wrap: true, folding: false });
  }

  header(colors) {
    return h_flex()
      .flex_none()
      .items_center()
      .gap(8)
      .px(12)
      .py(6)
      .border_b(1)
      .border_color(colors.border)
      .bg(colors.surface)
      .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().child(this.name))
      .child(
        div()
          .id("toggle-mode")
          .flex_none()
          .px(8)
          .py(2)
          .rounded(5)
          .text_size(12)
          .text_color(colors.muted)
          .cursor_pointer()
          .hover((style) => style.bg(colors.hover).text_color(colors.foreground))
          .on_click((_event, cx) => this.toggle(cx))
          .child(this.mode === "rendered" ? messages.viewSource : messages.viewRendered),
      );
  }

  notice(colors) {
    return div()
      .flex_none()
      .px(12)
      .py(6)
      .border_b(1)
      .border_color(colors.border)
      .text_size(12)
      .text_color(colors.blocked)
      .child(messages.unavailable);
  }

  body(colors) {
    const { phase, text, problem } = this.document.state;
    if (phase === "loading") return div().p(16).text_color(colors.muted).child(messages.loading);
    if (phase === "failed") {
      return v_flex()
        .p(16)
        .gap(6)
        .child(div().text_color(colors.blocked).child(messages.cannotRead(this.file)))
        .child(div().text_color(colors.muted).child(problem.kind === "missing" ? messages.missing : problem.detail));
    }
    if (this.mode === "source" && this.editor && text !== "") {
      const { font_family, font_size } = settings();
      return Editor.new(this.editor).size_full().font_family(font_family).text_size(font_size).text_color(colors.foreground);
    }
    if (isEmpty(text)) return div().p(16).text_color(colors.muted).child(messages.empty);
    return div()
      .size_full()
      .p(16)
      .child(TextView.markdown("markdown", this.markdown(text)).raw_html(false).selectable(true).scrollable(true));
  }

  render() {
    const colors = theme();
    const { phase, problem } = this.document.state;
    return v_flex()
      .size_full()
      .bg(colors.background)
      .text_color(colors.foreground)
      .text_size(13)
      .child(this.header(colors))
      .children(phase === "ready" && problem ? [this.notice(colors)] : [])
      .child(div().flex_1().min_h(0).w_full().child(this.body(colors)));
  }
}
