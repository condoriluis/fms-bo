# FMS-BO — File Manager System

Plataforma web para la gestión y almacenamiento de archivos con múltiples proveedores cloud.

## Stack

| Tecnología | Uso |
|---|---|
| Next.js 16 + TypeScript | Framework (App Router) |
| NextAuth v5 + bcrypt | Autenticación con JWT |
| Prisma ORM + PostgreSQL | Base de datos (Supabase) |
| Tailwind CSS v4 + shadcn/ui | Estilos y componentes |
| AWS S3 / Cloudinary / Mailchimp | Almacenamiento de archivos |
| react-hook-form + zod | Formularios y validación |
| sonner + motion | Notificaciones y animaciones |
| next-themes | Tema claro / oscuro |

## Instalación

```bash
git clone https://github.com/condoriluis/fms-bo.git
cd fms-bo
npm install
cp .env.example .env   # Configurar variables de entorno
npx prisma migrate deploy   # Crea las tablas en una base de datos vacía
npm run dev
```

## Base de datos

Los cambios de esquema se hacen con migraciones (`prisma/migrations`). En desarrollo:

```bash
npx prisma migrate dev
```

**Base de datos que ya tenía tablas** (creada antes de existir las migraciones). Solo la primera vez, con una copia de seguridad hecha y `DATABASE_URL` y `DIRECT_URL` apuntando a ella:

1. Comparar, sin modificar nada:

```bash
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel prisma/schema.prisma
```

La única diferencia esperada es la tabla `login_attempts` y el valor por defecto de `users.role`. Si aparece algo más, hay que revisarlo antes de seguir.

2. Marcar las tablas existentes como ya creadas:

```bash
npx prisma migrate resolve --applied 0_init
```

3. Aplicar lo que falta:

```bash
npx prisma migrate deploy
```

No usar `prisma db push` ni `prisma migrate reset` en producción.

## Variables de entorno

Ver `.env.example` para todas las variables requeridas. Incluye conexión a PostgreSQL, claves de AWS S3, Cloudinary, Mailchimp, Vimeo y `AUTH_SECRET`.

`SETUP_TOKEN` se pide al registrar el primer administrador. En producción es obligatorio; si ya hay un administrador, no hace falta.

Solo se puede subir a los proveedores que tengan sus credenciales configuradas. El almacenamiento local ("Server") está desactivado salvo con `ENABLE_SERVER_STORAGE=true`, y solo funciona con `npm run dev`.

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
| `npm run format` | Formatear código |
| `npm run db:seed` | Poblar base de datos |

## Licencia

MIT
