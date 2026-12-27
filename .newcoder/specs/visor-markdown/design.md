---
status: approved
approved_by: Jose Manuel Aceituno
approved_at: 2026-12-27
approved_with: claude-code
spec: visor-markdown
owners: [Jose Manuel Aceituno]
---

# Diseño: visor-markdown

## Contexto

El repositorio no tiene código todavía. Esta spec crea el primer mod, `markdown-click`: un visor de solo lectura que se abre al hacer clic en una ruta `.md` de la terminal o desde la paleta de comandos.

Lo que condiciona el diseño, según `~/.config/herdr-app/AGENTS.md`, `herdr.d.ts`, `gpui-kit.d.ts` y los mods de serie:

- **Enlaces.** `mod.json` declara reglas `link_handlers` y `link.js` exporta `handleLink(click)`. El clic en un enlace es Ctrl+clic (Cmd+clic en macOS). `link.path` es `null` si la ruta es remota, no se resuelve o no es UTF-8.
- **Disposición.** herdr-app solo añade los manejadores de enlaces automáticamente a las disposiciones personales. La disposición activa en este equipo es `main`, que es de serie, así que hay que duplicarla.
- **Paneles.** `pane.split {direction, pane, mod, props}` abre un mod al lado de una terminal. Sus `props` se guardan con la pestaña, por lo que el visor reaparece al reiniciar.
- **Paleta.** Una entrada puede ejecutar `mod.open {name}`, que abre el mod como superposición sin `props` propias.
- **Ficheros.** `readTextFile` lee UTF-8 de hasta 1 MiB, devuelve `null` si el fichero no existe y rechaza en los demás fallos. `watchFolder` vigila carpetas de este equipo, no ficheros sueltos.
- **Comprobación.** `herdr-app check` carga el mod sin `props` y no prueba los estados asíncronos. `init()` se ejecuta de verdad durante la comprobación.

**Carpeta del space activo.** En este diseño es la carpeta actual de su primera terminal o, si no hay ninguna, `space.folder`. Es la misma regla que usan los mods de serie `sheet-side` y `worktree`.

## Arquitectura

Un único mod con dos puntos de entrada: `link.js` para los clics y `main.js` para las vistas. `main.js` elige la vista según las `props`: con `file` muestra el visor y sin `file` muestra el selector. La lógica sin dependencias de herdr-app va en módulos puros que se prueban con Node.

```mermaid
flowchart LR
  T[Ctrl+clic en la terminal] --> L[link.js]
  P[Paleta: mod.open] --> M[main.js]
  L -->|"pane.split, props.file"| M
  L -->|no existe| N[notify]
  M -->|sin file| K[picker.js]
  M -->|con file| V[viewer.js]
  K --> S[listing.js]
  S --> G[git / PowerShell / find]
  K -->|"pane.split, props.file"| M
  V --> D[document.js]
  D --> R[readTextFile]
  D --> W[watchFolder]
```

**Apertura desde la terminal**

1. La regla `(?i)\.md$` filtra los enlaces. Los demás no llegan al mod.
2. Si `source.machine` no es `null`, `handleLink` devuelve `"pass"` y no abre nada.
3. Si `link.path` es `null`, o `readTextFile` devuelve `null`, muestra un error con la ruta y devuelve `"handled"`.
4. En otro caso ejecuta `pane.split` a la derecha de `source.pane`. Si la lectura rechaza (permisos, tamaño, codificación), abre el panel igualmente y el visor muestra el error.
5. Si `source.pane` es `null` (terminal en una ventana o en un bloque de la disposición), abre una pestaña con `tab.new {mod, props}`, porque no hay panel que dividir.

**Apertura desde la paleta**

1. El selector guarda al iniciarse el space activo y el panel enfocado.
2. Comprueba que haya space, que sea local y que tenga carpeta. Si no, muestra la causa.
3. Lista los ficheros y permite filtrarlos con el teclado o el ratón.
4. Al elegir uno, cierra la superposición y abre el visor a la derecha del panel guardado, o en una pestaña nueva si no lo hay.

**Actualización del visor**

1. Arma `watchFolder` sobre la carpeta del fichero y después lo lee, para no perder cambios entre ambos pasos.
2. Espera a un aviso de la carpeta o a que pasen 10 s, lo que ocurra antes. Tras un aviso espera 250 ms para agrupar escrituras.
3. Vuelve a leer y solo redibuja si cambia el texto o el estado.
4. Si el fichero no está disponible o la vigilancia falla, sondea cada 2 s. Con la vigilancia fallida, intenta rearmarla cada 30 s.
5. No sondea con la ventana oculta (`window()?.visible === false`) y se detiene al cerrar el panel.

## Componentes

| Componente | Responsabilidad | Ubicación |
|---|---|---|
| Manifiesto | `place: "none"`, tamaño de la superposición, entrada de la paleta y regla de enlaces | `mods/markdown-click/mod.json` |
| Manejador de enlaces | Decide si abre el visor, avisa de rutas inexistentes o deja pasar el clic | `mods/markdown-click/link.js` |
| Vista raíz | Clase `View` exportada. Elige visor o selector y les delega `init`, `render` y `close` | `mods/markdown-click/main.js` |
| Selector | Lista filtrable, navegación con teclado, mensajes de vacío y de error, apertura del elegido | `mods/markdown-click/picker.js` |
| Listado | Detecta git y obtiene los `.md` de la carpeta con git, PowerShell o `find` | `mods/markdown-click/listing.js` |
| Visor | Cabecera con nombre y botón, vista renderizada, código fuente, carga, vacío, error y aviso | `mods/markdown-click/viewer.js` |
| Documento | Lectura, vigilancia, sondeo y cancelación | `mods/markdown-click/document.js` |
| Apertura | Función común que abre el visor con `pane.split` o `tab.new` | `mods/markdown-click/open.js` |
| Lógica pura | Rutas, interpretación de salidas, filtro y transiciones de estado. No importa `herdr` ni `gpui-kit` | `mods/markdown-click/core.js` |
| Textos | Mensajes de la interfaz en español | `mods/markdown-click/messages.js` |
| Pruebas | Pruebas de `core.js` con `node --test`, sin dependencias | `tests/core.test.js` |
| Paquete | `private` y `type: "module"`, con el script `test` | `package.json` |
| Guía | Instalación, disposición, uso y límites | `README.md` |

## Modelos de datos

No hay base de datos ni ficheros propios. Todo el estado vive en memoria. herdr-app guarda las `props` del panel con su pestaña.

**`props` del mod**

| Campo | Tipo | Uso |
|---|---|---|
| `file` | `string` opcional | Ruta absoluta. Si está, se muestra el visor |
| `overlay` | `string` opcional | Identificador que pone herdr-app cuando el mod es una superposición |

**Estado del documento**

```ts
type DocumentState = {
  phase: "loading" | "ready" | "failed"; // failed: nunca se ha podido leer
  text: string | null;                   // último contenido leído
  problem: null | { kind: "missing" | "unreadable"; detail?: string };
};
```

| Situación | Resultado |
|---|---|
| Primera lectura correcta | `ready`, sin `problem` |
| Primera lectura fallida | `failed`, con `problem` |
| Fallo tras haber leído | Sigue en `ready`, conserva `text` y añade `problem` |
| Lectura correcta posterior | `ready`, texto nuevo y `problem` a `null` |

Un `null` tras haber leído el fichero se confirma con una segunda lectura a los 150 ms. Así, un reemplazo por borrado y renombrado no hace parpadear el aviso.

**Estado del visor:** `mode: "rendered" | "source"`, independiente del documento. Empieza siempre en `rendered`.

**Resultado del listado**

```ts
type Listing = {
  files: { path: string; relative: string }[]; // path absoluta, orden por relative
  partial: boolean;                            // alguna subcarpeta no se pudo leer
};
```

## Interfaces

**`mod.json`**

```json
{
  "place": "none",
  "title": "Markdown",
  "overlay": { "kind": "dialog", "width": 640, "height": 0.7 },
  "palette": [{
    "title": "Abrir fichero Markdown",
    "command": "mod.open",
    "args": { "name": "markdown-click" },
    "group": "Markdown",
    "words": "md documentación leer visor"
  }],
  "link_handlers": [{ "kind": "file", "pattern": "(?i)\\.md$" }]
}
```

**Módulos**

| Función | Contrato |
|---|---|
| `handleLink(click)` | Devuelve `"handled"` o `"pass"` |
| `openViewer({ file, pane, space })` | Divide `pane` a la derecha. Sin `pane`, abre una pestaña en `space` |
| `listMarkdown(folder)` | Devuelve `Listing` o rechaza con una causa legible |
| `new MarkdownDocument(file, onChange)` | `start(cx)` inicia el ciclo, `state` da el estado y `stop()` cancela la vigilancia |
| `spaceFolder(space, panes)` | Carpeta actual del space o `null` |
| `nextState(state, reading)` | Transición pura del documento |

**Órdenes de listado** (solo lectura, con `cwd` en la carpeta)

- Detección: `git rev-parse --is-inside-work-tree`.
- Seguidos: `git ls-files -z --cached --recurse-submodules -- ":(icase)*.md"`.
- Nuevos no ignorados: `git ls-files -z --others --exclude-standard -- ":(icase)*.md"`.
- Borrados del disco, que se restan: `git ls-files -z --deleted -- ":(icase)*.md"`.
- Todas las órdenes git llevan `--no-optional-locks -c core.fsmonitor=false`.
- Sin git en Windows: PowerShell recorre las carpetas sin seguir enlaces, filtra por extensión exacta y emite JSON en UTF-8. La ruta se escapa como en el mod `files`.
- Sin git en Linux, macOS o WSL: `find` sin seguir enlaces, con `-iname '*.md'` y `-print0`. La ruta se pasa como argumento.

Si git falla y su error menciona `safe.directory`, se muestra la causa y no se lista nada: en ese caso no se puede saber qué ficheros ignora. Si git no está instalado o responde que no es un repositorio, la carpeta se trata como no versionada. Con cualquier otro fallo, se muestra la causa y no se lista nada.

**Interfaz del visor**

- La cabecera muestra el nombre del fichero y un botón: «Ver código fuente» o «Ver renderizado».
- La vista renderizada usa `TextView.markdown(id, withoutImages(texto)).raw_html(false).selectable(true).scrollable(true)`.
- `withoutImages`, en `core.js`, convierte cada imagen en un enlace con su texto alternativo, sin tocar los bloques ni los fragmentos de código. El HTML se ve como texto literal. El código fuente muestra siempre el texto original.
- El código fuente usa `EditorState` con `readonly: true`, `language: "txt"` y ajuste de línea. Se crea la primera vez que se necesita y se actualiza con `set_value`.
- Los colores salen de `theme()` en cada `render`. La fuente del código sale de `settings()`.

**Mensajes**

| Caso | Dónde | Texto |
|---|---|---|
| Ruta inexistente | Notificación | «No existe el fichero: {ruta}» |
| Fallo al abrir | Panel | «No se puede leer {ruta}», con el detalle |
| Eliminado o ilegible después | Aviso sobre el último contenido | «El fichero ya no está disponible. Se muestra el último contenido leído.» |
| Fichero vacío | Panel | «El fichero no tiene contenido.» |
| Sin space activo | Selector | «No hay ningún space activo.» |
| Space remoto | Selector | «Solo se pueden ver ficheros de este equipo.» |
| Carpeta ilegible o desconocida | Selector | «No se puede leer la carpeta del space», con la causa |
| Sin resultados | Selector | «No hay ficheros .md en {carpeta}.» |

**Teclado del selector:** escribir filtra, arriba y abajo mueven la selección, Intro abre y Esc cierra.

## Infraestructura

No hay servidor, servicios externos, compilación ni dependencias de npm. El mod no usa la red por sí mismo. El único requisito opcional es `git`.

**Instalación**

1. Copiar `mods/markdown-click/` a `~/.config/herdr-app/mods/markdown-click/`. herdr-app recarga el mod al guardar.
2. Si la disposición activa es de serie, duplicarla: `herdr-app do layout.clone '{"name":"main","as":"main-markdown"}'`. La orden también cambia a la copia.
3. Comprobar que la raíz de `layouts/main-markdown.json` incluye `"link_handlers": ["markdown-click"]`. Si no está, añadirlo.

El paso 2 lo hace la persona, porque cambia su configuración. La paleta funciona sin ese paso.

**Comprobaciones**

- `node --test` para `core.js`.
- `herdr-app check mods/markdown-click` tras cada cambio. Comprueba las reglas, que `link.js` exporta `handleLink` y el estado inicial del selector.
- Prueba manual del visor en la aplicación, con `herdr-app status` y `herdr-app shot`. `check` no llega al visor porque no pasa `props`.

El mod consulta `checking()` antes de ejecutar programas o iniciar la vigilancia.

## Decisiones

**D1. Un solo mod para el visor y el selector.**
Alternativa descartada: dos mods. Obligaría a instalar y versionar dos carpetas que solo tienen sentido juntas.

**D2. Lista propia en una superposición.**
Alternativa descartada: `pickFiles()`, el selector del sistema. Permite salir de la carpeta del space y no aplica las reglas de git, así que incumple R2.4 y R2.7.

**D3. Listar con git y, si no es un repositorio, con PowerShell o `find`.**
Alternativa descartada: recorrer con `fs/promises`. Solo lee dentro de la carpeta personal y obligaría a interpretar `.gitignore` a mano.

**D4. La carpeta del space es la actual de su primera terminal.**
Alternativa descartada: usar siempre `space.folder`. Es donde se creó el space y puede no coincidir con lo que muestra la barra lateral.

**D5. Vigilar la carpeta y releer el fichero en cada aviso.**
Alternativas descartadas:
- Sondear siempre: lee sin parar aunque nada cambie.
- Filtrar los avisos por ruta: depende de cómo escriba cada sistema las mayúsculas y separadores, y puede perder cambios.

El sondeo de 10 s queda como red de seguridad, porque herdr-app puede retirar vigilancias inactivas.

**D6. Conservar el último contenido bajo el aviso cuando el fichero desaparece.**
Alternativa descartada: sustituirlo por un error. La persona perdería lo que estaba leyendo.

**D7. Código fuente en `EditorState` de solo lectura y como texto plano.**
Alternativas descartadas:
- `language: "markdown"`: pone títulos en negrita y énfasis en cursiva, y R5.4 pide no interpretar la sintaxis.
- `TextareaState`: no ofrece modo de solo lectura.

**D8. Devolver `"pass"` en terminales remotas.**
Alternativa descartada: devolver `"handled"` con un mensaje. R1.6 solo pide no abrir el visor, y así otro mod puede atender el enlace.

**D9. Abrir un panel nuevo en cada apertura.**
Alternativa descartada: reutilizar el panel que ya muestra el fichero. `panes()` no expone las `props`, así que habría que mantener un registro compartido que ningún requisito pide.

**D10. Usar `readTextFile` y aceptar su límite de 1 MiB.**
Alternativa descartada: leer con un programa externo, que llega a 8 MiB. Añade una orden por sistema y un proceso en cada actualización para un caso poco habitual.

**D11. No cargar imágenes ni interpretar HTML en la vista renderizada.**
Alternativa descartada: dibujarlos. No se ha podido confirmar si `TextView` descarga imágenes remotas; si lo hace, abrir un fichero ajeno avisaría a un servidor externo. Es el mismo criterio que sigue el panel de newcoder. A cambio, las capturas de un README se ven como enlaces.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Con una disposición de serie, como la `main` activa ahora, el clic no llega al mod | Documentar la duplicación en `README.md` y comprobar el clic en la aplicación antes de dar R1 por hecho |
| Una disposición duplicada deja de recibir las mejoras de `main` | Avisarlo en `README.md`. La paleta funciona sin duplicar |
| Un fichero de más de 1 MiB o que no es UTF-8 no se puede ver | Mostrar el error con la ruta y documentar el límite |
| En Windows y macOS la vigilancia incluye subcarpetas ignoradas, como `node_modules`, y puede generar muchos avisos | Agrupar los avisos durante 250 ms y redibujar solo si cambia el texto |
| En Linux, `watchFolder` rechaza árboles de más de 4096 carpetas no ignoradas | Sondear cada 2 s |
| Se lee el fichero mientras un agente lo escribe y aparece incompleto un instante | La espera de 250 ms lo reduce y el aviso siguiente lo corrige |
| Al actualizar el contenido puede perderse la posición de lectura. La documentación no lo aclara | Probarlo en la aplicación. Ningún requisito pide conservarla |
| No se listan los ficheros nuevos dentro de submódulos ni los de repositorios anidados sin registrar | Documentarlo como límite de R2.2. Los ficheros seguidos de los submódulos sí aparecen |
| Una carpeta muy grande sin git supera los 30 s o los 8 MiB de salida de `exec` | Mostrar la causa en el selector |
| Si `git` no está instalado, no se pueden excluir los ficheros ignorados | Documentar que R2.7 requiere `git` |
| `herdr-app check` no prueba el visor | Pruebas de `core.js` y una lista de comprobación manual por requisito |
| Un Markdown ajeno puede incluir HTML o imágenes remotas | La vista renderizada no los carga (D11). Pruebas de `withoutImages` con imágenes en línea, por referencia y dentro de código |

## Trazabilidad

| Requisito | Componentes |
|---|---|
| R1.1 | Manifiesto, Manejador de enlaces, Apertura |
| R1.2 | Vista raíz, Visor |
| R1.3 | Manejador de enlaces (`link.path` ya resuelta por herdr-app), Lógica pura |
| R1.4 | Manifiesto (regla `link_handlers`) |
| R1.5 | Manejador de enlaces, Textos |
| R1.6 | Manejador de enlaces |
| R2.1 | Manifiesto (`palette`) |
| R2.2 | Selector, Listado, Lógica pura |
| R2.3 | Selector, Apertura, Visor |
| R2.4 | Listado |
| R2.5 | Selector, Textos |
| R2.6 | Selector, Listado, Textos |
| R2.7 | Listado |
| R2.8 | Selector, Textos |
| R3.1 | Visor, Lógica pura |
| R3.2 | Visor |
| R3.3 | Visor, Documento |
| R3.4 | Visor, Textos |
| R3.5 | Documento, Visor, Textos |
| R4.1 | Documento, Visor |
| R4.2 | Visor (`mode` independiente del documento) |
| R4.3 | Documento, Lógica pura, Visor, Textos |
| R4.4 | Documento, Lógica pura, Visor |
| R5.1 | Visor |
| R5.2 | Visor |
| R5.3 | Visor |
| R5.4 | Visor (`EditorState` como texto plano) |
| R6.1 | Documento, Listado (solo operaciones de lectura) |
| R6.2 | Visor (`TextView` y `EditorState` con `readonly`) |
| R6.3 | Visor, Manifiesto (sin acciones de guardado) |
| Transversal | Vista raíz, Lógica pura, Textos, Pruebas, Paquete, Guía |
