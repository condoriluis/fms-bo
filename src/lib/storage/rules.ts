import { formatByMime, type FileKind } from './formats';

export const STORAGE_FOLDERS = ['Server', 'AWS S3', 'Cloudinary', 'Mailchimp', 'Vimeo'] as const;
export type StorageFolder = (typeof STORAGE_FOLDERS)[number];

export interface ProviderOption {
  name: StorageFolder;
  maxBytes: number;
}

const MB = 1024 * 1024;

/** `size_file` es Int en la BD: un archivo mayor se subiría y no se podría registrar. */
export const MAX_DB_BYTES = 2_147_483_647;

const VERCEL_BODY_BYTES = 4 * MB;

/** En Vercel, lo que pasa por la función no puede superar 4,5 MB. */
export function getMaxBytes(folder: StorageFolder, onVercel: boolean): number {
  switch (folder) {
    case 'Mailchimp':
      return onVercel ? VERCEL_BODY_BYTES : 10 * MB;
    case 'Server':
      return onVercel ? VERCEL_BODY_BYTES : 100 * MB;
    case 'Cloudinary':
      return 100 * MB; // máximo de Cloudinary en una sola petición
    default:
      return MAX_DB_BYTES;
  }
}

const KINDS: Record<StorageFolder, readonly FileKind[]> = {
  Server: ['image', 'audio', 'document', 'archive'],
  'AWS S3': ['image', 'video', 'audio', 'document', 'archive'],
  Cloudinary: ['image', 'video', 'audio', 'document', 'archive'],
  Mailchimp: ['image', 'audio', 'document', 'archive'],
  Vimeo: ['video'],
};

export const formatLimit = (bytes: number) =>
  bytes >= 1024 * MB ? `${Math.round(bytes / (1024 * MB))} GB` : `${Math.round(bytes / MB)} MB`;

/** Motivo por el que un archivo no se puede subir a un proveedor, o null si se puede. */
export function getUploadIssue(
  provider: ProviderOption,
  file: { mime: string; size: number }
): string | null {
  const format = formatByMime(file.mime);
  if (!format) return 'Formato no permitido';
  if (!KINDS[provider.name].includes(format.kind)) {
    return provider.name === 'Vimeo'
      ? 'Vimeo solo acepta videos'
      : `${provider.name} no acepta este tipo de archivo`;
  }
  if (file.size <= 0) return 'El archivo está vacío';
  if (file.size > provider.maxBytes) {
    return `Supera el máximo de ${formatLimit(provider.maxBytes)} de ${provider.name}`;
  }
  return null;
}
