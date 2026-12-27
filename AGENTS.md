# AGENTS.md — herdr-markdown-click

Plugin para **herdr-app** (la aplicación de escritorio de Herdr) que permite ver ficheros Markdown. En herdr-app los plugins se llaman **mods**. Todavía no hay código: el alcance se define en la primera spec, en `.newcoder/specs/`.

## Plataforma

- La referencia de los mods es `~/.config/herdr-app/AGENTS.md`; los tipos están en `gpui-kit.d.ts` y `herdr.d.ts`, en la misma carpeta. herdr-app los reescribe al arrancar: no se editan.
- Un mod es una carpeta con `mod.json` y `main.js` (la vista) y, si abre enlaces de la terminal, `link.js`. herdr-app lo carga desde `~/.config/herdr-app/mods/<nombre>/`.
- Es JavaScript sobre gpui-kit: no hay DOM, HTML, CSS, web view, API de Node ni `setTimeout`.
- `TextView.markdown(id, texto)` ya dibuja Markdown.
- Usa los colores de `theme()` para seguir el tema de la persona.

## Comprobaciones

- `herdr-app check <carpeta del mod>` tras cada cambio. No prueba los estados asíncronos: pruébalo también en la aplicación.
- `herdr-app status` muestra los errores de la ventana y `herdr-app shot` guarda una captura.

## Convenciones

- La rama base es `main`.

## Worktrees y trabajo en paralelo

- Implementa cada tarea de una spec en su propio worktree y su propia rama, salvo que ya estés en uno o la persona pida trabajar en su copia.
- Paraleliza solo si la persona lo pide, y solo lo que `newcoder spec plan` da como paralelizable.
- Integra las ramas de una en una, con los tests después de cada una. Ante un conflicto o un fallo, para y pregunta.
- El procedimiento completo está en la skill `newcoder-parallel`.
