'use client';

import { ChevronRight, Folder, FolderInput, MoreVertical, Pencil, Trash2 } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { childrenOf, pathTo, type Cover, type FolderItem } from '@/lib/folders/tree';
import { countFiles, plural } from '@/lib/labels';
import { cn } from '@/lib/utils';
import { FileThumbnail } from './FileThumbnail';

const linkClass =
  'cursor-pointer rounded-sm outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 max-md:min-h-11';

export function Breadcrumb({ folders, current, onOpen }: { folders: FolderItem[]; current: number; onOpen: (id: number | null) => void }) {
  const parents = pathTo(folders, current).slice(0, -1);
  return (
    <nav aria-label="Ruta de carpetas">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {[{ id: null, name: 'Archivos' }, ...parents].map((folder) => (
          <li key={folder.id ?? 'root'} className="flex min-w-0 items-center gap-1">
            <button type="button" className={`max-w-48 truncate ${linkClass}`} onClick={() => onOpen(folder.id)}>{folder.name}</button>
            <ChevronRight aria-hidden className="size-3.5 shrink-0" />
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Portada con los archivos más recientes: cuatro en mosaico, o solo uno si hay menos. */
function FolderCover({ covers }: { covers: Cover[] }) {
  const shown = covers.length === 4 ? covers : covers.slice(0, 1);
  return (
    <span aria-hidden className="flex aspect-video items-center justify-center overflow-hidden border-b bg-muted">
      {shown.length ? (
        <span className={cn('grid size-full gap-px', shown.length > 1 && 'grid-cols-2 grid-rows-2')}>
          {shown.map((cover) => (
            <FileThumbnail key={cover.url_file} file={cover} size={shown.length > 1 ? 240 : 480} plain className="min-h-0" />
          ))}
        </span>
      ) : (
        <Folder className="size-10 fill-current/15 text-muted-foreground/60" />
      )}
    </span>
  );
}

/** Carpeta donde está un archivo, para las listas que mezclan varias. */
export function Place({ name }: { name: string | undefined }) {
  if (!name) return null;
  return (
    <span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground" title={`En la carpeta ${name}`}>
      <Folder aria-hidden className="size-3 shrink-0" />
      <span className="truncate">{name}</span>
    </span>
  );
}

interface FolderListProps {
  folders: FolderItem[];
  parent: number | null;
  canEdit: boolean;
  onOpen: (id: number) => void;
  onRename: (folder: FolderItem) => void;
  onMove: (folder: FolderItem) => void;
  onDelete: (folder: FolderItem) => void;
}

function summary(folders: FolderItem[], folder: FolderItem) {
  const inside = childrenOf(folders, folder.id).length;
  return inside ? `${plural(inside, 'carpeta', 'carpetas')} · ${countFiles(folder.files)}` : countFiles(folder.files);
}

export function FolderList({ folders, parent, canEdit, onOpen, onRename, onMove, onDelete }: FolderListProps) {
  const items = childrenOf(folders, parent);
  if (!items.length) return null;
  return (
    <ul aria-label="Carpetas" className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((folder) => (
        <li key={folder.id} className="relative min-w-0 overflow-hidden rounded-lg border bg-card transition-colors hover:border-foreground/25 hover:bg-muted/40">
          <button
            type="button"
            data-folder-id={folder.id}
            title={folder.name}
            onClick={() => onOpen(folder.id)}
            className="block w-full cursor-pointer rounded-lg text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            <FolderCover covers={folder.covers} />
            <span className={cn('flex min-w-0 items-center gap-2.5 p-3', canEdit && 'pr-11 max-md:pr-12')}>
              <Folder aria-hidden className="size-5 shrink-0 fill-current/15 text-muted-foreground max-sm:hidden" />
              <span className="min-w-0">
                <span className="block truncate font-medium">{folder.name}</span>
                <span className="block truncate text-xs text-muted-foreground">{summary(folders, folder)}</span>
              </span>
            </span>
          </button>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="absolute right-1 bottom-3 max-md:bottom-2 max-md:size-11" aria-label={`Más acciones de la carpeta ${folder.name}`}>
                  <MoreVertical />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-md:min-w-56">
                <DropdownMenuItem onSelect={() => onRename(folder)}><Pencil /> Renombrar</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => onMove(folder)}><FolderInput /> Mover</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => onDelete(folder)}><Trash2 /> Eliminar</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </li>
      ))}
    </ul>
  );
}
