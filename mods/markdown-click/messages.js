// Textos de la interfaz.
export const messages = {
  loading: "Cargando…",
  cannotRead: (/** @type {string} */ file) => `No se puede leer ${file}`,
  notFound: (/** @type {string} */ file) => `No existe el fichero: ${file}`,
  viewSource: "Ver código fuente",
  viewRendered: "Ver renderizado",
  empty: "El fichero no tiene contenido.",
  image: "imagen",
  missing: "El fichero no existe.",
  unavailable: "El fichero ya no está disponible. Se muestra el último contenido leído.",
  gitFailed: (/** @type {string} */ detail) => `Git no ha podido listar los ficheros: ${detail}`,
  exitCode: (/** @type {number} */ code) => `ha terminado con el código ${code}.`,
  cutOutput: "la lista es demasiado grande y ha llegado cortada.",
  unversioned: "La carpeta no es un repositorio git.",
  noFile: "No se ha indicado ningún fichero.",
};
