import type { FileKind } from '@/lib/storage/formats';
import { STORAGE_FOLDERS, type StorageFolder } from '@/lib/storage/rules';

/** Criterios del listado. Viven en la URL: se comparten y sobreviven a recargar. */
export interface FilesQuery {
  /** Carpeta abierta; null es la raíz. */
  folderId: number | null;
  q: string;
  kind: FileKind | null;
  /** Proveedores donde está el archivo. */
  folders: StorageFolder[];
  sort: SortKey;
}

export const KINDS = [
  { value: 'image', slug: 'imagen', label: 'Imagen' },
  { value: 'video', slug: 'video', label: 'Video' },
  { value: 'audio', slug: 'audio', label: 'Audio' },
  { value: 'document', slug: 'documento', label: 'Documento' },
  { value: 'archive', slug: 'comprimido', label: 'Comprimido' },
] as const satisfies ReadonlyArray<{ value: FileKind; slug: string; label: string }>;

export const SORTS = [
  { value: 'recientes', label: 'Más recientes' },
  { value: 'antiguos', label: 'Más antiguos' },
  { value: 'nombre', label: 'Nombre A-Z' },
  { value: 'nombre-desc', label: 'Nombre Z-A' },
  { value: 'pesados', label: 'Más pesados' },
  { value: 'livianos', label: 'Más livianos' },
] as const;
export type SortKey = (typeof SORTS)[number]['value'];

export const DEFAULT_QUERY: FilesQuery = { folderId: null, q: '', kind: null, folders: [], sort: 'recientes' };

/** Tolerante: un valor desconocido en la URL se ignora en lugar de fallar. */
export function parseFilesQuery(params: URLSearchParams): FilesQuery {
  const folders = (params.get('origen') ?? '').split(',');
  const folderId = /^[1-9]\d{0,8}$/.test(params.get('carpeta') ?? '') ? Number(params.get('carpeta')) : null;
  return {
    folderId,
    q: (params.get('q') ?? '').replace(/\0/g, '').trim().slice(0, 200),
    kind: KINDS.find((k) => k.slug === params.get('tipo'))?.value ?? null,
    folders: STORAGE_FOLDERS.filter((f) => folders.includes(f)),
    sort: SORTS.find((s) => s.value === params.get('orden'))?.value ?? DEFAULT_QUERY.sort,
  };
}

/** Forma única: dos consultas iguales dan siempre el mismo texto. */
export function toSearchParams({ folderId, q, kind, folders, sort }: FilesQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (folderId) params.set('carpeta', String(folderId));
  if (q) params.set('q', q);
  if (kind) params.set('tipo', KINDS.find((k) => k.value === kind)!.slug);
  if (folders.length) params.set('origen', folders.join(','));
  if (sort !== DEFAULT_QUERY.sort) params.set('orden', sort);
  return params;
}

export const hasFilters = ({ q, kind, folders }: FilesQuery) => !!q || !!kind || folders.length > 0;
