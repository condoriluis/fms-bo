import type { File as FileModel } from '@prisma/client';
import { countFiles } from '@/lib/labels';

/** Archivo en el navegador: al pasar por JSON las fechas llegan como texto. */
export type FileItem = Omit<FileModel, 'date_created_file' | 'date_updated_file' | 'deleted_at'> & {
  date_created_file: Date | string;
  date_updated_file: Date | string | null;
  deleted_at: Date | string | null;
};

/** Días que un archivo pasa en la papelera antes de eliminarse. */
export const TRASH_DAYS = 30;

export const fileDate = (file: FileItem) => file.date_updated_file ?? file.date_created_file;

/** «Foto.png», o «3 archivos». */
export const filesLabel = (files: FileItem[]) =>
  files.length === 1 ? `«${fullName(files[0]!)}»` : countFiles(files.length);

export const fullName = (file: Pick<FileItem, 'name_file' | 'extension_file'>) => {
  const ext = file.extension_file.replace(/^\./, '');
  return ext ? `${file.name_file}.${ext}` : file.name_file;
};
