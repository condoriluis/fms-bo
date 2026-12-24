import 'server-only';
import type { StorageFolder } from '@/lib/uploads';

/**
 * "Server" guarda en public/, que `next start` no sirve para archivos nuevos y
 * que en Vercel es de solo lectura. Por eso hay que habilitarlo expresamente.
 */
export const isServerStorageEnabled = () => process.env.ENABLE_SERVER_STORAGE === 'true';

/** Proveedores a los que se puede subir. Solo devuelve nombres, nunca credenciales. */
export function getAvailableProviders(): StorageFolder[] {
  const env = process.env;
  const available: Array<[StorageFolder, boolean]> = [
    ['Cloudinary', !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)],
    ['AWS S3', !!(env.AWS_REGION && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_BUCKET_NAME)],
    ['Mailchimp', !!env.MAILCHIMP_API_KEY],
    ['Vimeo', !!env.VIMEO_ACCESS_TOKEN],
    ['Server', isServerStorageEnabled()],
  ];
  return available.filter(([, ok]) => ok).map(([name]) => name);
}
