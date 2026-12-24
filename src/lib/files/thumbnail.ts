import type { FileItem } from './types';

const CLOUDINARY = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/(image|video)\/upload\/)(.+)$/;

type Source = Pick<FileItem, 'type_file' | 'url_file' | 'thumbnail_vimeo_file'>;

/** Imágenes que pueden servir de miniatura, por orden de preferencia. */
export function thumbnailUrls({ type_file, url_file, thumbnail_vimeo_file }: Source, size: number): string[] {
  const [, base, kind, path] = CLOUDINARY.exec(url_file) ?? [];
  if (type_file.startsWith('image/')) {
    return kind === 'image' ? [`${base}c_limit,w_${size},h_${size},f_auto,q_auto/${path}`, url_file] : [url_file];
  }
  if (!type_file.startsWith('video/')) return [];
  if (thumbnail_vimeo_file) return [thumbnail_vimeo_file];
  if (kind !== 'video') return [];
  const frame = `${path!.replace(/\.[^./]+$/, '')}.jpg`;
  // Al segundo 1 se evita el fundido inicial en negro; si el video es más corto, su primer fotograma.
  // `so_auto` elegiría mejor, pero Cloudinary lo rechaza en videos grandes
  return ['so_1', 'so_0'].map((offset) => `${base}${offset},c_limit,w_${size},h_${size},q_auto/${frame}`);
}
