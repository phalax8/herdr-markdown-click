import { div } from "gpui-kit";
import { h_flex, v_flex, TextView } from "gpui-base";
import { theme } from "herdr";
import { isEmpty, splitPath, withoutImages } from "./core.js";
import { MarkdownDocument } from "./document.js";
import { messages } from "./messages.js";

/** El panel que muestra un fichero Markdown. */
export class Viewer {
  constructor(file) {
    this.file = file;
    this.name = splitPath(file).name;
    this.document = new MarkdownDocument(file, (cx) => cx.notify());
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
  }

  header(colors) {
    return h_flex()
      .flex_none()
      .px(12)
      .py(6)
      .border_b(1)
      .border_color(colors.border)
      .bg(colors.surface)
      .child(div().truncate().text_size(12).font_semibold().child(this.name));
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
    if (isEmpty(text)) return div().p(16).text_color(colors.muted).child(messages.empty);
    return div()
      .size_full()
      .p(16)
      .child(TextView.markdown("markdown", this.markdown(text)).raw_html(false).selectable(true).scrollable(true));
  }

  render() {
    const colors = theme();
    return v_flex()
      .size_full()
      .bg(colors.background)
      .text_color(colors.foreground)
      .text_size(13)
      .child(this.header(colors))
      .child(div().flex_1().min_h(0).w_full().child(this.body(colors)));
  }
}
