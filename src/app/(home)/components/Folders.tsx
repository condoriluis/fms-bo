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
import { childrenOf, pathTo, type FolderItem } from '@/lib/folders/tree';
import { countFiles, plural } from '@/lib/labels';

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
    <ul aria-label="Carpetas" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((folder) => (
        <li key={folder.id} className="flex min-w-0 items-center rounded-lg border bg-card pr-1 hover:bg-muted/40">
          <button
            type="button"
            data-folder-id={folder.id}
            title={folder.name}
            onClick={() => onOpen(folder.id)}
            className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-3 text-left text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Folder aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            <span className="min-w-0">
              <span className="block truncate font-medium">{folder.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{summary(folders, folder)}</span>
            </span>
          </button>
          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={`Más acciones de la carpeta ${folder.name}`}>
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
