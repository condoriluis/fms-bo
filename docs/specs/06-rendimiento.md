# 06 — Rendimiento

## ✅ PERF-01 · Paginación, búsqueda y orden en el servidor — P1 · L

**Problema.** Cada visita lee la tabla completa y la envía al navegador, que muestra 10. Con miles de archivos, crecen la consulta, el HTML y la memoria.

**Cambio**
- `GET /api/archivos?q=&tipo=&proveedor=&orden=&cursor=&limite=24`, validado con zod (`limite` máximo 100).
- Respuesta: `{ items, nextCursor, total }`.
- Cursor con el campo de orden **y** `id_file`, para que los empates no repitan ni salten filas.
- Filtros en la URL (`/?q=foto&tipo=imagen`): se comparten y sobreviven a recargar.
- Buscador con espera de 300 ms y cancelación de la petición anterior.

```prisma
@@index([date_created_file(sort: Desc), id_file])
@@index([name_folder_file])
@@index([type_file])
```

La búsqueda es "contiene", y un índice normal no la acelera. Con muchos datos, extensión `pg_trgm` e índice GIN sobre `name_file`; no hace falta al principio.

- [ ] Con 5 000 archivos, la portada envía solo la primera página.
- [ ] Atrás y adelante recuperan los filtros.

## ✅ PERF-02 · Sacar Vimeo de la carga de la página — P1 · M

**Problema.** Si hay videos sin miniatura, **cada visita** consulta a Vimeo por todos ellos a la vez y espera hasta 5 s antes de pintar. Un video borrado en Vimeo se vuelve a consultar siempre. Y una petición `GET` escribe en la base de datos.

**Cambio**
- La página no espera: muestra "Procesando" y listo.
- Ejecutar la consulta con `after()` de Next, o en la tarea programada de `ALM-04`.
- Máximo 5 a la vez. Columnas `thumbnail_attempts` y `thumbnail_checked_at`: esperar cada vez más y parar tras 10 intentos.

- [ ] Con Vimeo sin responder, la portada tarda lo mismo.
- [ ] Un video inexistente deja de consultarse.

## ✅ PERF-03 · Fuga de memoria en vistas previas — P1 · S

**Problema (comprobado).** Se crean dos URL `blob:` por archivo pendiente **en cada render** y nunca se liberan: 13 con un archivo y cinco teclas. Además `crypto.randomUUID()` se llama en cada render, y no existe si la app se abre por HTTP fuera de localhost.

**Cambio.** Crear la URL una vez al añadir el archivo, fuera del actualizador de estado, y liberarla con `URL.revokeObjectURL` al quitarlo, al terminar y al desmontar.

- [ ] Una sola llamada por archivo; escribir en el buscador no crea ninguna.

## ✅ PERF-04 · Fuentes — P2 · S

**Problema (comprobado).** Se descargan 10 archivos de fuentes pero **Ubuntu no se aplica**: `--font-ubuntu` se define en `<body>` y Tailwind la usa en `<html>`, donde no existe. Se ve la del sistema. También hay una errata (`--font-ubunut-mono`), familias sin uso (Geist, Space Grotesk, Ubuntu Mono) y 1,2 MB de TTF sin usar en `public/fonts`.

**Cambio**
- Mover `fontVariables` al `<html>`.
- Conservar Ubuntu y 0xProto; quitar las demás, sus utilidades en `globals.css` y los TTF.

**Aviso:** al aplicarse Ubuntu cambiará el aspecto de toda la app. Si prefieres la fuente actual, lo correcto es quitar Ubuntu.

- [ ] La fuente calculada de `<body>` es la elegida.
- [ ] Solo se descargan las que se usan.

## ✅ PERF-05 · Base de datos caída — P1 · S

**Problema (comprobado).** `withRetry` espera 2 s y 3 s ante **cualquier** error, incluidos los que nunca se arreglan solos. Portada y `/api/health` tardan 5 s; `/register` da 500; `/login` queda en "Cargando…".

**Cambio**
- Reintentar solo errores de conexión de Prisma (`P1001`, `P1002`, `P1008`, `P1017`, `P2024`), con esperas de 200 y 600 ms.
- `/api/health` sin reintentos y con límite de 2 s.
- `/login`: resolver `hasExistingAdmin()` en el servidor, con `try/catch`, y ocultar el enlace si falla.
- `error.tsx` y `global-error.tsx` con botón "Reintentar", que hoy no existen.
- `DbUnavailable` con botón "Reintentar"; quitar el aviso emergente duplicado.

- [ ] Con la base de datos caída, la portada responde en menos de 1,5 s.
- [ ] `/login` y `/register` muestran un mensaje claro.

## PERF-06 · Miniaturas — P2 · M

**Problema.** La lista descarga la imagen original para mostrarla a 96 px. Sin `loading="lazy"` ni dimensiones.

**Cambio**
- Cloudinary: `c_fill,w_200,h_200,f_auto,q_auto` en la URL.
- S3 y Mailchimp: `next/image` con `remotePatterns` limitado a esos hosts, **solo después de `SEG-01`** (los avisos críticos de Next están en ese optimizador). En Vercel tiene coste por uso.
- `loading="lazy"` y tamaño fijo siempre; icono si la imagen falla.

- [ ] Una lista de 24 imágenes de 5 MB transfiere menos de 1 MB.

## ✅ PERF-07 · Menos JavaScript — P3 · S

- `motion` se usa solo para la animación del selector de tema: sustituir por CSS y quitarlo.
- Cargar `FilePreviewDialog` con `next/dynamic`.
- `not-found.tsx` no necesita ser componente de cliente: quitar `'use client'`.

- [ ] `motion` fuera de `package.json`; comparar el peso antes y después.
