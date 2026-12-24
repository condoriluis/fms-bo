# 08 — Calidad y despliegue

## ✅ CAL-01 · Migraciones de base de datos — P1 · S · bloquea otras tareas

**Problema.** No hay carpeta `prisma/migrations`. El README no explica cómo crear las tablas: quien siga la instalación llega a una app sin base de datos. Tampoco hay historial de cambios.

**Cambio.** Crear una migración inicial igual a lo que ya existe.

```bash
mkdir -p prisma/migrations/0_init
```

```bash
npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0_init/migration.sql
```

En la base de datos **existente**, antes de marcarla como aplicada, comprobar que coincide con el esquema. Este comando solo compara:

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma --exit-code
```

Si no hay diferencias:

```bash
npx prisma migrate resolve --applied 0_init
```

A partir de ahí, `prisma migrate dev` en local y `prisma migrate deploy` al desplegar. Hacer copia de seguridad antes. **No** usar `migrate reset` ni `db push` en producción.

Los cuatro pasos se probaron con PostgreSQL local.

- [ ] Una base de datos vacía queda lista con `prisma migrate deploy`.
- [ ] La de producción conserva sus datos y figura al día.

## ✅ CAL-02 · Tests — P1 · M

Hoy no hay ninguno. Empezar por lo que ya ha fallado:

| Nivel | Herramienta | Qué cubrir |
|---|---|---|
| Unidad | Vitest | `formatBytes`, fechas, `parseVimeoId`, clave de almacenamiento, URL de Cloudinary, filtros y orden, esquemas zod |
| API | Vitest + PostgreSQL | Matriz de permisos (sin sesión / USER / inactivo / ADMIN) en cada ruta; borrado con proveedor simulado que falla |
| Extremo a extremo | Playwright | Registro, login, subir, renombrar, filtrar, eliminar; escritorio y móvil |
| Accesibilidad | `@axe-core/playwright` | Portada, login y diálogos, en ambos temas |

Las pruebas E2E deben usar `next build && next start`: el fallo de `ALM-01` **no se ve** con `next dev`. Los proveedores externos se simulan interceptando la red.

- [ ] Cada spec de error corregida incluye el test que lo habría detectado.

## ✅ CAL-03 · Integración continua — P1 · S

`.github/workflows/ci.yml` en cada PR y en la rama principal: `npm ci` → `prisma generate` → en paralelo `lint`, `tsc --noEmit`, tests y `build` con PostgreSQL como servicio. `npm audit --omit=dev --audit-level=critical` y Dependabot semanal.

Activar además la protección de la rama principal en GitHub; sin ella, el CI avisa pero no impide fusionar.

- [ ] Un PR con error de tipos o tests no se puede fusionar.

## ✅ CAL-04 · No ocultar errores de tipos — P1 · S

`next.config.ts` tiene `typescript: { ignoreBuildErrors: true }`. El proyecto **hoy no tiene errores**, así que se puede quitar sin más. Añadir `"typecheck": "tsc --noEmit"`.

- [ ] Un error de tipos rompe el build.

## ✅ CAL-05 · Limpieza — P2 · S

> Falta subir `eslint-config-next` y validar las variables al arrancar.

| Qué | Motivo |
|---|---|
| `.eslintrc.json` | Lo sustituye `eslint.config.mjs` |
| `.lintstagedrc.mjs` | Usa `next lint`, retirado en Next 16, y no hay hook que lo lance. Arreglar con `eslint --fix` y husky, o quitar |
| `prettier` | `npm run format` lo usa sin declararlo |
| `eslint-config-next@15.3.0` | Debe ir con la versión de Next; revisar avisos nuevos al subirla |
| Scripts `build:registry*` y `tsconfig.scripts.json` | Apuntan a `src/scripts`, que no existe, y a `pnpm` |
| `prisma/seed.ts`, `db:seed` | Solo imprimen un mensaje. Convertir en datos de ejemplo para desarrollo |
| `FileService.ts` y `lib/file-service.ts` | Dos servicios para lo mismo: unir en `src/lib/files/` |
| `setChoosingFolder` | Estado que nadie lee |
| `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`, `MAILCHIMP_LIST_ID` | En `.env.example`, sin uso en el código |
| Variables de entorno | Validar con zod al arrancar; `NEXT_PUBLIC_SITE_URL` sin definir produce URL `undefined/…` |

- [ ] Todos los scripts de `package.json` funcionan.

## ✅ CAL-06 · Metadatos — P2 · S

- `robots.ts` anuncia un `sitemap.xml` que da 404: quitarlo (la app es interna).
- `alternates.canonical: '/'` en el layout raíz hace que todas las páginas digan ser la portada: moverlo a la portada.
- Títulos propios en login y registro, y descripción real en lugar de repetir el nombre.

- [ ] Cada página tiene título y ninguna referencia da 404.

## CAL-07 · Errores visibles para el equipo — P2 · S

La mayoría de rutas usan `catch {}` y descartan la causa: si una subida falla en producción no queda rastro.

- Auxiliar `apiError(err, contexto)`: registra detalle con ruta, usuario (id) y un `requestId`; al cliente, mensaje genérico y ese `requestId`.
- No registrar claves, firmas, contraseñas ni URL firmadas.
- No reenviar al cliente mensajes internos de Mailchimp y Vimeo, como ocurre ahora.
- Opcional: Sentry.

- [ ] Todo 500 deja una línea localizable por `requestId`.

## ✅ CAL-08 · Documentación — P2 · S

> Falta el archivo `LICENSE`: lo debe añadir el titular.

README:
- Requisitos (Node 20.9 o superior, PostgreSQL).
- Paso de migraciones y creación del primer admin en `/register`.
- Tabla de variables: cuáles son obligatorias y cuáles por proveedor.
- Configuración de cada proveedor: CORS y permisos de S3, permisos del token de Vimeo.
- Límites por proveedor y diferencias entre Vercel y servidor propio.
- Vimeo falta en la tabla del stack.
- Añadir `LICENSE`: el README dice MIT, pero el archivo no existe.

- [ ] Alguien sin contexto arranca el proyecto solo con el README.

## Definición de terminado

Para cualquier spec:
- [ ] Cumple sus criterios de aceptación.
- [ ] `lint`, `typecheck`, tests y `build` correctos.
- [ ] Probado en claro y oscuro, a 390 px y 1366 px, y con teclado si toca la interfaz.
- [ ] Permisos comprobados en el servidor si toca la API.
- [ ] README y `.env.example` al día si cambia la configuración.
