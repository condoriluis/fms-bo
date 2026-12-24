'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Download, ExternalLink, Loader2, Pencil, Trash2 } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui';
import { fileDate, fullName, type FileItem } from '@/lib/files/types';
import { formatBytes, formatDateTime } from '@/lib/format';
import { parseVimeoId } from '@/lib/vimeo';
import { copyText } from '../utils';
import { MimeIcon } from './FileThumbnail';
import { FolderTag } from './FolderTag';

function Fallback({ file, message }: { file: FileItem; message: string }) {
  return (
    <div className="flex flex-col items-center gap-4 p-10 text-center">
      <MimeIcon mime={file.type_file} className="size-16" />
      <p className="text-sm text-muted-foreground">{message}</p>
      <Button variant="outline" asChild>
        <a href={file.url_file} target="_blank" rel="noopener noreferrer">
          <ExternalLink /> Abrir en otra pestaña
        </a>
      </Button>
    </div>
  );
}

function Preview({ file, onSize }: { file: FileItem; onSize: (size: string) => void }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const { type_file: mime, url_file: url } = file;
  const name = fullName(file);
  const vimeoId = parseVimeoId(url);
  const failed = () => setState('error');

  if (state === 'error') return <Fallback file={file} message="No se pudo cargar la vista previa." />;

  if (mime.startsWith('image/')) {
    return (
      <>
        {state === 'loading' && <Loader2 aria-label="Cargando" className="absolute size-6 animate-spin text-muted-foreground" />}
        {/* eslint-disable-next-line @next/next/no-img-element -- se muestra la imagen original */}
        <img
          src={url}
          alt={name}
          onLoad={(e) => {
            setState('ready');
            onSize(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight} px`);
          }}
          onError={failed}
          className="max-h-[60vh] max-w-full object-contain"
        />
      </>
    );
  }
  if (vimeoId) {
    // Los videos no listados llevan un código en el enlace
    const hash = /vimeo\.com\/\d+\/([0-9a-z]+)/i.exec(url)?.[1];
    return (
      <iframe
        src={`https://player.vimeo.com/video/${vimeoId}${hash ? `?h=${hash}` : ''}`}
        className="aspect-video max-h-[60vh] w-full"
        allow="autoplay; fullscreen; picture-in-picture"
        allowFullScreen
        title={name}
      />
    );
  }
  if (mime.startsWith('video/')) {
    return <video src={url} controls onError={failed} className="max-h-[60vh] max-w-full" />;
  }
  if (mime.startsWith('audio/')) {
    return (
      <div className="flex w-full flex-col items-center gap-6 p-10">
        <MimeIcon mime={mime} className="size-16" />
        <audio src={url} controls onError={failed} className="w-full max-w-md" />
      </div>
    );
  }
  if (mime === 'application/pdf' || mime === 'text/plain') {
    return (
      <div className="w-full">
        {/* Muchos móviles no muestran PDF dentro de la página */}
        <iframe src={url} title={name} className="h-[60vh] w-full bg-white max-md:hidden" />
        <div className="md:hidden"><Fallback file={file} message="Ábrelo para verlo completo." /></div>
      </div>
    );
  }
  return <Fallback file={file} message="Este tipo de archivo no tiene vista previa." />;
}

interface FilePreviewDialogProps {
  file: FileItem;
  items: FileItem[];
  canEdit: boolean;
  onChange: (file: FileItem) => void;
  onClose: () => void;
  onRename: (file: FileItem) => void;
  onDelete: (file: FileItem) => void;
}

export function FilePreviewDialog({ file, items, canEdit, onChange, onClose, onRename, onDelete }: FilePreviewDialogProps) {
  const [size, setSize] = useState<{ id: number; text: string } | null>(null);
  const index = items.findIndex((f) => f.id_file === file.id_file);
  const go = (step: number) => {
    const next = index < 0 ? undefined : items[index + step];
    if (next) onChange(next);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        className="max-h-[95dvh] grid-cols-1 gap-3 overflow-y-auto p-4 sm:max-w-2xl lg:max-w-4xl"
        onCloseAutoFocus={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if ((e.target as HTMLElement).closest('video, audio')) return;
          if (e.key === 'ArrowLeft') go(-1);
          if (e.key === 'ArrowRight') go(1);
        }}
      >
        <DialogTitle className="truncate pr-10 text-base leading-snug">{fullName(file)}</DialogTitle>
        <div className="relative flex min-h-48 items-center justify-center overflow-hidden rounded-md bg-muted">
          <Preview key={file.id_file} file={file} onSize={(text) => setSize({ id: file.id_file, text })} />
        </div>
        <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <FolderTag folder={file.name_folder_file} />
          <span>{formatBytes(file.size_file)}</span>
          {size?.id === file.id_file && <span>{size.text}</span>}
          <span>{formatDateTime(fileDate(file))}</span>
        </DialogDescription>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="icon" aria-label="Archivo anterior" disabled={index <= 0} onClick={() => go(-1)}>
            <ChevronLeft />
          </Button>
          <Button
            variant="outline" size="icon" aria-label="Archivo siguiente"
            disabled={index < 0 || index === items.length - 1} onClick={() => go(1)}
          >
            <ChevronRight />
          </Button>
          <div className="ml-auto flex flex-wrap justify-end gap-2">
            {canEdit && (
              <>
                <Button variant="ghost" size="icon" aria-label="Renombrar" title="Renombrar" onClick={() => onRename(file)}>
                  <Pencil />
                </Button>
                <Button
                  variant="ghost" size="icon" aria-label="Eliminar" title="Eliminar"
                  className="text-destructive hover:text-destructive" onClick={() => onDelete(file)}
                >
                  <Trash2 />
                </Button>
              </>
            )}
            <Button variant="outline" asChild>
              <a href={file.url_file} target="_blank" rel="noopener noreferrer" download={fullName(file)}>
                <Download /> Descargar
              </a>
            </Button>
            <Button onClick={() => copyText(file.url_file)}><Copy /> Copiar enlace</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
