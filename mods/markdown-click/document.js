import { checking, readTextFile, watchFolder, window } from "herdr";
import { LOADING, nextState, sameState, splitPath } from "./core.js";

/** Tiempos en milisegundos. */
const POLL = 10_000; // red de seguridad: herdr-app puede retirar vigilancias inactivas
const FAST_POLL = 2_000; // sin fichero o sin vigilancia
const REARM = 30_000;
const GROUP_WRITES = 250;
const CONFIRM = 150;

/** Un fichero de este equipo, solo para leerlo, que se mantiene al día. */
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
    this.watch = null;
    this.rearmAt = 0;
  }

  start(cx) {
    cx.spawn(async (cx) => {
      while (!this.stopped) {
        // Primero vigilar y después leer: así no se pierde un cambio entre ambos pasos.
        this.arm();
        await this.refresh(cx);
        if (this.stopped || checking()) return;
        await this.nextChange(cx);
      }
    });
  }

  stop() {
    this.stopped = true;
    this.disarm();
  }

  arm() {
    if (this.watch || this.state.problem || Date.now() < this.rearmAt || checking()) return;
    try {
      const pending = watchFolder(splitPath(this.file).folder);
      this.watch = { pending, result: pending.then(() => "changed", () => "failed") };
    } catch {
      this.rearmAt = Date.now() + REARM;
    }
  }

  disarm() {
    this.watch?.pending.cancel();
    this.watch = null;
  }

  /** Espera a un aviso de la carpeta o a que toque sondear. */
  async nextChange(cx) {
    const wait = cx.sleep(this.watch ? POLL : FAST_POLL).then(() => "poll");
    const result = await Promise.race([wait, ...(this.watch ? [this.watch.result] : [])]);
    if (result !== "poll") this.watch = null;
    if (result === "failed") this.rearmAt = Date.now() + REARM;
    if (result === "changed" && !this.stopped) await cx.sleep(GROUP_WRITES);
    while (!this.stopped && window()?.visible === false) await cx.sleep(FAST_POLL);
  }

  async refresh(cx) {
    let next = nextState(this.state, await this.read());
    // Un reemplazo borra y renombra: se confirma antes de avisar de que el fichero no está.
    if (next.problem && this.state.phase === "ready" && !this.state.problem && !this.stopped) {
      await cx.sleep(CONFIRM);
      next = nextState(this.state, await this.read());
    }
    if (this.stopped) return;
    // Sin fichero se sondea; la vigilancia se arma de nuevo cuando vuelve.
    if (next.problem) this.disarm();
    if (sameState(this.state, next)) return;
    this.state = next;
    this.onChange(cx);
  }

  /** @returns {Promise<import("./core.js").Reading>} */
  async read() {
    try {
      return { text: await readTextFile(this.file) };
    } catch (error) {
      return { error };
    }
  }
}
