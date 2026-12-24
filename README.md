# FMS-BO — File Manager System

Plataforma web para la gestión y almacenamiento de archivos con múltiples proveedores cloud.

## Stack

| Tecnología | Uso |
|---|---|
| Next.js 16 + TypeScript | Framework (App Router) |
| NextAuth v5 + bcrypt | Autenticación con JWT |
| Prisma ORM + PostgreSQL | Base de datos (Supabase) |
| Tailwind CSS v4 + shadcn/ui | Estilos y componentes |
| AWS S3 / Cloudinary / Mailchimp / Vimeo | Almacenamiento de archivos |
| react-hook-form + zod | Formularios y validación |
| sonner | Notificaciones |
| next-themes | Tema claro / oscuro |

## Instalación

Requiere Node 20.9 o superior y PostgreSQL.

```bash
git clone https://github.com/condoriluis/fms-bo.git
cd fms-bo
npm install
cp .env.example .env   # Configurar variables de entorno
npx prisma migrate deploy   # Crea las tablas en una base de datos vacía
npm run dev
```

Abre `/register` para crear el administrador.

## Base de datos

Los cambios de esquema se hacen con migraciones (`prisma/migrations`). En desarrollo:

```bash
npx prisma migrate dev
```

En producción se aplican solas: el build de Vercel ejecuta `scripts/migrate-on-deploy.mjs` antes de publicar.

- La primera vez comprueba que las tablas existentes tienen la estructura esperada (tablas y columnas).
- Si hay diferencias, no puede conectar o la migración falla, el despliegue se cancela y sigue publicada la versión anterior. El log del build lo indica con `[migraciones]` y el motivo.
- Los despliegues de prueba (Preview) no modifican la base de datos.
- La base de producción es anterior a las migraciones y tiene otros tipos (`files.id_file` es `BIGINT`; `size_file` e `id_mailchimp`, texto). En `$queryRaw` usa `src/lib/files/sql.ts`. El CI repite las pruebas con esos tipos (`tests/e2e/legacy-schema.sql`).
- Cada migración debe ser compatible con la versión ya publicada, que sigue funcionando mientras se aplica.

No usar `prisma db push` ni `prisma migrate reset` en producción.

## Administrador

Hay **un solo administrador**, que se crea en `/register`. Después esa página deja de existir. Los archivos se ven sin iniciar sesión; el login solo hace falta para gestionarlos.

Si olvida la contraseña, puede elegir otra en `/recuperar` con su email y el valor de `SETUP_TOKEN`.

## Variables de entorno

| Variable | Necesaria | Uso |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Sí | PostgreSQL. La segunda, sin pooler, es para las migraciones |
| `AUTH_SECRET` | Sí | Firma de las sesiones |
| `SETUP_TOKEN` | En producción | Registrar al administrador y recuperar su acceso. Mínimo 16 caracteres al azar |
| `NEXT_PUBLIC_SITE_URL` | No | Dirección pública del sitio |
| `AWS_REGION`, `AWS_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Para S3 | |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Para Cloudinary | |
| `MAILCHIMP_API_KEY` | Para Mailchimp | |
| `VIMEO_ACCESS_TOKEN` | Para Vimeo | Permisos de subir, editar y eliminar videos |
| `ENABLE_SERVER_STORAGE` | No | Guardar en el propio servidor; solo funciona con `npm run dev` |

Solo se puede subir a los proveedores que tengan sus credenciales configuradas.

## Proveedores

| Proveedor | Máximo por archivo |
|---|---|
| AWS S3, Vimeo | 2 GB |
| Cloudinary | 100 MB |
| Mailchimp | 4 MB en Vercel, 10 MB en un servidor propio |

El navegador sube directamente a S3, así que el bucket necesita CORS: `PUT` desde el dominio de la app con las cabeceras que envía la subida (`*` si no se quieren enumerar). Añadir `GET` permite que **Descargar** guarde el archivo; sin él, se abre en otra pestaña.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run build` | Build producción |
| `npm run start` | Servidor producción |
| `npm run lint` | Linter |
| `npm run typecheck` | Comprobar tipos |
| `npm test` | Tests de unidad |
| `npm run test:e2e` | Tests en navegador, después de `npm run build`. **Vacían** la base de `TEST_DATABASE_URL`, cuyo nombre debe terminar en `_test` y tener las migraciones aplicadas |

## Licencia

MIT
