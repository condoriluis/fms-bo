import type { UploadFile } from '@/lib/constants/typeFile';
import { canonicalMime } from '@/lib/storage/formats';

export interface FileCriteria {
  search: string;
  type: string;
  folders: Record<string, boolean>;
}

export function filterFiles(files: UploadFile[], { search, type, folders }: FileCriteria) {
  const query = search.trim().toLowerCase();
  // Una carpeta desconocida solo se oculta si el usuario está filtrando por carpeta
  const allFolders = Object.values(folders).every(Boolean);

  return files.filter(
    (file) =>
      file.name_file.toLowerCase().includes(query) &&
      (type === 'all' || canonicalMime(file.type_file) === type) &&
      (allFolders || folders[file.name_folder_file] === true)
  );
}

const time = (file: UploadFile) => new Date(file.date_updated_file).getTime();

export function sortFiles(files: UploadFile[], sortBy: string) {
  const compare: Record<string, (a: UploadFile, b: UploadFile) => number> = {
    newest: (a, b) => time(b) - time(a),
    oldest: (a, b) => time(a) - time(b),
    largest: (a, b) => b.size_file - a.size_file,
    smallest: (a, b) => a.size_file - b.size_file,
    'a-z': (a, b) => a.name_file.localeCompare(b.name_file, 'es'),
    'z-a': (a, b) => b.name_file.localeCompare(a.name_file, 'es'),
  };
  return [...files].sort(compare[sortBy] ?? (() => 0));
}
