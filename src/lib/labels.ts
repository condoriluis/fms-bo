import type { StorageFolder } from '@/lib/storage/rules';

/** Solo cambia la etiqueta: el valor guardado en la BD es el mismo. */
export const folderLabel = (folder: string) => (folder === 'Server' ? 'Servidor' : folder);

const FOLDER_COLORS: Record<string, string> = {
  'AWS S3': 'bg-orange-500',
  Cloudinary: 'bg-blue-500',
  Mailchimp: 'bg-yellow-500',
  Vimeo: 'bg-sky-400',
  Server: 'bg-emerald-500',
};
export const folderColor = (folder: string) => FOLDER_COLORS[folder] ?? 'bg-muted-foreground';

export const FOLDER_HINT: Record<StorageFolder, string> = {
  Cloudinary: 'Imágenes, videos, audio, PDF, ZIP y TXT',
  'AWS S3': 'Imágenes, videos, audio, PDF, ZIP y TXT',
  Mailchimp: 'Imágenes, audio, PDF, ZIP y TXT',
  Vimeo: 'Solo videos',
  Server: 'Imágenes, audio, PDF, ZIP y TXT',
};

export const roleLabel = (role: string) => (role === 'ADMIN' ? 'Administrador' : 'Usuario');

export const plural = (count: number, one: string, many: string) =>
  `${count.toLocaleString('es')} ${count === 1 ? one : many}`;
export const countFiles = (count: number) => plural(count, 'archivo', 'archivos');
