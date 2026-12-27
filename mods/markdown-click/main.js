// Visor de Markdown de solo lectura. Props: { file } con la ruta absoluta.
import { View, div } from "gpui-kit";
import { props, theme } from "herdr";
import { messages } from "./messages.js";
import { Viewer } from "./viewer.js";

export default class Markdown extends View {
  init(_props, cx) {
    // Las props del panel llegan por props(), no por el argumento de init.
    const file = props()?.file;
    this.content = file ? new Viewer(file) : null;
    this.content?.init(cx);
  }

  async close() {
    this.content?.close();
  }

  render() {
    if (this.content) return this.content.render();
    // Provisional: aquí irá el selector de ficheros (T7).
    const colors = theme();
    return div().size_full().p(16).bg(colors.background).text_color(colors.muted).child(messages.noFile);
  }
}
