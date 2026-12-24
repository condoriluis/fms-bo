'use client';

import { Check, Copy, RotateCcw, Upload, X } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Input,
  Label,
  RadioGroup,
  RadioGroupItem,
} from '@/components/ui';
import { formatBytes } from '@/lib/format';
import { countFiles, folderLabel, FOLDER_HINT } from '@/lib/labels';
import { formatLimit, type ProviderOption, type StorageFolder } from '@/lib/storage/rules';
import { copyText } from '../../utils';
import type { QueueItem, UploadQueueState } from '../../hooks/useUploadQueue';
import { MimeIcon } from '../FileThumbnail';

function QueueStatus({ item, issue }: { item: QueueItem; issue: string | null }) {
  if (item.status === 'uploading') {
    return (
      <div className="flex items-center gap-2">
        <div
          role="progressbar"
          aria-label={`Subiendo ${item.name}`}
          aria-valuenow={item.progress}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full bg-primary transition-[width]" style={{ width: `${item.progress}%` }} />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {item.progress < 100 ? `${item.progress} %` : 'Guardando…'}
        </span>
      </div>
    );
  }
  if (item.status === 'done') {
    return (
      <span className="flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
        <Check aria-hidden className="size-3.5" /> Subido
      </span>
    );
  }
  const problem = issue ?? item.error;
  return (
    <span className={problem ? 'text-xs text-destructive' : 'text-xs text-muted-foreground'}>
      {problem ?? `${formatBytes(item.file.size)} · En cola`}
    </span>
  );
}

function QueueRow({ item, state }: { item: QueueItem; state: UploadQueueState }) {
  const editable = item.status === 'queued' || item.status === 'error';
  const removeLabel = item.status === 'uploading' ? 'Cancelar' : 'Quitar';
  return (
    <li className="flex items-center gap-3 py-2">
      <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted">
        {item.preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- es un archivo local
          <img src={item.preview} alt="" className="size-full object-cover" />
        ) : (
          <MimeIcon mime={item.mime} />
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex min-w-0 items-center gap-1 text-sm">
          {editable ? (
            <Input
              aria-label={`Nombre de ${item.file.name}`}
              value={item.name}
              maxLength={200}
              onChange={(e) => state.rename(item.id, e.target.value)}
              className="h-7 px-2"
            />
          ) : (
            <span className="truncate" title={item.name}>{item.name}</span>
          )}
          <span className="shrink-0 text-muted-foreground">.{item.ext}</span>
        </div>
        <QueueStatus item={item} issue={state.issueOf(item)} />
      </div>
      {item.status === 'done' && item.url ? (
        <Button variant="outline" size="sm" aria-label={`Copiar enlace de ${item.name}`} onClick={() => copyText(item.url!)}>
          <Copy /> Copiar enlace
        </Button>
      ) : (
        <Button variant="ghost" size="icon" aria-label={`${removeLabel} ${item.name}`} title={removeLabel} onClick={() => state.remove(item.id)}>
          <X />
        </Button>
      )}
    </li>
  );
}

interface UploadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  providers: ProviderOption[];
  state: UploadQueueState;
  onPick: () => void;
  /** Carpeta donde aparecerán. */
  folderName?: string;
}

export function UploadDialog({ open, onOpenChange, providers, state, onPick, folderName }: UploadDialogProps) {
  const { queue, folder, uploading, pendingCount, readyCount } = state;
  const links = queue.flatMap((item) => item.url ?? []);
  const retrying = queue.some((item) => item.status === 'error');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[95dvh] flex-col gap-4 sm:max-w-xl" onPointerDownOutside={(e) => e.preventDefault()}>
        <DialogTitle>Subir archivos</DialogTitle>
        <DialogDescription className={folderName ? 'truncate' : 'sr-only'}>
          {folderName ? `Aparecerán en la carpeta «${folderName}»` : 'Elige archivos y dónde guardarlos'}
        </DialogDescription>
        <div className="-mx-6 min-h-0 flex-1 space-y-4 overflow-y-auto px-6">
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
            <Upload aria-hidden className="size-4 max-md:hidden" />
            <span className="max-md:hidden">Arrastra aquí, pega una imagen o</span>
            <Button variant="outline" size="sm" className="max-md:h-11" onClick={onPick}>Selecciona archivos</Button>
          </div>

          <fieldset disabled={uploading}>
            <legend id="destino" className="mb-2 text-sm font-medium">Destino</legend>
            <RadioGroup
              aria-labelledby="destino"
              value={folder}
              disabled={uploading}
              onValueChange={(value) => state.setFolder(value as StorageFolder)}
              className="gap-1"
            >
              {providers.map((option) => {
                const bad = state.incompatible(option);
                const id = option.name.replace(/\s/g, '-');
                return (
                  <Label
                    key={option.name}
                    htmlFor={`destino-${id}`}
                    className="min-h-9 cursor-pointer rounded-md px-2 py-1.5 leading-normal font-normal has-[[data-state=checked]]:bg-accent max-md:min-h-11"
                  >
                    <RadioGroupItem id={`destino-${id}`} value={option.name} aria-label={folderLabel(option.name)} aria-describedby={`ayuda-${id}`} />
                    <span className="font-medium">{folderLabel(option.name)}</span>
                    <span id={`ayuda-${id}`} className="text-xs text-muted-foreground">
                      {FOLDER_HINT[option.name]} · hasta {formatLimit(option.maxBytes)}
                      {bad > 0 && (
                        <span className="text-destructive"> — {bad === 1 ? '1 no es compatible' : `${bad} no son compatibles`}</span>
                      )}
                    </span>
                  </Label>
                );
              })}
            </RadioGroup>
          </fieldset>

          {queue.length > 0 && (
            <ul aria-label="Archivos por subir" className="divide-y">
              {queue.map((item) => <QueueRow key={item.id} item={item} state={state} />)}
            </ul>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {links.length > 1 && (
            <Button variant="outline" onClick={() => copyText(links.join('\n'), `${links.length} enlaces copiados`)}>
              <Copy /> Copiar todos los enlaces
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {uploading ? 'Seguir en segundo plano' : 'Cerrar'}
          </Button>
          {(pendingCount > 0 || uploading) && (
            <Button onClick={state.start} disabled={uploading || readyCount === 0}>
              {retrying ? <RotateCcw /> : <Upload />}
              {uploading ? 'Subiendo…' : readyCount ? `Subir ${countFiles(readyCount)}` : 'Subir'}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Con el diálogo cerrado, recuerda lo que se está subiendo o falta por subir. */
export function UploadPanel({ state, onOpen }: { state: UploadQueueState; onOpen: () => void }) {
  const active = state.queue.filter((item) => item.status === 'uploading');
  const done = state.queue.filter((item) => item.status === 'done').length;
  if (!state.uploading && !state.pendingCount) return null;

  return (
    <div className="sticky bottom-4 z-40 mx-auto flex w-fit max-w-full items-center gap-3 rounded-full border bg-popover py-2 pr-2 pl-4 text-sm shadow-lg">
      <span>
        {state.uploading
          ? `Subiendo ${done + active.length} de ${state.queue.length}…`
          : `${countFiles(state.pendingCount)} sin subir`}
      </span>
      <Button size="sm" variant="secondary" className="rounded-full" onClick={onOpen}>Ver</Button>
    </div>
  );
}
