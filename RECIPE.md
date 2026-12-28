# Markdown Click

Ctrl+click a `.md` path in a terminal and the file opens, rendered, in a pane to its right. A palette entry lists every Markdown file of the active space, so you can open one without a link. The pane is read-only, follows the file as it changes on disk and can switch to the plain source. The interface text is in Spanish.

![Markdown Click](preview.png)

## What you see

**The viewer**, a pane split to the right of the terminal. All its colors come from the current theme.

- **Header:** background `surface`, a 1px bottom border, 12px side and 6px vertical padding. On the left, the file name (12px, semibold, truncated). On the right, a quiet text button (12px, `muted`, 5px corners; on hover `hover` background and `foreground` text): «Ver código fuente» (view source) or «Ver renderizado» (view rendered).
- **Notice:** only when the file can no longer be read. One 12px line in the `blocked` color under the header: «El fichero ya no está disponible. Se muestra el último contenido leído.»
- **Body:** 16px padding, 13px text. The rendered Markdown, selectable and scrollable; or the literal source in the terminal's font and size, with soft wrap and no Markdown styling.
- **Other states of the body:** «Cargando…» while it reads, «El fichero no tiene contenido.» for an empty file, and the path plus the reason when it can't be read.

**The picker**, a dialog 640px wide and 70% of the window high, on `popover` with 14px padding:

- The title «Abrir fichero Markdown» (15px, semibold).
- A 34px filter field with an `accent` border and 8px corners.
- A warning line in `blocked` if some subfolder couldn't be read.
- A list of 28px rows with 6px corners: the file name, then its folder in 12px `muted`. The selected row has the `hover` background.

## How it behaves

It has nothing to do with agents: no agent status changes how it looks.

- **Ctrl+click** (Cmd+click on macOS) on a `.md` path in a terminal of this computer opens the viewer. A path that doesn't exist shows an error notification with the path. Links from a terminal of another machine, and links that aren't `.md`, are left to herdr-app.
- **Palette → «Abrir fichero Markdown»** opens the picker on the folder of the active space's first terminal, subfolders included. In a git repository, ignored files don't appear.
- **In the picker,** typing filters by name or folder, and several words must all match. Up and down move the selection, Enter or a click opens the file, Esc closes the dialog.
- **The header button** switches between rendered and source, in both directions.
- **When the file changes,** the pane updates by itself and keeps the current view. If the file is deleted, the last content stays with the notice until the file comes back.
- **After a restart** of herdr-app, the pane comes back with its file.
- **Images and HTML never load.** An image becomes a link with its alternative text, and HTML shows as text, so opening somebody else's file contacts no server.
- Nothing animates.

## Built from

One mod, `markdown-click`, in plain JavaScript with no build step or dependencies. It uses no shipped mod, art or network.

- **`mod.json`:** `place: "none"`, a `dialog` overlay (`width: 640`, `height: 0.7`), a `palette` entry that runs `mod.open {name: "markdown-click"}`, and `link_handlers: [{kind: "file", pattern: "(?i)\\.md$"}]`.
- **`main.js`:** the view. With the prop `file` (an absolute path) it is the viewer; without it, the picker.
- **`link.js`:** `handleLink`, which returns `"pass"` or `"handled"`.
- **`open.js`:** opens the viewer with `pane.split {direction: "right", pane, mod, props: {file}}`, or with `tab.new` when there is no pane to split.
- **`viewer.js`:** `TextView.markdown` with `raw_html(false)` for the rendered view; a read-only `Editor` with language `txt` for the source.
- **`document.js`:** reads with `readTextFile` and follows changes with `watchFolder` on the file's folder. As a safety net it also reads every 10 s, or every 2 s when the file is missing or can't be watched. It waits while the window is hidden.
- **`picker.js`:** `Input` and `v_virtual_list`; it reads `spaces`, `panes` and `focused`, and closes with `closeOverlay`.
- **`listing.js`:** finds the files. **`core.js`:** the pure logic, tested with Node. **`messages.js`:** every text of the interface.

**Programs it runs,** through `exec`, only when the picker opens and only to read:

- `git`: `rev-parse`, `ls-files` and `config --get`, with `--no-optional-locks` and `core.fsmonitor=false`; `git --version` if the first call fails.
- In a folder without git: `powershell` on Windows, `sh` with `find` elsewhere and with WSL.

**Files it reads:** the `.md` file you open, anywhere on this computer. It writes nothing.

## Watch out

- **Clicks need a personal layout.** herdr-app doesn't give terminal links to mods in its own layouts. Clone one (`layout.clone`) and add `"link_handlers": ["markdown-click"]` at the root of the copy. The palette entry works in any layout.
- **Not every path is a link.** herdr-app recognizes `./README.md`, `docs/guide.md` and `C:/project/README.md`, but not a bare `README.md` or `docs\guide.md`.
- **Pane props come from `props()`,** not from the argument of `init`.
- **An `EditorState` can't be created or changed inside `render`,** and it can't read or restore its scroll: when the file changes, the source view goes back to line 1.
- **`exec` cuts output at 8 MiB** with exit code 0 and no error, and stops a program after 30 s. Use NUL-separated output, and treat output that fills the limit as an error, not as a shorter list.
- **Don't take every git error for "no repository".** A damaged repository, or one git doesn't trust, must show the error: walking the folder instead would list ignored files.
- **Editors replace files by deleting and renaming.** Read again after a moment (150 ms) before saying that a file is gone.
- **`TextView.markdown` would load images.** Rewrite them as links before rendering, but not inside code. Known fault: a code block in a quote inside a list loses the `!` of `![a](b)`.
- **Limits:** UTF-8 files of up to 1 MiB, on this computer only. Files deleted inside a submodule are still listed. A Windows folder without git and with 8,700 Markdown files took 25 s, close to the 30 s limit.
- **Tested on Windows 11.** The `find` search was only tried in WSL, outside the app. macOS, desktop Linux and terminals of real remote machines are untested.

## Done when

- Ctrl+click on `./README.md` opens it rendered, to the right, from that terminal's folder.
- Ctrl+click on `./missing.md` shows an error with the path, and on `./package.json` doesn't open the viewer.
- The palette entry lists the `.md` files of the active space, without the ones git ignores.
- Typing filters the list; Up, Down, Enter, Esc and a click work.
- Editing the open file updates the pane in both views, without switching view.
- Deleting the file keeps its content with a notice, and creating it again removes the notice.
- A file with an image shows a link in its place, and HTML shows as text.
- Typing, pasting and cutting in the source view change nothing.
- After restarting herdr-app, the pane is back with its file.
- `npm test` and `herdr-app check mods/markdown-click` pass.
