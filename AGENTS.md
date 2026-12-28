# AGENTS.md — herdr-markdown-click

Plugin para **herdr-app** (la aplicación de escritorio de Herdr) que permite ver ficheros Markdown. En herdr-app los plugins se llaman **mods**. El alcance y el diseño están en `.newcoder/specs/visor-markdown/`.

## Plataforma

- La referencia de los mods es `~/.config/herdr-app/AGENTS.md`; los tipos están en `gpui-kit.d.ts` y `herdr.d.ts`, en la misma carpeta. herdr-app los reescribe al arrancar: no se editan.
- Un mod es una carpeta con `mod.json` y `main.js` (la vista) y, si abre enlaces de la terminal, `link.js`. herdr-app lo carga desde `~/.config/herdr-app/mods/<nombre>/`.
- Es JavaScript sobre gpui-kit: no hay DOM, HTML, CSS, web view, API de Node ni `setTimeout`.
- `TextView.markdown(id, texto)` ya dibuja Markdown.
- Usa los colores de `theme()` para seguir el tema de la persona.

## Estructura

- `mods/markdown-click/`: el mod, sin compilación ni dependencias.
  - `main.js` elige la vista: con `props().file`, el visor (`viewer.js`); sin él, el selector (`picker.js`).
  - `link.js` atiende el clic en la terminal y `open.js` abre el visor.
  - `document.js` lee y vigila el fichero. `listing.js` lista los `.md` con git, PowerShell o `find`.
  - `core.js` es lógica pura: no importa `herdr` ni `gpui-kit`. `messages.js` tiene los textos.
- `tests/`: tests con `node --test`. `tests/herdr.js` simula los módulos de herdr-app.

## Lo que la referencia no aclara

- `init(props)` no recibe las `props` del panel: se leen con `props()`.
- `EditorState` no se puede crear ni cambiar dentro de `render`.
- `pane.split` se lleva el foco.
- `exec` corta la salida a los 8 MiB sin avisar y con código 0. Si se agota el tiempo o no existen el programa o la carpeta, rechaza.
- Los enlaces de la terminal solo llegan a un mod en disposiciones personales.

## Comprobaciones

- `npm test` tras cada cambio. El nombre de cada test lleva el criterio que prueba (`visor-markdown:R1.2`).
- `herdr-app check <carpeta del mod>` tras cada cambio. No prueba los estados asíncronos: pruébalo también en la aplicación.
- `herdr-app status` muestra los errores de la ventana y `herdr-app shot` guarda una captura.
- La lista de comprobación manual está en `README.es.md`.

## Convenciones

- La rama base es `main`.

## Worktrees y trabajo en paralelo

- Implementa cada tarea de una spec en su propio worktree y su propia rama, salvo que ya estés en uno o la persona pida trabajar en su copia.
- Paraleliza solo si la persona lo pide, y solo lo que `newcoder spec plan` da como paralelizable.
- Integra las ramas de una en una, con los tests después de cada una. Ante un conflicto o un fallo, para y pregunta.
- El procedimiento completo está en la skill `newcoder-parallel`.
