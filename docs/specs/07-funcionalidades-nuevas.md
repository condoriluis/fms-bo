# 07 — Funcionalidades nuevas

Requieren terminar antes la Fase 1. Las que cambian la base de datos dependen de `CAL-01`.

| ID | Función | Prioridad | Esfuerzo | Depende de |
|---|---|---|---|---|
| FEAT-01 | Selección múltiple | P1 | M | SEG-03, UX-01 |
| FEAT-02 | Gestión de usuarios | P1 | L | SEG-02, SEG-05 |
| FEAT-03 | Papelera | P1 | M | SEG-03 |
| FEAT-04 | Recuperar y cambiar contraseña | P1 | M | servicio de email |
| FEAT-05 | Carpetas y etiquetas | P2 | L | PERF-01 |
| FEAT-06 | Enlaces privados y con caducidad | P2 | L | D1, ALM-09 |
| FEAT-07 | Registro de actividad | P2 | M | FEAT-02 |
| FEAT-08 | Panel de uso | P2 | M | PERF-01 |
| FEAT-09 | Copiar en varios formatos | P2 | S | UX-01 |
| FEAT-10 | Reemplazar archivo | P3 | M | ALM-04 |
| FEAT-11 | Detección de duplicados | P3 | M | ALM-04 |
| FEAT-12 | Atajos de teclado | P3 | S | UX-01 |

## ✅ FEAT-01 · Selección múltiple

> Implementada con copiar, mover y eliminar. Como eliminar va a la papelera, es una sola operación (`POST /api/archivos/lote`) sin fallos parciales del proveedor.

**Como** admin **quiero** actuar sobre varios archivos a la vez.

- Casilla por fila, "seleccionar página" y rango con `Shift`.
- Barra: `3 seleccionados · Copiar enlaces · Eliminar · Cancelar`.
- `POST /api/archivos/bulk-delete { ids }`, máximo 50. Devuelve el resultado de cada uno; un fallo no detiene el resto.

- [ ] Si fallan 2 de 10, se eliminan 8 y se explican los 2.
- [ ] Al cambiar filtros se limpia la selección, para no borrar lo que no se ve.

## ✅ FEAT-02 · Gestión de usuarios

> Implementada en `/usuarios`, con enlace de un solo uso para copiar (48 h), sin email. La tabla `access_links` guarda solo el hash. Nadie puede cambiar su propio rol ni desactivarse. Las invitaciones sin aceptar se pueden eliminar.

Hoy solo puede existir un administrador y no hay forma de crear más cuentas, aunque el modelo ya tiene `role` y `active`.

- `/admin/usuarios`: tabla con nombre, email, rol, estado y último acceso.
- Crear con invitación por email; sin servicio de email, enlace de un solo uso para copiar.
- Cambiar rol, desactivar y reactivar.

| Acción | Visitante | USER | ADMIN |
|---|---|---|---|
| Ver y copiar | según D1 | ✔ | ✔ |
| Subir, renombrar, eliminar | — | — | ✔ |
| Usuarios, papelera, actividad | — | — | ✔ |

- [ ] No se puede desactivar ni degradar al último administrador, ni con dos peticiones a la vez.
- [ ] Desactivar corta el acceso en la siguiente petición.

## ✅ FEAT-03 · Papelera

> Implementada en `/papelera`. La limpieza a los 30 días no usa una tarea programada: se ejecuta cuando un admin abre la papelera o elimina algo, hasta 5 archivos cada vez.

- Columna `deleted_at DateTime?` con índice. Borrar la rellena; el listado la excluye.
- `/admin/papelera`: restaurar o eliminar definitivamente.
- Tarea diaria: tras 30 días, eliminar del proveedor y de la base de datos.
- Aviso con "Deshacer" de 8 segundos.
- Avisar de que, mientras esté en la papelera, **el enlace sigue funcionando** y ocupa cuota.

- [ ] Restaurar recupera el mismo enlace.
- [ ] Si falla el borrado definitivo, se reintenta al día siguiente.

## ✅ FEAT-04 · Contraseñas

> Implementada sin email: se cambia en `/cuenta`, y si se olvida, un administrador crea un enlace. `users.session_version` cierra las demás sesiones. La recuperación por email queda pendiente de un servicio de correo. `password_reset_tokens` sigue sin usarse.

La tabla `password_reset_tokens` existe pero nadie la usa: hoy, perder la contraseña del admin obliga a tocar la base de datos.

- "¿Olvidaste tu contraseña?" → email con enlace de un solo uso válido 30 minutos.
- Guardar el **hash** del token, no el token.
- Respuesta idéntica exista o no el email, y con límite de intentos.
- Cambiar contraseña desde el perfil, pidiendo la actual.
- Al cambiarla, cerrar las demás sesiones: `password_changed_at` comparado con la fecha del token.

- [ ] Un enlace usado o caducado se rechaza con un mensaje claro.

## ✅ FEAT-05 · Carpetas y etiquetas

> Carpetas implementadas; **faltan las etiquetas**. En vez de panel lateral, las carpetas aparecen sobre la lista, y se mueve desde el menú de cada archivo en vez de arrastrando. Buscar en la raíz busca en todo; dentro de una carpeta, en ella y sus subcarpetas.

Ahora "Folder" significa proveedor. Separar los conceptos: **origen** (dónde está) y **carpeta** (cómo se organiza).

```prisma
model Folder {
  id        Int      @id @default(autoincrement())
  name      String   @db.VarChar(100)
  parent_id Int?
  parent    Folder?  @relation("tree", fields: [parent_id], references: [id], onDelete: Restrict)
  children  Folder[] @relation("tree")
  files     File[]
}
model Tag { id Int @id @default(autoincrement()) name String @unique files File[] }
```

- Panel lateral, ruta de navegación, arrastrar para mover, máximo 5 niveles.
- Mover no cambia el enlace público.

- [ ] No se puede mover una carpeta dentro de sí misma.
- [ ] Borrar una carpeta con contenido pide elegir destino.

## FEAT-06 · Enlaces privados y con caducidad

- `visibility`: `PUBLIC` o `PRIVATE`. En S3, bucket privado y URL firmadas de corta duración.
- `/s/[token]` con caducidad, contraseña opcional y contador; se puede revocar.
- Primera versión solo para S3. Cloudinary y Vimeo tienen mecanismos propios, según plan; Mailchimp está pensado para archivos públicos.

- [ ] Un enlace revocado deja de abrir la página. Una URL firmada ya entregada vale hasta caducar (máximo 5 minutos).

## FEAT-07 · Registro de actividad

- `audit_log (id, user_id, action, file_id, details, created_at)`.
- Acciones: subir, renombrar, eliminar, restaurar, cambios de usuario, login fallido.
- `/admin/actividad` con filtros por usuario, acción y fecha. Conservar 180 días.

- [ ] Se puede responder "quién borró este archivo y cuándo".

## FEAT-08 · Panel de uso

- Total de archivos y espacio, por proveedor y por tipo.
- Los 10 más pesados y las subidas de los últimos 30 días.
- Estado de cada proveedor: configurado y respondiendo.
- Datos calculados de la base de datos; la cuota real solo donde haya API.

- [ ] Las sumas coinciden con el listado.

## FEAT-09 · Copiar en varios formatos

Menú: **URL · Markdown · HTML · Incrustar** (Vimeo). En Cloudinary, también tamaños: miniatura, mediano y original. Escapar el nombre al generar HTML y Markdown.

- [ ] Un nombre con comillas o `<` genera HTML válido.

## FEAT-10 · Reemplazar archivo

Subir una versión nueva conservando nombre y carpeta. En S3 y Cloudinary se puede mantener la URL, pero la caché puede mostrar la antigua un tiempo: avisarlo.

- [ ] Si falla la subida, el original queda intacto.

## FEAT-11 · Duplicados

Calcular SHA-256 en el navegador, en un worker y solo hasta 200 MB, y guardarlo en `checksum`. Si existe: "Ya tienes este archivo" → usar el existente o subir de todos modos.

- [ ] Detecta el mismo contenido con otro nombre.

## FEAT-12 · Atajos

`/` buscar · `U` subir · `G` cambiar vista · `F2` renombrar · `Supr` eliminar con confirmación · `?` ver atajos. Inactivos al escribir en un campo.

- [ ] La ayuda `?` los lista todos.

## Descartado por ahora

- **Edición de imágenes**: Cloudinary ya la ofrece por URL.
- **App móvil**: primero mejorar la web (`UX-07`).
- **Más proveedores**: antes, la interfaz común de `SEG-03`.
