# 03 — Bugs del listado

Todos comprobados ejecutando la app.

## ✅ BUG-01 · Las fechas son falsas — P0 · S

**Problema.** Todos los archivos muestran la hora de la visita. `date_updated_file` nunca se escribe (ni al crear ni al renombrar) y `useFilesPage.ts:27` pone `new Date()` cuando es nulo. Consecuencias: "Más recientes" y "Más antiguos" no ordenan nada fiable, y servidor y navegador pueden pintar horas distintas.

**Cambio**
- En el hook:

```ts
date_updated_file: f.date_updated_file ?? f.date_created_file,
```

- En `updateFileName`, guardar `date_updated_file: new Date()`.
- **No** usar `@updatedAt`: guardar la miniatura de Vimeo también cambiaría la fecha.
- `src/lib/format.ts` con `Intl.DateTimeFormat('es-BO', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/La_Paz' })`. Fijar la zona evita diferencias entre servidor y navegador. **Confirma** que Bolivia es la zona correcta; se dedujo del "BO" del nombre.

**Criterios de aceptación**
- [ ] Un archivo de ayer muestra la fecha de ayer, también tras recargar.
- [ ] Más recientes / más antiguos ordenan bien.
- [ ] Renombrar actualiza la fecha; completar una miniatura de Vimeo no.

## ✅ BUG-02 · Renombrar escribiendo en la tabla — P1 · M

**Problema.** Cada tecla modifica la lista real, que se filtra y ordena al momento:
- Buscando "Foto 7", borrar una letra hace **desaparecer la fila** a media edición.
- Con orden A-Z, la fila salta de sitio.
- Vaciar el nombre lo deja vacío, sin aviso.
- Si el servidor falla, queda en pantalla el nombre no guardado.
- Basta un clic accidental para editar, y no hay forma de deshacer.

**Cambio.** Componente `EditableName` con borrador local:
- Muestra texto. Lápiz, `F2` o menú → modo edición, con el texto seleccionado.
- `Enter` guarda, `Esc` cancela, salir del campo guarda si cambió.
- Vacío → "El nombre no puede estar vacío" y no se guarda.
- Actualización optimista: si falla, vuelve el anterior con aviso y "Reintentar".
- La lista solo cambia al confirmar.

**Criterios de aceptación**
- [ ] La fila no se mueve ni desaparece mientras se escribe.
- [ ] Con la red cortada, vuelve el nombre original y aparece un error.

## ✅ BUG-03 · No se puede renombrar antes de subir — P1 · S

**Problema.** El campo de un archivo pendiente parece editable pero ignora lo que se escribe: el cambio se aplica a `files`, y los pendientes están en `selectedFiles`. La intención era dejarlo en solo lectura, pero la condición (`selected && !url_file`) nunca se cumple porque `url_file` lleva una URL `blob:`.

**Cambio.** Permitirlo de verdad: guardar `displayName` en el elemento de la cola (`UX-05`) y enviarlo al registrar. La extensión no se edita.

**Criterios de aceptación**
- [ ] El nombre escrito antes de subir es el que se guarda.

## ✅ BUG-04 · "Mostrar más" y contador incorrectos — P1 · S

**Problema.** El botón compara con el total sin filtrar: aparece aunque no haya más resultados. El contador filtrado cuenta solo lo visible (máximo 10) y no reacciona al filtro de tipo.

**Cambio.** Separar pasos y derivar todo de `filtered`:

```ts
const filtered = useMemo(() => sortFiles(filterFiles(all, criteria), sortBy), [all, criteria, sortBy])
const visible = filtered.slice(0, visibleCount)
const hasMore = visibleCount < filtered.length
```

Reiniciar `visibleCount` al cambiar búsqueda, filtro u orden. Texto: "Mostrando 10 de 45 · 23 en total". `PERF-01` lleva después esta lógica al servidor.

**Criterios de aceptación**
- [ ] Con 1 resultado no aparece el botón.
- [ ] Filtrar por PNG con 5 archivos muestra 5.

## ✅ BUG-05 · Archivos invisibles — P2 · S

**Problema.** Un registro con carpeta fuera de la lista fija no se muestra nunca, ni con todos los filtros activos. Se cuenta en el total, así que los números no cuadran.

**Cambio.** Sin filtros activos, mostrar todo. Filtrar solo cuando el usuario elige proveedores. `SEG-06` evita crear carpetas inválidas.

**Criterios de aceptación**
- [ ] Un registro con carpeta desconocida aparece, con la etiqueta "Otro".

## ✅ BUG-06 · Tras registrarse parece que no hay sesión — P1 · S

**Problema.** El primer admin se registra y entra, pero la cabecera sigue mostrando "Login" y no aparecen los botones hasta recargar.

**Cambio.** En `RegisterForm`, llamar a `await update()` de `useSession()` antes de navegar, como ya hace el login. Mejor aún: obtener la sesión en el layout y pasarla con `<SessionProvider session={session}>`; así tampoco parpadean los botones al cargar. Eso vuelve dinámicas las páginas bajo ese layout, por lo que conviene hacerlo en el de `(home)`.

**Criterios de aceptación**
- [ ] Tras registrarse se ven el nombre y los botones sin recargar.

## ✅ BUG-07 · Tamaños pequeños como "0.00 MB" — P2 · S

**Problema.** Siempre se usa MB: un TXT de 2 KB aparece como `0.00 MB`.

**Cambio.** `formatBytes` único en `src/lib/format.ts`, con B, KB, MB y GB y formato español (`1,4 MB`).

**Criterios de aceptación**
- [ ] Test con 0, 512 B, 2 KB, 1,4 MB y 3 GB.

## ✅ BUG-08 · Detalles menores — P2 · S

- **Numeración inversa** (10, 9, 8…) que cambia al pulsar "Mostrar más": quitar la columna.
- **Copiar** dice "copiado" aunque falle: esperar la promesa. Sin HTTPS, `navigator.clipboard` no existe.
- **Descargar** abre el archivo en vez de bajarlo: el atributo `download` se ignora en otros dominios. Usar `fl_attachment` en Cloudinary y `ResponseContentDisposition` en S3. Ocultarlo en Vimeo, donde el enlace es una página.
- **Móvil** no muestra la miniatura de Vimeo; escritorio sí.
- **Iconos** con ruta relativa (`assets/…`): fallan fuera de `/`. Se resuelve en `UX-10`.
- **Borrar** permite doble clic: desactivar el botón con "Eliminando…".
