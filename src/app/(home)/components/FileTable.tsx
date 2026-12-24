import { ArrowDown, ArrowUp } from 'lucide-react';
import { fileDate, fullName, type FileItem } from '@/lib/files/types';
import type { SortKey } from '@/lib/files/query';
import { formatBytes, formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { FileActions, fileKeys, type FileHandlers } from './FileActions';
import { FileThumbnail, isProcessing } from './FileThumbnail';
import { FolderTag } from './FolderTag';
import { Place } from './Folders';
import { SelectAll, SelectFile } from './Selection';

interface FileTableProps extends FileHandlers {
  items: FileItem[];
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  placeOf: (file: FileItem) => string | undefined;
}

interface SortHeaderProps {
  label: string;
  asc: SortKey;
  desc: SortKey;
  /** Orden que se aplica en el primer clic. */
  first: SortKey;
  sort: SortKey;
  onSort: (sort: SortKey) => void;
  className?: string;
}

function SortHeader({ label, asc, desc, first, sort, onSort, className }: SortHeaderProps) {
  const active = sort === asc ? 'ascending' : sort === desc ? 'descending' : 'none';
  const Icon = active === 'ascending' ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active} className={cn('px-3 font-medium', className)}>
      <button
        type="button"
        onClick={() => onSort(active === 'none' ? first : sort === asc ? desc : asc)}
        className="inline-flex h-10 cursor-pointer items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {label}
        <Icon aria-hidden className={cn('size-3.5', active === 'none' && 'invisible')} />
      </button>
    </th>
  );
}

/** En móvil la tabla se reduce a una columna de dos líneas; no hay una vista aparte. */
export function FileTable({ items, sort, onSort, placeOf, ...handlers }: FileTableProps) {
  const { selection, canEdit } = handlers;
  // En móvil las casillas solo aparecen al empezar a seleccionar, para no quitar sitio al nombre
  const boxClass = selection.selected.length ? 'w-11 pl-1' : 'w-11 pl-1 max-md:hidden';
  return (
    <div className="rounded-lg border bg-card">
      <table className="w-full text-sm md:table-fixed">
        <caption className="sr-only">Lista de archivos</caption>
        <thead className="z-10 bg-card text-left text-muted-foreground shadow-[0_1px_0_var(--border)] max-md:sr-only md:sticky md:top-14 [&_th:first-child]:rounded-tl-lg [&_th:last-child]:rounded-tr-lg">
          <tr>
            {canEdit && <th scope="col" className={boxClass}><SelectAll total={items.length} selection={selection} /></th>}
            <SortHeader label="Nombre" asc="nombre" desc="nombre-desc" first="nombre" sort={sort} onSort={onSort} />
            <th scope="col" className="w-36 px-3 font-medium max-md:w-0">Origen</th>
            <SortHeader
              label="Tamaño" asc="livianos" desc="pesados" first="pesados" sort={sort} onSort={onSort}
              className="hidden w-28 lg:table-cell"
            />
            <SortHeader
              label="Modificado" asc="antiguos" desc="recientes" first="recientes" sort={sort} onSort={onSort}
              className="w-36 max-md:w-0"
            />
            <th scope="col" className="w-24"><span className="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((file) => (
            <tr key={file.id_file} className={cn('border-b last:border-0 hover:bg-muted/40', selection.has(file.id_file) && 'bg-muted/60')}>
              {canEdit && <td className={boxClass}><SelectFile file={file} selection={selection} /></td>}
              <td className="px-3 py-2 max-md:w-full max-md:max-w-0">
                <button
                  type="button"
                  data-file-id={file.id_file}
                  onClick={() => handlers.onPreview(file)}
                  onKeyDown={fileKeys(file, handlers)}
                  title={fullName(file)}
                  className="flex w-full min-w-0 cursor-pointer items-center gap-3 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  <FileThumbnail file={file} size={80} className="size-10 shrink-0 rounded-md" />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0">
                      <span className="truncate font-medium">{file.name_file}</span>
                      <span className="shrink-0 text-muted-foreground">
                        {file.extension_file && `.${file.extension_file.replace(/^\./, '')}`}
                      </span>
                    </span>
                    <span className="max-md:hidden"><Place name={placeOf(file)} /></span>
                    {isProcessing(file) && <span className="text-xs text-muted-foreground">Vimeo lo está procesando</span>}
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground md:hidden">
                      <FolderTag folder={file.name_folder_file} />
                      <span aria-hidden>·</span>
                      <span className="truncate">
                        {formatBytes(file.size_file)} · {formatDate(fileDate(file))}
                      </span>
                    </span>
                  </span>
                </button>
              </td>
              <td className="hidden px-3 md:table-cell"><FolderTag folder={file.name_folder_file} /></td>
              <td className="hidden px-3 tabular-nums lg:table-cell">{formatBytes(file.size_file)}</td>
              <td className="hidden px-3 tabular-nums md:table-cell" title={formatDateTime(fileDate(file))}>
                {formatDate(fileDate(file))}
              </td>
              <td className="w-24 pr-2"><FileActions file={file} {...handlers} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
