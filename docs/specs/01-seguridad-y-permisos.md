# 01 — Seguridad y permisos

## ✅ SEG-01 · Actualizar dependencias vulnerables — P0 · S

**Problema.** `next@16.0.7` y `next-auth@5.0.0-beta.31` tienen avisos críticos. En Next hay ejecución remota de código sin autenticación en el optimizador de imágenes con SVG ([GHSA-2464-fhr4-w9xw](https://github.com/advisories/GHSA-2464-fhr4-w9xw)) y con AVIF ([GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4)). En next-auth, comprobaciones de sesión que pueden fallar en abierto ([GHSA-8fpg-xm3f-6cx3](https://github.com/advisories/GHSA-8fpg-xm3f-6cx3)). No se ha analizado cuáles son explotables en esta app: se actualiza y punto.

**Cambio** (esta combinación compiló en la prueba):

```bash
npm i next@^16.5.3 react@^19.3.1 react-dom@^19.3.1 next-auth@5.0.0-beta.32 zod@^4.6.7 @aws-sdk/client-s3@latest @aws-sdk/s3-request-presigner@latest
```

```bash
npm rm aws-sdk @supabase/ssr @supabase/supabase-js @mailchimp/mailchimp_marketing shadcn
```

```bash
npm i clsx @radix-ui/react-slot
```

- Los paquetes retirados no se importan en ningún sitio. `shadcn` es una CLI: se usa con `npx`.
- `clsx` y `@radix-ui/react-slot` se importan pero no están declarados; hoy funcionan por casualidad.
- **No** ejecutar `npm audit fix --force`: saltaría a Prisma 8. Las altas que quedan (cadena de Prisma, `lodash`, `source-map-js`) se tratan aparte.

**Criterios de aceptación**
- [ ] `npm audit --omit=dev` sin críticas.
- [ ] `tsc`, `lint` y `build` correctos.
- [ ] Probados a mano: registro, login, salir, subir, renombrar y borrar.

## ✅ SEG-02 · Exigir ADMIN en todas las rutas de storage — P0 · S

**Problema.** Las cinco rutas de `src/app/api/storage/*` solo comprueban que haya sesión. Un `USER` puede subir, firmar subidas y borrar archivos ajenos. La interfaz además lo invita: `FileTable.tsx` y `FileGrid.tsx` muestran papelera y edición con `user` en vez de `isAdmin`. Al borrar, primero se elimina el archivo (200) y luego se rechaza el registro (403), así que **se pierde el archivo**.

Hoy el riesgo es latente: la app no tiene forma de crear usuarios `USER`, solo se crean a mano en la base de datos. Debe estar resuelto antes de `FEAT-02`.

**Cambio.** Una única función, `src/lib/auth-guard.ts`:

```ts
import 'server-only'
import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { db } from '@/lib/db'

type Guard =
  | { ok: true; user: { id: number; role: 'ADMIN' | 'USER' } }
  | { ok: false; response: NextResponse }

const deny = (error: string, status: number): Guard =>
  ({ ok: false, response: NextResponse.json({ error }, { status }) })

export async function requireUser(role?: 'ADMIN'): Promise<Guard> {
  const session = await auth()
  const id = Number(session?.user?.id)
  if (!Number.isSafeInteger(id) || id <= 0) return deny('Debes iniciar sesión', 401)

  // Se consulta la BD: el token puede tener un rol antiguo (SEG-05)
  const user = await db.user.findUnique({
    where: { id },
    select: { id: true, role: true, active: true },
  })
  if (!user?.active) return deny('Debes iniciar sesión', 401)
  if (role && user.role !== role) return deny('No tienes permiso', 403)
  return { ok: true, user }
}
```

Uso en cada handler:

```ts
const guard = await requireUser('ADMIN')
if (!guard.ok) return guard.response
```

En la interfaz, pasar `canEdit: boolean` a tabla y cuadrícula en lugar de `user`.

**Criterios de aceptación**
- [ ] Sin sesión → 401; `USER` → 403; `ADMIN` → funciona. En las 5 rutas de storage y en `/api/archivos`.
- [ ] Un `USER` no ve papelera, ni "Agregar archivos", ni nombres editables.
- [ ] Test automático que recorre todas las rutas con los tres casos.

## ✅ SEG-03 · Borrar por `id`, no por URL — P0 · M

**Problema.** El navegador envía `fileUrl` o `idMailchimp` y el servidor borra lo que diga, sin comprobar que esté en la base de datos ni que la URL sea del bucket. Permite borrar cualquier objeto de S3 o cualquier video de la cuenta de Vimeo. Además el borrado son dos llamadas del cliente: si la segunda falla, queda a medias.

**Cambio**
1. Nuevo `DELETE /api/archivos/[id]`: aplica `requireUser('ADMIN')`, lee el registro, borra en el proveedor **a partir de los datos guardados** y luego borra el registro.
2. Mover cada borrado a `src/lib/storage/<proveedor>.ts` con esta interfaz:

```ts
export interface StorageProvider {
  remove(file: StoredFile): Promise<'deleted' | 'not_found'> // lanza si falla
}
```

3. `not_found` cuenta como éxito, como ya hacen Mailchimp y Vimeo.
4. Eliminar los `DELETE` de `/api/storage/*` y el `switch` de `handleDelete`.

**Criterios de aceptación**
- [ ] El cliente hace una sola petición y solo envía el `id`.
- [ ] Si el proveedor falla, el registro se conserva y se muestra el motivo.
- [ ] Repetir un borrado ya hecho devuelve 404, sin error 500.

## ↩️ SEG-04 · Acceso al listado — P1 · S · depende de D1

> Revertido: el dueño decidió que el listado sea público. Se mantiene fuera de los buscadores.

**Problema.** `/` y `GET /api/archivos` entregan todo a cualquiera, y `robots.ts` permite indexarlo.

**Cambio (si se decide privado).**
- `page.tsx`: sin sesión → `redirect('/login')`.
- `GET /api/archivos`: `requireUser()`.
- `robots.ts`: `disallow: '/'`.

La comprobación va en cada página y ruta; un `proxy.ts` de Next puede redirigir por comodidad, pero no debe ser la única barrera.

**Aviso.** Esto oculta el listado, no los archivos: los objetos de S3 son `public-read` y sus URL seguirían abiertas. Hacerlos privados es `FEAT-06`.

**Criterios de aceptación**
- [ ] Sin sesión: `/` redirige y la API da 401.

## ✅ SEG-05 · Sesiones que respeten cambios de rol y bajas — P1 · S

**Problema.** El JWT guarda el rol del momento del login. Un usuario desactivado o degradado conserva acceso hasta que caduque (30 días por defecto).

**Cambio.** `requireUser` (SEG-02) consulta la base de datos en cada operación. Además, `session: { strategy: 'jwt', maxAge: 60 * 60 * 24 * 7 }` y quitar los callbacks duplicados de `auth.config.ts`, que `auth.ts` sobrescribe.

**Criterios de aceptación**
- [ ] Al poner `active = false`, la siguiente petición da 401.
- [ ] Al pasar de ADMIN a USER, la siguiente subida da 403.

## ✅ SEG-06 · Validar todo lo que entra — P1 · M

**Problema**
- `POST /api/archivos` acepta `javascript:` como URL (acaba en un `href`), carpetas inexistentes y tipos no textuales.
- Un JSON mal formado da 500, porque `req.json()` está fuera del `try`.
- "Server" se fía del MIME que declara el cliente y guarda `.html` y `.svg` dentro de `public/`.
- La firma de S3 acepta cualquier `contentType`, incluido `text/html`.

**Cambio.** `src/lib/validations/file.ts`:

```ts
export const STORAGE = ['Server', 'AWS S3', 'Cloudinary', 'Mailchimp', 'Vimeo'] as const

export const createFileSchema = z.object({
  name_file: z.string().trim().min(1).max(200),
  name_folder_file: z.enum(STORAGE),
  extension_file: z.string().regex(/^[a-z0-9]{1,10}$/i),
  type_file: z.enum(ALLOWED_MIME),
  size_file: z.number().int().positive(),
  url_file: z.url({ protocol: /^https$/ }),
  id_mailchimp: z.number().int().positive().nullish(),
})
export const renameSchema = z.object({ name_file: z.string().trim().min(1).max(200) })
```

- Comprobar que el host de `url_file` corresponde al proveedor (`res.cloudinary.com/<cloud>`, `<bucket>.s3…`, `vimeo.com`, el de Mailchimp). Permitir `http://localhost` solo en desarrollo.
- Una sola lista `ALLOWED_MIME` con su extensión, compartida por cliente y servidor (ver `ALM-06`). SVG y HTML fuera.
- Donde los bytes pasan por el servidor (Server, Mailchimp), comprobar la firma del archivo (primeros bytes), no solo el nombre.
- Auxiliar `parseBody(req, schema)` que responde 400 tanto ante JSON roto como ante datos inválidos.

**Criterios de aceptación**
- [ ] `javascript:`, carpeta desconocida, JSON roto y extensión `html` → 400.
- [ ] Un HTML renombrado a `.png` se rechaza en Server y Mailchimp.

## ✅ SEG-07 · Proteger el login — P1 · M

**Problema.** Intentos ilimitados, y el tiempo de respuesta delata si un email existe (109 ms frente a 9 ms).

**Cambio**
- Tabla `login_attempts (key, count, window_start)` en PostgreSQL: máximo 5 fallos por email + IP y 20 por IP cada 15 minutos. Un contador en memoria no sirve en Vercel. Aplicarlo **dentro de `authorize`**: la ruta de next-auth se puede llamar sin pasar por `loginAction`.
- Si el usuario no existe, comparar igualmente contra un hash fijo.
- Mensaje único: "Email o contraseña incorrectos". Al bloquear: "Demasiados intentos. Prueba en 15 minutos".

**Criterios de aceptación**
- [ ] El sexto intento fallido se bloquea aunque la contraseña sea correcta.
- [ ] La diferencia de tiempo entre email existente e inexistente es inferior a 20 ms de mediana.

## ✅ SEG-08 · Registro del primer admin — P1 · S

**Problema**
- En un despliegue nuevo, el primero que abra `/register` se queda con la cuenta de administrador.
- Dos registros simultáneos pueden crear dos administradores: se comprueba y después se inserta.
- Los emails distinguen mayúsculas.
- `role` vale `ADMIN` por defecto en el esquema: un alta que lo olvide crea un administrador.
- El login acepta 6 caracteres como mínimo y el registro exige 8.

**Cambio**
- Variable `SETUP_TOKEN`, pedida en el formulario y comparada en el servidor.
- Comprobar e insertar en una transacción `Serializable`.
- `z.string().trim().toLowerCase()` antes de validar el email, en login y registro. Migrar los existentes a minúsculas, revisando antes si hay duplicados.
- `@default(USER)` en `User.role`.
- En login, exigir solo que la contraseña no esté vacía. Máximo de 72 bytes en el registro (límite de bcrypt).

**Criterios de aceptación**
- [ ] Sin `SETUP_TOKEN` correcto no se crea la cuenta.
- [ ] Dos registros en paralelo crean un solo administrador.
- [ ] `ADMIN@example.com` entra en la cuenta `admin@example.com`.

## ✅ SEG-09 · Cabeceras de seguridad — P2 · S

**Cambio** en `next.config.ts`: `poweredByHeader: false` y `headers()` con:

| Cabecera | Valor |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Strict-Transport-Security` | `max-age=31536000` (solo producción) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Content-Security-Policy-Report-Only` | permitir lo propio, imágenes/medios/iframes de los proveedores y `player.vimeo.com`, y conexiones a S3, Cloudinary y Vimeo |

La CSP empieza en modo informe: así se descubren los hosts reales de subida de Vimeo antes de bloquear nada.

**Criterios de aceptación**
- [ ] Vistas previas y subidas de los proveedores funcionan sin avisos antes de activar la CSP.
