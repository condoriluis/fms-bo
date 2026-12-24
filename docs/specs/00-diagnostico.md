# 00 — Diagnóstico

## 1. Qué se hizo

- Lectura completa de `src/`, `prisma/` y la configuración.
- `tsc --noEmit`: 0 errores. `eslint .`: 0 errores y 11 avisos (todos por `<img>`). `next build`: correcto.
- App ejecutada en una copia aislada con PostgreSQL local, en producción (`next start`) y en desarrollo, manejada con Chromium en escritorio, móvil, claro y oscuro.
- `npm audit` y prueba de actualización en otra copia.

### Qué NO se pudo probar
No había credenciales reales de S3, Cloudinary, Mailchimp ni Vimeo. Lo relativo a su respuesta sale de leer el código, el SDK instalado y su documentación. Está marcado como **Lectura** y conviene confirmarlo con una cuenta de prueba.

## 2. Lo que ya está bien

- Subidas directas a S3, Cloudinary y Vimeo con firma: el archivo no pasa por la función y los secretos no llegan al navegador.
- `POST`, `PATCH` y `DELETE` de `/api/archivos` sí comprueban el rol ADMIN.
- Contraseñas con bcrypt; validación compartida con zod.
- Tipado estricto y sin errores; módulo de subidas separado y legible.
- Tema claro y oscuro, esqueleto de carga y pantalla propia para la base de datos caída.

## 3. Comprobado al ejecutar la app

| Prueba | Resultado | Spec |
|---|---|---|
| Subir una imagen a "Server" con `next start` y abrir su URL | La subida responde 200 y "Archivos subidos correctamente"; la URL da **404** | ALM-01 |
| Un `USER` llama a `DELETE /api/storage/server` con un archivo del admin | **200**: el archivo se borra del disco | SEG-02 |
| El mismo `USER` llama a `DELETE /api/archivos` | 403: el registro queda apuntando a un archivo inexistente | SEG-02 |
| Papeleras visibles para un `USER` en la tabla | 10 de 10 filas, y el nombre se puede editar | SEG-02 |
| Usuario con `active = false` pide una firma de subida a S3 | **200** | SEG-05 |
| Registrar un archivo con `url_file: "javascript:alert(1)"` | 201, guardado | SEG-06 |
| Subir `evil.html` declarando `image/png`, o un `.svg` con script | 200, se guarda dentro de `public/` | SEG-06 |
| 20 contraseñas erróneas seguidas | Ningún bloqueo (2,2 s en total) | SEG-07 |
| Tiempo de login: email existente / inexistente | 109 ms / 9 ms: revela qué emails existen | SEG-07 |
| Entrar con `ADMIN@example.com` estando registrado `admin@example.com` | Rechazado | SEG-08 |
| Listado sin sesión (`GET /api/archivos`) | 200 con todos los archivos | SEG-04 |
| Dos archivos distintos llamados `logo.png` en "Server" | El segundo sobrescribe al primero | ALM-03 |
| Subir `日本.png` a "Server" | Se guarda como `.png` | ALM-03 |
| Subir ZIP de Windows (`application/x-zip-compressed`) o WAV a "Server" | 400, aunque la interfaz los anuncia | ALM-06 |
| Añadir un `.m4a` con tipo `audio/x-m4a` | "Formato no permitido", aunque el selector lo admite | ALM-06 |
| Registrar un archivo de 3 GB | 500: no cabe en `Int` | ALM-05 |
| Fecha mostrada de un archivo creado ayer | La hora actual, en todas las filas | BUG-01 |
| Buscar "Foto 7" y borrar una letra de su nombre | La fila desaparece mientras se escribe | BUG-02 |
| Vaciar un nombre y salir del campo | Queda vacío, sin aviso ni restauración | BUG-02 |
| Escribir en el nombre de un archivo pendiente | No pasa nada, aunque el campo parece editable | BUG-03 |
| Buscar algo con 1 resultado | Sigue apareciendo "Mostrar más archivos" | BUG-04 |
| Filtrar por PNG (5 archivos) | El contador sigue en 23 | BUG-04 |
| Registro con carpeta desconocida | No aparece en la lista | BUG-05 |
| Registrarse como primer admin | Entra, pero la cabecera sigue mostrando "Login" hasta recargar | BUG-06 |
| Clic en "copiar" en cuadrícula | Copia y además abre la vista previa | A11Y-01 |
| Consola en desarrollo, vista cuadrícula | Error de React: `<button>` dentro de `<button>` | A11Y-01 |
| Botones visibles sin nombre accesible / campos sin etiqueta | 28 / 13 | A11Y-02 |
| `<main>` / `<h1>` en la página | 2 / 0 | A11Y-04 |
| Contraste del enlace en tema oscuro | 3,42:1 (mínimo 4,5:1) | A11Y-05 |
| `createObjectURL` con 1 archivo pendiente y 5 teclas en el buscador | 13 llamadas, nunca liberadas | PERF-03 |
| Fuente Ubuntu | No se aplica; se usa la del sistema, aunque se descargan 10 archivos de fuentes | PERF-04 |
| Base de datos caída | Portada y `/api/health`: 5,0 s. `/register`: 500. `/login`: "Cargando…" sin fin | PERF-05 |
| Cabeceras de seguridad | Ninguna de las 5 revisadas; se envía `X-Powered-By` | SEG-09 |
| `/sitemap.xml`, anunciado en `robots.txt` | 404 | CAL-06 |

## 4. Dependencias

| | Antes | Tras la prueba de actualización |
|---|---|---|
| Vulnerabilidades en producción | 39 (4 críticas, 29 altas) | 6 (0 críticas, 6 altas) |
| Vulnerabilidades totales | 58 (7 críticas) | 17 (2 críticas, solo de desarrollo) |
| `tsc` / `build` / `lint` | correctos | correctos |

La prueba está descrita en `SEG-01`. Solo se comprobó que compila; no se repitió el recorrido funcional con las versiones nuevas.
