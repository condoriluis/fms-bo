import { z } from 'zod';
import { canonicalMime, formatByMime, getExtension, isActiveContent } from '@/lib/storage/formats';
import { MAX_DB_BYTES, STORAGE_FOLDERS, type StorageFolder } from '@/lib/storage/rules';
import { parseS3Key } from '@/lib/storage/s3-url';

export const mimeSchema = z
  .string()
  .refine((v) => formatByMime(v) !== null, 'Formato no permitido')
  .transform(canonicalMime);

const nameSchema = z.string().trim().min(1, 'El nombre no puede estar vacío').max(200, 'Máximo 200 caracteres');

export const idSchema = z.number().int().positive().max(MAX_DB_BYTES);

export const createFileSchema = z.object({
  name_file: nameSchema,
  name_folder_file: z.enum(STORAGE_FOLDERS),
  extension_file: z
    .string()
    .regex(/^[a-z0-9]{1,10}$/i, 'Extensión inválida')
    .refine((v) => !isActiveContent(v), 'Extensión no permitida'),
  type_file: mimeSchema,
  size_file: z.number().int().positive().max(MAX_DB_BYTES),
  url_file: z.url({ protocol: /^https?$/ }).max(2048),
  id_mailchimp: z.number().int().positive().nullish(),
  folder_id: idSchema.nullish(),
});

export const updateFileSchema = z
  .object({
    id_file: idSchema,
    name_file: nameSchema.optional(),
    folder_id: idSchema.nullable().optional(),
  })
  .refine((v) => v.name_file !== undefined || v.folder_id !== undefined, 'No hay cambios');

const idsSchema = z.array(idSchema).min(1).max(1000, 'Máximo 1000 archivos a la vez');

export const bulkSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('trash'), ids: idsSchema }),
  z.object({ action: z.literal('restore'), ids: idsSchema }),
  z.object({ action: z.literal('move'), ids: idsSchema, folder_id: idSchema.nullable() }),
]);

export const signUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(1000)
    .refine((v) => !isActiveContent(getExtension(v)), 'Extensión no permitida'),
  mimeType: mimeSchema,
  size: z.number().int().positive(),
});

/** La URL registrada debe pertenecer al proveedor indicado. */
export function isProviderUrl(
  folder: StorageFolder,
  value: string,
  env: { bucket?: string; cloudName?: string; siteUrl?: string }
): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (folder === 'Server') {
    return !!env.siteUrl && url.origin === new URL(env.siteUrl).origin;
  }
  if (url.protocol !== 'https:') return false;
  switch (folder) {
    case 'AWS S3':
      return !!env.bucket && parseS3Key(value, env.bucket) !== null;
    case 'Cloudinary':
      return url.hostname === 'res.cloudinary.com' && url.pathname.startsWith(`/${env.cloudName}/`);
    case 'Vimeo':
      return /(^|\.)vimeo\.com$/.test(url.hostname);
    default:
      return true; // Mailchimp usa varios dominios de CDN
  }
}
