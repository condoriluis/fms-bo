import 'server-only';
import { getMaxBytes, type ProviderOption, type StorageFolder } from './rules';

/**
 * "Server" guarda en public/, que `next start` no sirve para archivos nuevos y
 * que en Vercel es de solo lectura. Por eso hay que habilitarlo expresamente.
 */
export const isServerStorageEnabled = () => process.env.ENABLE_SERVER_STORAGE === 'true';

export const getProvider = (name: StorageFolder): ProviderOption => ({
  name,
  maxBytes: getMaxBytes(name, !!process.env.VERCEL),
});

/** Proveedores a los que se puede subir. Solo devuelve nombres y límites, nunca credenciales. */
export function getAvailableProviders(): ProviderOption[] {
  const env = process.env;
  const available: Array<[StorageFolder, boolean]> = [
    ['Cloudinary', !!(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET)],
    ['AWS S3', !!(env.AWS_REGION && env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY && env.AWS_BUCKET_NAME)],
    ['Mailchimp', !!env.MAILCHIMP_API_KEY],
    ['Vimeo', !!env.VIMEO_ACCESS_TOKEN],
    ['Server', isServerStorageEnabled()],
  ];
  return available.filter(([, ok]) => ok).map(([name]) => getProvider(name));
}
