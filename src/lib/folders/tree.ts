import type { FileItem } from '@/lib/files/types';

/** Lo necesario para mostrar la miniatura de un archivo. */
export type Cover = Pick<FileItem, 'name_folder_file' | 'type_file' | 'url_file' | 'thumbnail_vimeo_file'>;

export interface FolderItem {
  id: number;
  name: string;
  parent_id: number | null;
  /** Archivos directos, sin contar los de la papelera ni los de subcarpetas. */
  files: number;
  /** Imágenes y videos más recientes, para la portada. */
  covers: Cover[];
}

type Node = Pick<FolderItem, 'id' | 'name' | 'parent_id'>;

export const MAX_DEPTH = 5;

const byName = (a: Node, b: Node) => a.name.localeCompare(b.name, 'es', { numeric: true });

export const childrenOf = <T extends Node>(folders: T[], id: number | null): T[] =>
  folders.filter((f) => f.parent_id === id).sort(byName);

/** Desde la raíz hasta la carpeta, incluida. Vacío si no existe. */
export function pathTo<T extends Node>(folders: T[], id: number | null): T[] {
  const path: T[] = [];
  let current = folders.find((f) => f.id === id);
  while (current && !path.includes(current)) {
    path.unshift(current);
    const parent: number | null = current.parent_id;
    current = folders.find((f) => f.id === parent);
  }
  return path;
}

/** Niveles que ocupa la carpeta con sus subcarpetas; 1 si no tiene. */
function heightOf(folders: Node[], id: number): number {
  return 1 + Math.max(0, ...childrenOf(folders, id).map((child) => heightOf(folders, child.id)));
}

/** Motivo por el que no puede estar ahí, o null. `id` es null si aún no existe. */
export function getPlacementIssue(folders: Node[], id: number | null, parentId: number | null): string | null {
  const path = pathTo(folders, parentId);
  if (parentId !== null && !path.length) return 'La carpeta de destino ya no existe';
  if (id !== null && path.some((f) => f.id === id)) return 'Una carpeta no puede estar dentro de sí misma';
  if (path.length + (id === null ? 1 : heightOf(folders, id)) > MAX_DEPTH) return `Máximo ${MAX_DEPTH} niveles de carpetas`;
  return null;
}

/** Todas las carpetas en orden de árbol, con su nivel. */
export function flattenTree<T extends Node>(folders: T[], parent: number | null = null, level = 0): Array<{ folder: T; level: number }> {
  return childrenOf(folders, parent).flatMap((folder) => [
    { folder, level },
    ...flattenTree(folders, folder.id, level + 1),
  ]);
}
