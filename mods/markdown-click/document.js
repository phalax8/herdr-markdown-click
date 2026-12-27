import { readTextFile } from "herdr";
import { LOADING, nextState } from "./core.js";

/** Un fichero de este equipo, solo para leerlo. */
export class MarkdownDocument {
  /**
   * @param {string} file ruta absoluta
   * @param {(cx: any) => void} onChange se llama cuando cambia `state`
   */
  constructor(file, onChange) {
    this.file = file;
    this.onChange = onChange;
    this.state = LOADING;
    this.stopped = false;
  }

  start(cx) {
    cx.spawn(async (cx) => {
      let reading;
      try {
        reading = { text: await readTextFile(this.file) };
      } catch (error) {
        reading = { error };
      }
      if (this.stopped) return;
      this.state = nextState(this.state, reading);
      this.onChange(cx);
    });
  }

  stop() {
    this.stopped = true;
  }
}
