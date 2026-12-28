# herdr-markdown-click

Mod para [herdr-app](https://herdr.dev) que muestra ficheros Markdown en un panel, al lado de la terminal. Es de solo lectura.

[Read in English](README.md)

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

`ctrl-shift-l` cambia entre disposiciones. Una disposición duplicada deja de recibir las mejoras que herdr-app haga en `main`. La paleta de comandos funciona sin duplicarla.

## Uso

**Desde la terminal.** Haz Ctrl+clic (Cmd+clic en macOS) en una ruta `.md`: el fichero se abre en un panel a su derecha.

**Desde la paleta de comandos.** Elige «Abrir fichero Markdown». Aparecen los `.md` de la carpeta del space activo, que es la de su primera terminal, y de sus subcarpetas. En un repositorio git no salen los ficheros que git ignora.

| Tecla | Acción |
|---|---|
| Escribir | Filtra por nombre o carpeta. Con varias palabras, busca las rutas que las contienen todas |
| Arriba y abajo | Mueven la selección |
| Intro | Abre el fichero |
| Esc | Cierra la lista |

**En el panel.** El botón de la cabecera alterna entre la vista renderizada y el código fuente. Si el fichero cambia en el disco, el panel se actualiza solo. Si se borra, conserva el último contenido con un aviso hasta que vuelva.

## Límites

- **Ficheros:** solo UTF-8 de hasta 1 MiB.
- **Imágenes y HTML:** no se cargan. Cada imagen se ve como un enlace y el HTML, como texto. Así, abrir un fichero ajeno no contacta con ningún servidor.
- **Clic en la terminal:** herdr-app reconoce `./README.md`, `docs/guia.md` y `C:/proyecto/README.md`, pero no los nombres sueltos (`README.md`) ni las rutas con barra invertida (`docs\guia.md`). Ábrelos desde la paleta.
- **Otras máquinas:** solo se abren ficheros de este equipo.
- **Posición de lectura:** si el fichero cambia mientras ves el código fuente, la vista vuelve a la línea 1.
- **Ficheros ignorados:** solo se excluyen si la carpeta del space está en un repositorio git y tienes `git` instalado. En una carpeta sin git que contenga repositorios, salen también los que ellos ignoran.
- **Submódulos y repositorios anidados en un repositorio git:** de los submódulos solo salen los ficheros seguidos, incluidos los que hayas borrado del disco. De los repositorios anidados sin registrar no sale ninguno.
- **Carpetas muy grandes:** herdr-app corta la búsqueda a los 30 segundos y entonces se muestra un error. Como referencia, en Windows una carpeta sin git con 8700 ficheros `.md` tardó 25 segundos.
- **Sistemas:** probado en Windows 11. En Linux solo se ha probado la búsqueda en carpetas sin git, con WSL y fuera de la aplicación. En macOS no se ha probado.

## Desarrollo

Los tests necesitan Node.js 22.15 o posterior, sin dependencias:

```bash
npm test
herdr-app check mods/markdown-click
```

### Comprobación manual

`herdr-app check` no llega al panel ni a los estados asíncronos. Antes de publicar una versión, recorre esta lista en la aplicación. «Simulado» indica que solo lo cubren los tests.

| Requisito | Qué hacer | Qué debe pasar | Último resultado |
|---|---|---|---|
| R1.1, R1.2 | Ctrl+clic en `C:/…/README.md` | Se abre a la derecha, renderizado | Correcto |
| R1.3 | Ctrl+clic en `./README.md` | Abre el de la carpeta de esa terminal | Correcto |
| R1.4 | Ctrl+clic en `./package.json` | No se abre el visor | Correcto |
| R1.5 | Ctrl+clic en `./no-existe.md` | Aviso con la ruta | Correcto |
| R1.6 | Ctrl+clic en un `.md` de una terminal de otra máquina | No se abre el visor | Simulado |
| R2.1, R2.2 | Paleta → «Abrir fichero Markdown» | Lista los `.md` del space | Correcto |
| R2.3 | Elegir uno con el teclado y otro con el ratón | Se abren renderizados | Correcto |
| R2.4 | Carpeta con un enlace a otra de fuera | No salen los ficheros de fuera | Correcto |
| R2.5 | Carpeta sin ningún `.md` | «No hay ficheros .md en…» | Correcto |
| R2.6 | Carpeta sin permiso de lectura | Error con la causa | Correcto |
| R2.6 | Sin ningún space activo | «No hay ningún space activo.» | Simulado |
| R2.7 | Repositorio con un `.md` ignorado | No sale en la lista | Probado con git real, fuera de la aplicación |
| R2.8 | Space de otra máquina | «Solo se pueden ver ficheros de este equipo.» | Simulado |
| R3.1 | Abrir un fichero con títulos, listas, tablas y código | Se ve con formato | Correcto |
| R3.2 | Cambiar entre tema claro y oscuro | El panel sigue el tema | Correcto |
| R3.3 | Abrir un fichero | «Cargando…» mientras se lee | Simulado: es demasiado rápido para verlo |
| R3.4 | Abrir un fichero vacío | «El fichero no tiene contenido.» | Correcto |
| R3.5 | Abrir uno de más de 1 MiB | Error con la ruta | Correcto |
| R4.1, R4.2 | Editar el fichero abierto en cada vista | Se actualiza sin cambiar de vista | Correcto |
| R4.3, R4.4 | Borrarlo y volver a crearlo | Aparece el aviso y después se retira | Correcto |
| R5.1, R5.2, R5.3 | Pulsar el botón dos veces | Alterna en ambos sentidos | Correcto |
| R5.4 | Ver el código fuente | Texto literal | Correcto |
| R6.1 | Usar el visor y la lista, y mirar `git status` | Ningún fichero cambia | Correcto |
| R6.2, R6.3 | Intentar escribir, pegar, cortar y guardar | No es posible | Correcto |
| — | Reiniciar herdr-app con un fichero abierto | El panel reaparece con su fichero | Correcto |

## Licencia

[MIT](LICENSE)
