import 'server-only';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { S3Client, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { v2 as cloudinary } from 'cloudinary';
import { parseVimeoId, vimeoHeaders } from '@/lib/vimeo';
import { parseCloudinaryUrl } from './cloudinary-url';
import { parseS3Key } from './s3-url';

export interface StoredFile {
  name_folder_file: string;
  url_file: string;
  id_mailchimp: number | null;
}

export type RemoveResult = 'deleted' | 'not_found';

/** Error cuyo mensaje se puede mostrar al usuario. */
export class StorageError extends Error {}

const REMOTE_TIMEOUT_MS = 15_000;

function requireEnv(name: string, provider: string): string {
  const value = process.env[name];
  if (!value) throw new StorageError(`Falta la configuración de ${provider}`);
  return value;
}

async function removeFromServer(file: StoredFile): Promise<RemoveResult> {
  let fileName: string;
  try {
    fileName = path.basename(decodeURIComponent(new URL(file.url_file, 'http://localhost').pathname));
  } catch {
    throw new StorageError('La URL del archivo no es válida');
  }
  if (!fileName) throw new StorageError('La URL del archivo no es válida');

  try {
    await unlink(path.join(process.cwd(), 'public', 'assets', 'images', fileName));
    return 'deleted';
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return 'not_found';
    throw error;
  }
}

async function removeFromS3(file: StoredFile): Promise<RemoveResult> {
  const bucket = requireEnv('AWS_BUCKET_NAME', 'AWS S3');
  const key = parseS3Key(file.url_file, bucket);
  if (!key) throw new StorageError('El archivo no pertenece al bucket de S3 configurado');

  const s3 = new S3Client({
    region: requireEnv('AWS_REGION', 'AWS S3'),
    credentials: {
      accessKeyId: requireEnv('AWS_ACCESS_KEY_ID', 'AWS S3'),
      secretAccessKey: requireEnv('AWS_SECRET_ACCESS_KEY', 'AWS S3'),
    },
  });
  // S3 responde con éxito aunque el objeto ya no exista
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  return 'deleted';
}

async function removeFromCloudinary(file: StoredFile): Promise<RemoveResult> {
  const cloudName = requireEnv('CLOUDINARY_CLOUD_NAME', 'Cloudinary');
  const asset = parseCloudinaryUrl(file.url_file);
  if (!asset || asset.cloudName !== cloudName) {
    throw new StorageError('El archivo no pertenece a la cuenta de Cloudinary configurada');
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: requireEnv('CLOUDINARY_API_KEY', 'Cloudinary'),
    api_secret: requireEnv('CLOUDINARY_API_SECRET', 'Cloudinary'),
  });

  // Sin resource_type Cloudinary asume "image" y no encuentra videos, audios ni PDF
  const { result } = (await cloudinary.uploader.destroy(asset.publicId, {
    resource_type: asset.resourceType,
    invalidate: true,
  })) as { result?: string };

  if (result === 'ok') return 'deleted';
  if (result === 'not found') return 'not_found';
  throw new Error(`Respuesta inesperada de Cloudinary: ${result}`);
}

async function removeFromMailchimp(file: StoredFile): Promise<RemoveResult> {
  const apiKey = requireEnv('MAILCHIMP_API_KEY', 'Mailchimp');
  if (!file.id_mailchimp) throw new StorageError('El archivo no tiene identificador de Mailchimp');

  const res = await fetch(
    `https://${apiKey.split('-')[1]}.api.mailchimp.com/3.0/file-manager/files/${file.id_mailchimp}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Basic ${Buffer.from(`anystring:${apiKey}`).toString('base64')}` },
      signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
    }
  );
  if (res.status === 404) return 'not_found';
  if (!res.ok) throw new Error(`Mailchimp respondió ${res.status}`);
  return 'deleted';
}

async function removeFromVimeo(file: StoredFile): Promise<RemoveResult> {
  const token = requireEnv('VIMEO_ACCESS_TOKEN', 'Vimeo');
  const videoId = parseVimeoId(file.url_file);
  if (!videoId) throw new StorageError('La URL de Vimeo no es válida');

  const res = await fetch(`https://api.vimeo.com/videos/${videoId}`, {
    method: 'DELETE',
    headers: vimeoHeaders(token),
    signal: AbortSignal.timeout(REMOTE_TIMEOUT_MS),
  });
  if (res.status === 404) return 'not_found';
  if (!res.ok) throw new Error(`Vimeo respondió ${res.status}`);
  return 'deleted';
}

/**
 * Borra el archivo físico usando únicamente los datos guardados en la BD.
 * "not_found" cuenta como éxito: el registro ya se puede eliminar.
 */
export async function removeFromStorage(file: StoredFile): Promise<RemoveResult> {
  switch (file.name_folder_file) {
    case 'Server':
      return removeFromServer(file);
    case 'AWS S3':
      return removeFromS3(file);
    case 'Cloudinary':
      return removeFromCloudinary(file);
    case 'Mailchimp':
      return removeFromMailchimp(file);
    case 'Vimeo':
      return removeFromVimeo(file);
    default:
      throw new StorageError(`Almacenamiento desconocido: ${file.name_folder_file}`);
  }
}
