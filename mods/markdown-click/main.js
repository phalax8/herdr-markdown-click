// Visor de Markdown de solo lectura. Props: { file } con la ruta absoluta; sin ella, el selector.
import { View } from "gpui-kit";
import { props } from "herdr";
import { Picker } from "./picker.js";
import { Viewer } from "./viewer.js";

export default class Markdown extends View {
  init(_props, cx) {
    // Las props del panel llegan por props(), no por el argumento de init.
    const file = props()?.file;
    this.content = file ? new Viewer(file) : new Picker();
    this.content.init(cx);
  }

  async close() {
    this.content.close();
  }

  render() {
    return this.content.render();
  }
}
