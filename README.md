# herdr-markdown-click

A mod for [herdr-app](https://herdr.dev) that shows Markdown files in a pane next to the terminal. It is read-only, and its interface is in Spanish.

[Leer en español](README.es.md)

![Markdown Click](preview.png)

## Install

From the root of the repository, in bash (Git Bash on Windows works too):

```bash
D=~/.config/herdr-app/mods/markdown-click
mkdir -p "$D"
cp mods/markdown-click/*.js mods/markdown-click/mod.json "$D/"
herdr-app check mods/markdown-click
```

To update, run the same commands again: herdr-app reloads the mod by itself.

### Turn on clicks in the terminal

herdr-app only lets a mod open links in personal layouts. If you use a built-in one, such as `main`, clone it; this command also switches to the copy:

```bash
herdr-app do layout.clone '{"name":"main","as":"main-markdown"}'
```

Then check that the root of `~/.config/herdr-app/layouts/main-markdown.json` includes the mod, and add it if it doesn't:

```json
"link_handlers": ["markdown-click"]
```

`ctrl-shift-l` switches between layouts. A cloned layout no longer gets the improvements herdr-app makes to `main`. The command palette works without cloning it.

## Use

**From the terminal.** Ctrl+click (Cmd+click on macOS) a `.md` path: the file opens in a pane to its right.

**From the command palette.** Choose «Abrir fichero Markdown» (open Markdown file). It lists the `.md` files in the folder of the active space, which is the folder of its first terminal, and in its subfolders. In a git repository, ignored files are left out.

| Key | Action |
|---|---|
| Type | Filters by name or folder. With several words, finds the paths that contain them all |
| Up and down | Move the selection |
| Enter | Opens the file |
| Esc | Closes the list |

**In the pane.** The header button switches between the rendered view and the source. If the file changes on disk, the pane updates by itself. If it is deleted, the pane keeps the last content, with a notice, until the file comes back.

## What it runs and reads

It contacts no server and writes no file. It reads the `.md` file you open and, to build the list, runs `git` or, in a folder without git, PowerShell on Windows and `find` on other systems.

## Limits

- **Files:** UTF-8 only, up to 1 MiB.
- **Images and HTML:** not loaded. An image shows as a link and HTML as text.
- **Clicks in the terminal:** herdr-app recognizes `./README.md`, `docs/guide.md` and `C:/project/README.md`, but not bare names (`README.md`) or paths with backslashes (`docs\guide.md`). Open those from the palette.
- **Other machines:** it only opens files on this computer.
- **Reading position:** if the file changes while you view the source, the view goes back to line 1.
- **Ignored files:** left out only if the folder of the space is in a git repository and `git` is installed. In a folder without git that contains repositories, the files they ignore are listed too.
- **Submodules and nested repositories:** only the tracked files of a submodule are listed, including those you deleted from disk. Files of unregistered nested repositories are not listed.
- **Very large folders:** herdr-app stops the search after 30 seconds, and an error is shown. For reference, a Windows folder without git and with 8,700 `.md` files took 25 seconds.
- **Systems:** tested on Windows 11. On Linux, only the search in folders without git was tested, in WSL and outside the app. macOS is untested.

## Development

The tests need Node.js 22.15 or later and have no dependencies:

```bash
npm test
herdr-app check mods/markdown-click
```

The specification in `.newcoder/specs/`, the code comments and the [manual checklist](README.es.md#comprobación-manual) are in Spanish. [RECIPE.md](RECIPE.md) describes how to build the mod from scratch.

## License

[MIT](LICENSE)
