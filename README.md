# herdr-markdown-click

Mod para [herdr-app](https://herdr.dev) que muestra ficheros Markdown en un panel, al lado de la terminal. Es de solo lectura.

## Instalación

Desde la raíz del repositorio, en bash (también Git Bash en Windows):

```bash
D=~/.config/herdr-app/mods/markdown-click
mkdir -p "$D"
cp mods/markdown-click/*.js mods/markdown-click/mod.json "$D/"
herdr-app check mods/markdown-click
```

Para actualizar, repite los mismos comandos: herdr-app recarga el mod solo.

### Activar el clic en la terminal

herdr-app solo deja que un mod abra enlaces en las disposiciones personales. Si usas una de serie, como `main`, duplícala; la orden también cambia a la copia:

```bash
herdr-app do layout.clone '{"name":"main","as":"main-markdown"}'
```

Después comprueba que la raíz de `~/.config/herdr-app/layouts/main-markdown.json` incluye el mod y, si no está, añádelo:

```json
"link_handlers": ["markdown-click"]
```

`ctrl-shift-l` cambia entre disposiciones.

## Uso

Haz Ctrl+clic (Cmd+clic en macOS) en una ruta `.md` de la terminal: el fichero se abre en un panel a su derecha.

herdr-app no reconoce como enlaces los nombres sueltos (`README.md`) ni las rutas con barra invertida (`docs\guia.md`). Sí reconoce `./README.md`, `docs/guia.md` y `C:/proyecto/README.md`. Tampoco se abren los ficheros de terminales de otras máquinas.

## Desarrollo

Los tests necesitan Node.js 22.15 o posterior, sin dependencias:

```bash
npm test
herdr-app check mods/markdown-click
```

## Licencia

[MIT](LICENSE)
