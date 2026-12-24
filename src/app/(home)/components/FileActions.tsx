'use client';

import { CheckSquare, Code, Copy, Download, ExternalLink, Eye, FolderInput, MoreVertical, Pencil, Share2, Trash2 } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { toHtml } from '@/lib/files/embed';
import { fullName, type FileItem } from '@/lib/files/types';
import type { Selection } from '../hooks/useSelection';
import { copyText, downloadFile } from '../utils';

export interface FileHandlers {
  selection: Selection;
  canEdit: boolean;
  onPreview: (file: FileItem) => void;
  onRename: (file: FileItem) => void;
  onMove: (file: FileItem) => void;
  onDelete: (file: FileItem) => void;
}

/** En Vimeo el enlace es una página, no el video. */
export const canDownload = (file: FileItem) => file.name_folder_file !== 'Vimeo';

/** Teclas sobre el archivo enfocado: F2 renombra y Supr elimina, con confirmación. */
export const fileKeys = (file: FileItem, { canEdit, onRename, onDelete }: FileHandlers) => (event: React.KeyboardEvent) => {
  if (!canEdit) return;
  if (event.key === 'F2') onRename(file);
  if (event.key === 'Delete') onDelete(file);
};

export function FileActions({ file, selection, canEdit, onPreview, onRename, onMove, onDelete }: { file: FileItem } & FileHandlers) {
  const name = fullName(file);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="flex shrink-0 items-center justify-end">
      <Button
        variant="ghost"
        size="icon"
        className="max-md:size-11"
        aria-label={`Copiar enlace de ${name}`}
        title="Copiar enlace"
        onClick={() => copyText(file.url_file)}
      >
        <Copy />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="max-md:size-11" aria-label={`Más acciones de ${name}`}>
            <MoreVertical />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="max-md:min-w-56">
          <DropdownMenuItem onSelect={() => onPreview(file)}>
            <Eye /> Ver
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <a href={file.url_file} target="_blank" rel="noopener noreferrer">
              <ExternalLink /> Abrir en otra pestaña
            </a>
          </DropdownMenuItem>
          {canDownload(file) && (
            <DropdownMenuItem onSelect={() => void downloadFile(file)}>
              <Download /> Descargar
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => void copyText(toHtml(file), 'HTML copiado', 'No se pudo copiar')}>
            <Code /> Copiar como HTML
          </DropdownMenuItem>
          {canShare && (
            <DropdownMenuItem
              onSelect={() => navigator.share({ title: name, url: file.url_file }).catch(() => undefined)}
            >
              <Share2 /> Compartir
            </DropdownMenuItem>
          )}
          {canEdit && (
            <>
              <DropdownMenuItem onSelect={() => selection.toggle(file.id_file)}>
                <CheckSquare /> {selection.has(file.id_file) ? 'Quitar de la selección' : 'Seleccionar'}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onRename(file)}>
                <Pencil /> Renombrar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onMove(file)}>
                <FolderInput /> Mover a carpeta
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => onDelete(file)}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
