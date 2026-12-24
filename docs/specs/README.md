# Specs de mejora — FMS-BO

Auditoría y plan de trabajo del repositorio en el commit `d005f16` (24-12-2026).
**Estado:** Fase 1 implementada. El resto son especificaciones pendientes.
El diagnóstico describe la app **antes** de la Fase 1.

| # | Documento | Contenido |
|---|---|---|
| 00 | [Diagnóstico](./00-diagnostico.md) | Qué se probó, resultados y lista completa de hallazgos |
| 01 | [Seguridad y permisos](./01-seguridad-y-permisos.md) | Roles, borrado, sesiones, login, dependencias, cabeceras |
| 02 | [Almacenamiento y subidas](./02-almacenamiento-y-subidas.md) | Server, S3, Cloudinary, Mailchimp, Vimeo, huérfanos |
| 03 | [Bugs del listado](./03-bugs-del-listado.md) | Fechas, renombrado, filtros, paginación, contador |
| 04 | [UI / UX](./04-ui-ux.md) | Rediseño de la pantalla, subida, móvil, textos, estados |
| 05 | [Accesibilidad](./05-accesibilidad.md) | WCAG 2.2 AA: teclado, etiquetas, contraste, HTML válido |
| 06 | [Rendimiento](./06-rendimiento.md) | Paginación en servidor, miniaturas, fuentes, BD caída |
| 07 | [Funcionalidades nuevas](./07-funcionalidades-nuevas.md) | Selección múltiple, usuarios, papelera, carpetas, etc. |
| 08 | [Calidad y despliegue](./08-calidad-y-despliegue.md) | Migraciones, tests, CI, limpieza, README |

## Cómo leer cada spec

- **ID** (`SEG-01`, `BUG-03`…): úsalo en commits y tareas.
- **Prioridad**: P0 urgente · P1 importante · P2 mejora · P3 deseable.
- **Esfuerzo**: S (un archivo o dos) · M (varios archivos) · L (varias capas o cambia la base de datos).
- **Criterios de aceptación**: la tarea termina cuando todos se cumplen.

## Orden recomendado

Cada fase puede publicarse por separado.

### Fase 1 — Urgente (P0) · ✅ implementada
1. `SEG-01` actualizar Next.js y next-auth (vulnerabilidades críticas).
2. `SEG-02` exigir ADMIN en todas las rutas de storage.
3. `SEG-03` borrar por `id`, nunca por la URL que manda el navegador.
4. `ALM-01` dejar de ofrecer "Server" donde no funciona.
5. `ALM-02` corregir el borrado en Cloudinary.
6. `BUG-01` mostrar las fechas reales.

Notas de la implementación:
- **Sin cambios en la base de datos.** `ALM-02` deduce el tipo y el id de la URL guardada; `storage_key` y `resource_type` quedan para `ALM-04`.
- Se adelantó lo mínimo de `ALM-07` (ofrecer solo proveedores configurados) y de `SEG-05` (el servidor consulta rol y estado en cada operación). En ambas queda el resto.
- El borrado en S3 y Cloudinary se probó con servidores simulados. Falta confirmarlo con cuentas reales, y también Mailchimp y Vimeo.

### Fase 2 — Estabilidad (P1)
`CAL-01` (migraciones) va primero: lo necesitan las tareas que cambian la base de datos.
Después: resto de `SEG`, `ALM-03` a `ALM-08`, `BUG-02` a `BUG-06`, `CAL-02` y `CAL-03`.

### Fase 3 — Experiencia (P1/P2)
`UX-01` a `UX-12`, `A11Y-01` a `A11Y-08` y `PERF-01` a `PERF-06`.
Empieza por `UX-01` (unificar componentes): evita corregir lo mismo tres veces.

### Fase 4 — Producto (P2/P3)
`FEAT-01` en adelante, según la necesidad del negocio.

## Decisiones que necesitan tu respuesta

| # | Pregunta | Recomendación | Afecta a |
|---|---|---|---|
| D1 | ¿El listado debe ser público? Hoy cualquiera sin cuenta ve todos los archivos y enlaces. El código lo comenta como intencional ("público"). | Privado por defecto; compartir archivo a archivo con `FEAT-06` | SEG-04 |
| D2 | ¿Dónde se despliega? Los comentarios del código apuntan a Vercel. | En Vercel, retirar "Server" | ALM-01 |
| D3 | ¿Qué puede hacer el rol `USER`? | Solo ver, copiar y descargar | SEG-02, FEAT-02 |
| D4 | ¿Idioma de la interfaz? Hoy mezcla español e inglés. | Español | UX-02 |

Las specs están escritas suponiendo la recomendación.
