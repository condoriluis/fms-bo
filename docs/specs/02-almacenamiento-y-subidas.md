# 02 — Almacenamiento y subidas

## ✅ ALM-01 · "Server" no funciona en producción — P0 · S · depende de D2

**Problema (comprobado).** El archivo se guarda en `public/assets/images`, pero `next start` solo sirve lo que existía en `public/` al compilar: la subida dice "correcto" y el enlace da 404. En Vercel, además, el disco es de solo lectura y temporal. Y "Server" es el destino **predeterminado** (`useFilesPage.ts:39`). Con `next dev` sí funciona, por eso pasa inadvertido.

**Cambio recomendado (Vercel)**
1. Ofrecer "Server" solo si `ENABLE_SERVER_STORAGE=true`.
2. Predeterminado: el primer proveedor configurado (`ALM-07`).
3. Los registros antiguos de "Server" siguen visibles y se pueden borrar.

**Alternativa (servidor propio con disco persistente).** Guardar fuera de `public/`, en `UPLOAD_DIR`, y servir con `GET /api/files/[id]`, con `nosniff`, `Content-Disposition` y soporte de `Range` para audio y video.

**Criterios de aceptación**
- [ ] En producción, todo archivo que se anuncia como subido se abre.
- [ ] `POST /api/storage/server` responde 404 si no está habilitado.

## ✅ ALM-02 · Borrado incorrecto en Cloudinary — P0 · M

**Problema (lectura del código y del SDK instalado; pendiente de confirmar con una cuenta)**

| Caso | Qué ocurre |
|---|---|
| Videos, audios, PDF y ZIP | `destroy(publicId)` usa `resource_type: "image"` por defecto. No encuentra el archivo, la respuesta no se revisa, y se informa de éxito: **sigue ocupando cuota** |
| `foto.v2.jpg` | El id se corta en el primer punto y se pide borrar `files/foto`: **puede borrar otra imagen** |
| `mi foto.jpg` | Se pide borrar `files/mi%20foto`, sin decodificar: no coincide |

**Cambio**
- Guardar `storage_key` (public_id exacto que devuelve Cloudinary) y `resource_type` en la base de datos (`ALM-04`).
- `destroy(storage_key, { resource_type, invalidate: true })` y aceptar solo `result` igual a `ok` o `not found`; cualquier otro valor es error.
- Registros antiguos: deducir ambos de la URL (`/<cloud>/<tipo>/upload/v123/<public_id>.<ext>`), quitando solo la última extensión y aplicando `decodeURIComponent`. En `raw`, la extensión forma parte del id.

**Criterios de aceptación**
- [ ] Tests unitarios de la función que interpreta la URL con: imagen, video, raw, puntos, espacios, acentos y subcarpetas.
- [ ] Subir y borrar imagen, MP4 y PDF los elimina del panel de Cloudinary.

## ✅ ALM-03 · Colisiones de nombre — P1 · S

**Problema.** En "Server" (comprobado), dos `logo.png` se pisan. En Cloudinary el `public_id` es el nombre del archivo y las subidas firmadas sobrescriben por defecto (documentación): dos registros compartirían archivo y borrar uno rompería el otro. Los nombres sin letras latinas quedan vacíos.

**Cambio.** Función única `buildStorageKey(fileName)` para todos:

```ts
export function buildStorageKey(fileName: string) {
  const ext = fileName.split('.').pop()!.toLowerCase()
  const base = fileName.replace(/\.[^.]+$/, '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // canción → cancion
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'archivo'
  return { ext, key: `${base}-${crypto.randomUUID().slice(0, 8)}` }
}
```

En Cloudinary, firmar también `overwrite: false` (y enviarlo). En `raw`, el `public_id` debe incluir la extensión, o el PDF se descarga sin ella.

**Criterios de aceptación**
- [ ] Dos archivos con el mismo nombre conviven; borrar uno no afecta al otro.
- [ ] `日本.png` y `canción final.mp3` producen claves válidas.

## ✅ ALM-04 · Subidas sin archivos huérfanos — P1 · L

> Implementado de forma más simple: la tabla `pending_uploads` anota cada subida al empezar y se quita al registrar el archivo. Lo que queda más de 48 h se borra del proveedor, tras comprobar que no está en `files` (papelera incluida). La limpieza se ejecuta cuando un admin sube, elimina o abre la papelera. No recoge lo que quedó suelto antes de este cambio.

**Problema.** Se sube primero y se registra después. Si el registro falla o se cierra la pestaña, el archivo queda en el proveedor sin que nadie lo sepa. En Vimeo, un video creado cuya subida falla también se queda.

**Cambio.** Registrar antes de subir:

```
1. POST /api/uploads            → valida, crea registro PENDING, devuelve { id, firma }
2. Navegador → proveedor        → sube con progreso
3. POST /api/uploads/:id/complete → el servidor confirma que existe y pasa a READY
   DELETE /api/uploads/:id      → cancelar: borra remoto y registro
```

Esquema (requiere `CAL-01`):

```prisma
enum FileStatus { PENDING READY }

model File {
  // …
  storage_key   String?
  resource_type String?
  size_file     BigInt
  status        FileStatus @default(READY) // los existentes quedan listos
  created_by    Int?
}
```

- El listado solo muestra `READY`.
- Tarea diaria que elimina los `PENDING` de más de 24 h y su archivo remoto. En Vercel, Cron protegido con `CRON_SECRET`.
- En el paso 3, comprobar con `HeadObject` (S3), la Admin API (Cloudinary) o la API de Vimeo. No fiarse del cliente.

**Criterios de aceptación**
- [ ] Cerrar la pestaña a mitad de subida no deja nada tras la limpieza.
- [ ] El cliente no puede marcar como listo un archivo que no existe.

## ALM-05 · Límites de tamaño — P1 · S

**Problema**
- No hay control de tamaño antes de subir.
- Mailchimp y Server pasan por la función: en Vercel el máximo es 4,5 MB, pero la interfaz promete 10 MB en Mailchimp.
- `size_file` es `Int` (máximo 2,1 GB): un video mayor se sube entero y después falla el registro (comprobado con 3 GB).

**Cambio.** Un único mapa de proveedores (`src/lib/storage/providers.ts`):

| Proveedor | Máximo | Tipos |
|---|---|---|
| AWS S3 | 5 GB (límite de un solo PUT) | Todos los permitidos |
| Cloudinary | Configurable; 100 MB según el texto actual de la app | Imagen, video, audio, PDF, ZIP |
| Mailchimp | 4 MB en Vercel; 10 MB en servidor propio | Imagen, PDF, TXT, ZIP |
| Vimeo | Cuota de la cuenta | Solo video |

- El cliente valida al elegir archivo y destino; el servidor valida de nuevo.
- `size_file` pasa a `BigInt`; convertir a `Number` al serializar, porque JSON no admite BigInt.

**Criterios de aceptación**
- [ ] Un archivo demasiado grande se rechaza **antes** de subir, indicando el límite.
- [ ] Un archivo de 3 GB se puede registrar.

## ✅ ALM-06 · Una sola lista de formatos — P1 · S

**Problema.** Hay cuatro listas que se contradicen: el `accept` del input, `allowedTypes` del hook, la de la ruta Server y los textos de ayuda. Resultado: se rechazan ZIP de Windows, WAV y M4A que la interfaz anuncia. S3 promete "todos los formatos sin restricción", y no es cierto.

**Cambio.** `src/lib/storage/formats.ts` con extensión, MIME canónico, alias y categoría:

```ts
export const FORMATS = [
  { ext: 'zip', mime: 'application/zip', aliases: ['application/x-zip-compressed'], kind: 'archive' },
  { ext: 'm4a', mime: 'audio/mp4', aliases: ['audio/x-m4a'], kind: 'audio' },
  { ext: 'wav', mime: 'audio/wav', aliases: ['audio/x-wav', 'audio/wave'], kind: 'audio' },
  // …
] as const
```

- De ella salen el `accept`, la validación, los textos, los filtros y los iconos.
- Si el navegador deja `file.type` vacío (puede pasar con `.mkv`), deducirlo por extensión.
- Guardar siempre el MIME canónico: elimina las conversiones de ZIP repartidas por el código.

**Criterios de aceptación**
- [ ] Todo formato anunciado se acepta en ese proveedor.
- [ ] No queda ninguna otra lista de tipos en `src/`.

## ✅ ALM-07 · Mostrar solo proveedores configurados — P1 · S

**Problema.** Se ofrecen los cinco aunque falten credenciales; el fallo llega después de elegir y pulsar subir.

**Cambio.** `getAvailableProviders()` en el servidor revisa las variables y pasa la lista a la página, **solo nombres, nunca valores**. Crear el cliente de S3 bajo demanda y no al cargar el módulo.

**Criterios de aceptación**
- [ ] Sin `VIMEO_ACCESS_TOKEN`, Vimeo no aparece como destino, aunque sí como filtro si ya hay archivos suyos.
- [ ] Sin ningún proveedor: aviso "Configura un almacenamiento" en lugar del botón de subir.

## ✅ ALM-08 · Progreso, cancelación y errores reales — P1 · M

**Problema.** El porcentaje se calcula y se guarda, pero **nunca se muestra** (`const [, setUploadingProgress]`). No se puede cancelar. Los errores se descartan en un `catch` vacío y el usuario solo ve "No se pudieron subir: …". Se sube de uno en uno.

**Cambio**
- Estado por archivo: `en cola → subiendo (%) → procesando → listo | error (motivo) | cancelado`.
- Identificar por `id_temp`, no por nombre.
- `sendWithProgress` acepta `AbortSignal`.
- Hasta 3 subidas en paralelo.
- Reintentar solo los fallidos, conservando el destino.
- `beforeunload` avisa si hay subidas activas.
- Vimeo: reanudar desde `Upload-Offset` tras un corte. Hoy se envía todo en un solo PATCH y un fallo obliga a empezar de cero.

La parte visual está en `UX-05`.

**Criterios de aceptación**
- [ ] Con red lenta se ve avanzar el porcentaje de cada archivo.
- [ ] Cancelar detiene la transferencia y deja los demás en marcha.
- [ ] El error muestra el motivo ("Supera los 100 MB"), no un texto genérico.

## ALM-09 · Permisos públicos en S3 — P2 · S

**Problema (documentación de AWS; no probado).** La firma exige `ACL: public-read`. Los buckets creados desde abril de 2023 traen las ACL desactivadas y rechazan esa subida.

**Cambio.** Quitar la ACL de la firma y la cabecera `x-amz-acl`. Dar lectura pública mediante política del bucket sobre `uploads/*` o, mejor, bucket privado con URL firmadas (`FEAT-06`). Documentar el CORS necesario en el README: `PUT` desde el dominio de la app y cabecera `Content-Type`.

**Antes de aplicarlo** revisa cómo está configurado tu bucket: si hoy depende de la ACL, quitarla sin añadir la política dejaría inaccesibles los archivos nuevos.
