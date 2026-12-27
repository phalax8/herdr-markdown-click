---
status: approved
approved_by: Jose Manuel Aceituno
approved_at: 2026-12-27
approved_with: claude-code
owners: [Jose Manuel Aceituno]
---

# Requisitos: visor-markdown

## R1. Abrir un fichero Markdown desde la terminal

**Historia:** Como persona que usa herdr-app, quiero hacer clic en una ruta .md de la terminal para leer el fichero renderizado sin salir de mi contexto de trabajo.

- **R1.1** CUANDO la persona hace clic en una ruta a un fichero `.md` que herdr-app reconoce como enlace en la terminal, EL SISTEMA DEBE abrir ese fichero en un panel situado al lado de esa terminal.
- **R1.2** CUANDO el fichero se abre desde la terminal, EL SISTEMA DEBE mostrarlo en la vista renderizada.
- **R1.3** CUANDO la ruta en la que se hace clic es relativa, EL SISTEMA DEBE resolverla respecto al directorio de trabajo de esa terminal.
- **R1.4** CUANDO la persona hace clic en un enlace que no apunta a un fichero `.md`, EL SISTEMA NO DEBE abrir el visor.
- **R1.5** SI la ruta en la que se hace clic no corresponde a un fichero existente, ENTONCES EL SISTEMA DEBE mostrar un mensaje de error que incluya la ruta.
- **R1.6** CUANDO la persona hace clic en una ruta `.md` en una terminal de otra máquina, EL SISTEMA NO DEBE abrir el visor.

## R2. Abrir un fichero Markdown desde la paleta de comandos

**Historia:** Como persona que usa herdr-app, quiero elegir un fichero .md del proyecto desde la paleta de comandos para abrirlo aunque su ruta no aparezca en la terminal.

- **R2.1** EL SISTEMA DEBE ofrecer en la paleta de comandos un comando para abrir ficheros Markdown.
- **R2.2** CUANDO la persona ejecuta el comando, EL SISTEMA DEBE mostrar la lista de ficheros `.md` contenidos en la carpeta del space activo, incluidas sus subcarpetas.
- **R2.3** CUANDO la persona elige un fichero de la lista, EL SISTEMA DEBE abrirlo en un panel en la vista renderizada.
- **R2.4** EL SISTEMA NO DEBE incluir en la lista ficheros situados fuera de la carpeta del space activo.
- **R2.5** SI la carpeta del space activo no contiene ficheros `.md`, ENTONCES EL SISTEMA DEBE mostrar un mensaje que lo indique.
- **R2.6** SI no hay un space activo o su carpeta no se puede leer, ENTONCES EL SISTEMA DEBE mostrar un mensaje de error que indique la causa.
- **R2.7** DONDE la carpeta del space activo es un repositorio git, EL SISTEMA NO DEBE incluir en la lista los ficheros que git ignora.
- **R2.8** SI el space activo está en otra máquina, ENTONCES EL SISTEMA DEBE mostrar un mensaje que indique que solo se pueden ver ficheros de este equipo.

## R3. Mostrar el contenido renderizado

**Historia:** Como persona que lee documentación, quiero ver el Markdown con formato y con los colores de mi tema para leerlo con comodidad.

- **R3.1** MIENTRAS la vista renderizada está activa, EL SISTEMA DEBE mostrar el contenido del fichero como Markdown con formato.
- **R3.2** EL SISTEMA DEBE usar en el panel los colores del tema activo de herdr-app.
- **R3.3** MIENTRAS el contenido del fichero se está cargando por primera vez, EL SISTEMA DEBE mostrar un indicador de carga.
- **R3.4** SI el fichero está vacío, ENTONCES EL SISTEMA DEBE mostrar un mensaje que indique que no tiene contenido.
- **R3.5** SI el fichero no se puede leer al abrirlo, ENTONCES EL SISTEMA DEBE mostrar en el panel un mensaje de error que incluya la ruta del fichero.

## R4. Actualizar la vista cuando cambia el fichero

**Historia:** Como persona que trabaja con agentes, quiero que la vista se actualice sola cuando el fichero cambia en disco para seguir lo que el agente escribe sin volver a abrirlo.

- **R4.1** CUANDO el contenido del fichero abierto cambia en disco, EL SISTEMA DEBE mostrar el contenido nuevo sin intervención de la persona.
- **R4.2** CUANDO la vista se actualiza por un cambio en disco, EL SISTEMA DEBE conservar el modo de vista activo, renderizado o código fuente.
- **R4.3** SI el fichero abierto se elimina o deja de poder leerse, ENTONCES EL SISTEMA DEBE mostrar en el panel un aviso que lo indique.
- **R4.4** CUANDO un fichero que había dejado de estar disponible vuelve a poder leerse en la misma ruta, EL SISTEMA DEBE mostrar su contenido actual y retirar el aviso.

## R5. Alternar entre vista renderizada y código fuente

**Historia:** Como persona que lee un fichero Markdown, quiero alternar entre la vista renderizada y el código fuente para comprobar el texto original cuando lo necesite.

- **R5.1** EL SISTEMA DEBE mostrar en el panel un botón para alternar entre la vista renderizada y el código fuente.
- **R5.2** CUANDO la persona pulsa el botón en la vista renderizada, EL SISTEMA DEBE mostrar el código fuente del fichero.
- **R5.3** CUANDO la persona pulsa el botón en la vista de código fuente, EL SISTEMA DEBE mostrar la vista renderizada del fichero.
- **R5.4** MIENTRAS la vista de código fuente está activa, EL SISTEMA DEBE mostrar el texto literal del fichero, sin interpretar la sintaxis Markdown.

## R6. Garantizar la solo lectura

**Historia:** Como persona que usa herdr-app, quiero que el visor sea de solo lectura para consultar ficheros sin riesgo de modificarlos.

- **R6.1** EL SISTEMA NO DEBE modificar, crear, renombrar ni eliminar los ficheros Markdown del proyecto.
- **R6.2** EL SISTEMA NO DEBE permitir editar el texto en la vista renderizada ni en la de código fuente.
- **R6.3** EL SISTEMA NO DEBE ofrecer acciones para guardar el fichero.

## Fuera de alcance

- Editar o guardar ficheros.
- Ver ficheros de otras máquinas: herdr-app solo vigila los cambios de carpetas de este equipo.
- Abrir con un clic nombres sueltos (`README.md`) o rutas con barra invertida (`docs\guia.md`): herdr-app no los ofrece a los mods como enlaces. Se abren desde la paleta.
