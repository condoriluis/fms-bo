'use client';

import { CheckSquare, Copy, Download, ExternalLink, Eye, FolderInput, MoreVertical, Pencil, Share2, Trash2 } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui';
import { fullName, type FileItem } from '@/lib/files/types';
import type { Selection } from '../hooks/useSelection';
import { copyText } from '../utils';

export interface FileHandlers {
  selection: Selection;
  canEdit: boolean;
  onPreview: (file: FileItem) => void;
  onRename: (file: FileItem) => void;
  onMove: (file: FileItem) => void;
  onDelete: (file: FileItem) => void;
}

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
          <DropdownMenuItem asChild>
            <a href={file.url_file} download={name} target="_blank" rel="noopener noreferrer">
              <Download /> Descargar
            </a>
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
