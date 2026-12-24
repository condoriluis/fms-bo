# 04 — UI / UX

## Objetivo

Que un administrador suba y encuentre un archivo sin leer instrucciones, y que un visitante obtenga un enlace en dos clics.

### Problemas principales de la pantalla actual

1. La zona de arrastre ocupa espacio siempre, aunque casi nunca se esté subiendo.
2. Solo caben unos 4 archivos en 1366 × 900: miniaturas de 96 px y filas de 112 px.
3. "Start Up" no dice que sube archivos, y pasa inadvertido.
4. Los mismos controles cambian de función: las casillas de proveedor **filtran**, pero al añadir archivos se convierten en botones que eligen **destino**.
5. Español e inglés mezclados.
6. En móvil, buscador y filtros ocupan más de media pantalla antes del primer archivo.

## Propuesta: escritorio

```
┌──────────────────────────────────────────────────────────────────────┐
│ ▣ File Manager System                          ◐ Tema   (AD) Admin ▾ │
├──────────────────────────────────────────────────────────────────────┤
│ Archivos                                        [ ⬆ Subir archivos ] │
│ 23 archivos                                                          │
│                                                                      │
│ [🔍 Buscar por nombre…        ✕] [Tipo ▾] [Origen ▾] [Recientes ▾] ☰▦│
│ Filtros:  Imagen ✕   Cloudinary ✕   Limpiar todo                     │
│ ┌──────────────────────────────────────────────────────────────────┐ │
│ │ ☐  Nombre                   Origen      Tamaño   Modificado      │ │
│ │ ☐ [▪] Catálogo 1 .zip       AWS S3      40 KB    23 dic   ⧉  ⋯   │ │
│ │ ☐ [▪] Foto 2 .png           Cloudinary  80 KB    22 dic   ⧉  ⋯   │ │
│ └──────────────────────────────────────────────────────────────────┘ │
│              Mostrando 24 de 45   [ Mostrar más ]                    │
└──────────────────────────────────────────────────────────────────────┘
```

## Propuesta: móvil

```
┌──────────────────────────┐
│ ▣ FMS               (AD) │
│ Archivos · 23            │
│ [🔍 Buscar…        ] [⚙2]│  ← ⚙ abre filtros en panel inferior
│ ┌──────────────────────┐ │
│ │[▪] Catálogo 1.zip  ⋯ │ │
│ │    AWS S3 · 40 KB    │ │
│ ├──────────────────────┤ │
│ │[▪] Foto 2.png      ⋯ │ │
│ └──────────────────────┘ │
│                    ( ⬆ ) │  ← botón flotante, solo admin
└──────────────────────────┘
```

---

## ✅ UX-01 · Unificar componentes — P1 · M · hacer primero

**Problema.** `FilesClient.tsx` (522 líneas) incluye la vista móvil completa; tabla y cuadrícula repiten nombre editable, borrado, spinner y vista previa. Ya hay diferencias entre ellas: permisos y miniatura de Vimeo.

```
src/app/(home)/
  FilesClient.tsx          composición (< 120 líneas)
  components/
    FilesToolbar.tsx       búsqueda, filtros, orden, vista
    ActiveFilters.tsx      etiquetas de filtros
    FileTable.tsx  FileGrid.tsx  FileListMobile.tsx
    FileThumbnail.tsx      imagen / Vimeo / icono / error
    FileActions.tsx        copiar, abrir, descargar, renombrar, eliminar
    EditableName.tsx       (BUG-02)
    DeleteFileDialog.tsx   uno para toda la página
    FilePreviewDialog.tsx  uno para toda la página
    EmptyState.tsx
    upload/UploadDialog.tsx  upload/UploadQueue.tsx
  hooks/
    useFiles.ts  useFileFilters.ts  useUploadQueue.ts
```

- [ ] Sin JSX duplicado entre vistas.
- [ ] Un solo diálogo de borrado y uno de vista previa montados.

## ✅ UX-02 · Textos en español — P1 · S · depende de D4

| Actual | Nuevo |
|---|---|
| Search Files | Buscar por nombre… |
| Add Files | Subir archivos |
| Start Up | Subir 3 archivos |
| Filter By / All | Tipo: todos |
| Sort By | Ordenar |
| Newest / Oldest First | Más recientes / Más antiguos |
| Largest / Smallest First | Más pesados / Más livianos |
| Preview, Name, Size, Folder, Link, Modified, Actions | —, Nombre, Tamaño, Origen, —, Modificado, Acciones |
| X Clear | Quitar |
| Login | Iniciar sesión |
| Folder "Server" | Servidor (solo la etiqueta; el valor guardado no cambia) |

Reglas: tuteo, verbo primero en botones, errores con causa y solución. Reunir los textos en `src/lib/copy.ts`.

- [ ] Ningún texto visible en inglés, salvo marcas.

## ✅ UX-03 · Barra de herramientas y filtros — P1 · M

- **Buscador**: sin botón de lupa (hoy no hace nada); icono dentro del campo, botón para borrar y atajo `/`.
- **Tipo** por categoría (Imagen, Video, Audio, Documento, Comprimido) en vez de `application/x-zip-compressed`.
- **Origen**: selección múltiple, separada por completo del destino de subida.
- **Orden**: muestra el valor elegido. Hoy "Sort By" repite el valor de "Newest First".
- Los desplegables actuales ocultan la flecha y parecen campos de texto: usar `Select` de Radix.
- Etiquetas de filtros activos y "Limpiar todo".
- Clic en el encabezado de columna para ordenar, con `aria-sort`.
- Recordar lista o cuadrícula en `localStorage`; filtros en la URL (`PERF-01`).

- [ ] Los filtros activos se ven y se quitan de un clic.
- [ ] La vista elegida se mantiene al recargar.

## ✅ UX-04 · Lista más compacta — P1 · M

- Miniatura de 40 px y fila de 56 px: unas 10 filas visibles en lugar de 4.
- Nombre como texto, con extensión en gris y truncado en el medio (`informe-anual…2026.pdf`) y `title` completo.
- Quitar la columna de enlace: copiar es la acción que importa.
- Acciones: copiar visible; el resto en menú `⋯` (Ver, Abrir, Descargar, Renombrar, Eliminar). Eliminar, separado y en rojo.
- Clic en la miniatura o el nombre → vista previa.
- Encabezado fijo al desplazarse.
- El diseño de tarjetas llega hasta 767 px; entre 768 y 1023, ocultar Tamaño para evitar desplazamiento horizontal.

- [ ] En 1366 × 900 se ven 9 filas o más.
- [ ] Sin desplazamiento horizontal desde 360 px.

## ✅ UX-05 · Nuevo flujo de subida — P1 · L

**Hoy:** añadir → los controles cambian de función → elegir destino → "Start Up" → spinner sin progreso.

**Propuesto:** botón "Subir archivos" o arrastrar a **cualquier parte** de la página:

```
┌ Subir archivos ───────────────────────────────── ✕ ┐
│  ┌ Arrastra aquí o [Selecciona archivos] ────────┐ │
│  └───────────────────────────────────────────────┘ │
│  Destino                                           │
│  (•) Cloudinary   Imágenes, video, audio · 100 MB  │
│  ( ) AWS S3       Cualquier formato permitido      │
│  ( ) Vimeo        Solo video — 1 no es compatible  │
│                                                    │
│  [▪] portada .png    1,4 MB   ████████░░ 80 %   ✕  │
│  [▪] intro .mp4       98 MB   En cola           ✕  │
│  [▪] cancion .flac   140 MB   ⚠ Supera 100 MB   ✕  │
│                                                    │
│                  [Cancelar]  [ Subir 2 archivos ]  │
└────────────────────────────────────────────────────┘
```

- **Destino recomendado** según contenido: solo videos → Vimeo; mezcla → S3. Recordar el último usado.
- Incompatibilidades explicadas **antes** de subir. Hoy Vimeo rechaza los no videos al final.
- Al subir, el diálogo se puede minimizar a un panel inferior y seguir navegando.
- Al terminar, por archivo: **Copiar enlace**, que es para lo que se sube. Y "Copiar todos los enlaces".
- Pegar una imagen con `Ctrl+V` abre el diálogo.
- Arrastre: borde y fondo suaves (`border-primary bg-primary/5`). Contar entradas y salidas para que no parpadee.
- Vimeo: etiqueta "Procesando" en la miniatura, no solo un aviso de 8 segundos.

- [ ] Se entiende el destino sin abrir ayudas.
- [ ] Nada falla por formato o tamaño después de empezar.
- [ ] El enlace se copia desde el propio diálogo.

## ✅ UX-06 · Cuadrícula — P2 · M

- Proporción 4:3; hoy es cuadrada con un icono pequeño y mucho vacío.
- 2 / 3 / 4 / 5 columnas según el ancho (falta el salto de `md`).
- `object-contain` con fondo neutro para iconos y transparencias; `object-cover` para fotos.
- Nombre, origen y tamaño en dos líneas.
- Duración o icono ▶ sobre videos.
- Acciones igual que en la lista, visibles en táctil (`A11Y-03`).

- [ ] Mismas acciones que en la lista.

## ✅ UX-07 · Móvil — P1 · M

- Cabecera de una línea y filtros en panel inferior con contador de activos.
- Tarjeta de dos líneas: hoy mide unos 185 px.
- Menú `⋯` como panel inferior con botones grandes.
- "Compartir" con `navigator.share` si existe.
- Quitar el texto de "arrastra": en móvil no se arrastra.
- El selector de tema flotante **tapa contenido** (visible en la captura): moverlo al menú.

- [ ] En 390 × 844 se ven 5 archivos o más sin desplazarse.
- [ ] Ningún elemento flotante tapa acciones.

## ✅ UX-08 · Vista previa — P2 · M

- Anterior / siguiente con botones y flechas; `Esc` cierra.
- Detalles: tipo, tamaño, dimensiones, origen, fechas y enlace con botón copiar.
- Eliminar y renombrar desde ahí (admin).
- Carga con esqueleto y error con "Abrir en otra pestaña".
- PDF en móvil: muchos navegadores no lo muestran en `iframe`; ofrecer "Abrir PDF".

- [ ] Se recorren todos los resultados sin cerrar.

## ✅ UX-09 · Estados vacíos, carga y error — P1 · S

Hoy un único mensaje sirve para todo.

| Situación | Mensaje | Acción |
|---|---|---|
| Sin archivos, admin | Aún no hay archivos | Subir el primero |
| Sin archivos, visitante | Aún no hay archivos publicados | — |
| Búsqueda sin resultados | No hay resultados para "fotto" | Limpiar búsqueda |
| Filtros sin resultados | Ningún archivo coincide con los filtros | Limpiar filtros |
| Error de carga | No pudimos cargar los archivos | Reintentar |

El esqueleto debe coincidir con el diseño final; hoy muestra 4 proveedores y hay 5.

- [ ] Cada estado tiene su mensaje y salida.

## ✅ UX-10 · Iconos y color — P2 · S

- Sustituir los PNG (el de ZIP copia el logo de WinRAR; el negro casi no se ve en oscuro; audio y video comparten "MPEG") por iconos de `lucide-react`:

| Tipo | Icono | Color |
|---|---|---|
| Imagen | `Image` | esmeralda |
| Video | `Film` | violeta |
| Audio | `Music` | ámbar |
| PDF | `FileText` | rojo |
| ZIP | `FileArchive` | naranja |
| Otro | `File` | neutro |

- Un solo botón principal por pantalla con `variant="default"`. Quitar verdes y azules escritos a mano; "Add Files" en oscuro queda casi blanco.
- Reemplazar `bg-white dark:bg-neutral-900` por `bg-card`.
- Un color por proveedor en un punto pequeño, siempre con texto.

- [ ] Sin colores fijos en `(home)`; todo legible en ambos temas.

## ✅ UX-11 · Cabecera, pie y páginas auxiliares — P2 · S

- **Cabecera**: menú de usuario con nombre, rol, tema y salir. Icono de carpeta en lugar de casa, como en el login. Mismo ancho máximo que el contenido (hoy 1280 y 1400: no se alinean).
- **Pie**: una línea. Hoy ocupa unos 300 px, enlaza a las portadas de GitHub, Twitter y YouTube, y enumera la tecnología interna, que no aporta al usuario.
- **404**: dos botones llevan al mismo sitio; dejar uno.
- **Login y registro**: mismo diseño (hoy difieren), enlace "Volver a archivos" y redirigir a `/` si ya hay sesión.

- [ ] Ningún enlace genérico; login y registro comparten componente.

## ✅ UX-12 · Borrado más seguro — P1 · S

- El diálogo muestra miniatura y **nombre**: "¿Eliminar *Foto 2.png*?". Hoy no dice qué archivo se borra.
- Texto: "Los sitios que usen este enlace dejarán de mostrarlo".
- "Eliminando…" con el botón desactivado; el error aparece dentro del diálogo.
- Con la papelera (`FEAT-03`), pasa a "Mover a la papelera" con "Deshacer".

- [ ] Es imposible confirmar sin ver el nombre.

## Cómo medir la mejora

| Medida | Hoy | Meta |
|---|---|---|
| Filas visibles en 1366 × 900 | ~4 | ≥ 9 |
| Clics de "tengo un archivo" a "enlace copiado" (destino por defecto) | 4 (añadir, elegir archivo, Start Up, copiar) + localizar la fila | 4 sin salir del diálogo |
| Archivos visibles en móvil al entrar | ~1,5 | ≥ 5 |
| Botones sin nombre accesible | 28 | 0 |
