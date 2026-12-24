'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
} from '@/components/ui';
import { fetchJson, RequestError } from '@/lib/fetch-json';
import { filesLabel, fullName, TRASH_DAYS, type FileItem } from '@/lib/files/types';
import { folderLabel } from '@/lib/labels';
import { FileThumbnail } from './FileThumbnail';

interface DialogProps {
  file: FileItem;
  onClose: () => void;
}

const ErrorText = ({ id, children }: { id?: string; children: string }) => (
  <p id={id} role="alert" className="text-sm text-destructive">{children}</p>
);

interface DeleteDialogProps extends DialogProps {
  onDeleted: (file: FileItem) => void;
}

export function TrashFilesDialog({ files, onClose, onDeleted }: {
  files: FileItem[];
  onClose: () => void;
  onDeleted: (files: FileItem[]) => void;
}) {
  const one = files.length === 1;
  return (
    <ConfirmDelete
      title={`¿Mover ${filesLabel(files)} a la papelera?`}
      description={`${one ? 'Dejará' : 'Dejarán'} de aparecer en la lista. Podrás ${one ? 'restaurarlo' : 'restaurarlos'} durante ${TRASH_DAYS} días; mientras tanto, ${one ? 'su enlace seguirá' : 'sus enlaces seguirán'} funcionando.`}
      label="Mover a la papelera"
      preview={one ? files[0] : undefined}
      action={() =>
        fetchJson(
          '/api/archivos/lote',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'trash', ids: files.map((f) => f.id_file) }),
          },
          'No se pudo mover a la papelera'
        )
      }
      onClose={onClose}
      onDone={() => onDeleted(files)}
    />
  );
}

export const DeleteForeverDialog = ({ file, onClose, onDeleted }: DeleteDialogProps) => (
  <ConfirmDelete
    title={`¿Eliminar «${fullName(file)}» definitivamente?`}
    description={`Se borrará de ${folderLabel(file.name_folder_file)} y no se podrá recuperar. Los sitios que usen este enlace dejarán de mostrarlo.`}
    label="Eliminar"
    preview={file}
    action={() =>
      fetchJson(`/api/archivos/${file.id_file}?definitivo=1`, { method: 'DELETE' }, 'No se pudo eliminar el archivo').catch(
        (reason: unknown) => {
          // 404: otra persona ya lo eliminó, así que también se quita de la lista
          if (!(reason instanceof RequestError) || reason.status !== 404) throw reason;
        }
      )
    }
    onClose={onClose}
    onDone={() => onDeleted(file)}
  />
);

interface ConfirmDeleteProps {
  title: string;
  description: string;
  label: string;
  preview?: FileItem;
  action: () => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
}

function ConfirmDelete({ title, description, label, preview, action, onClose, onDone }: ConfirmDeleteProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onDone();
    } catch (reason) {
      setError((reason as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent onCloseAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="pr-8 leading-snug break-words">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {preview && <FileThumbnail file={preview} size={480} fit="contain" className="h-32 rounded-md" iconClassName="size-10" />}
        {error && <ErrorText>{error}</ErrorText>}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button variant="destructive" onClick={confirm} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />}
            {busy ? 'Un momento…' : label}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function RenameFileDialog({
  file,
  onClose,
  onRenamed,
}: DialogProps & { onRenamed: (file: FileItem, patch: Partial<FileItem>) => void }) {
  const [name, setName] = useState(file.name_file);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const next = name.trim();
    if (!next) return setError('El nombre no puede estar vacío');
    if (next === file.name_file) return onClose();
    setBusy(true);
    setError(null);
    try {
      const { date_updated_file } = await fetchJson<{ date_updated_file: string }>(
        '/api/archivos',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id_file: file.id_file, name_file: next }),
        },
        'No se pudo cambiar el nombre'
      );
      onRenamed(file, { name_file: next, date_updated_file });
    } catch (reason) {
      setError((reason as Error).message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent onCloseAutoFocus={(e) => e.preventDefault()}>
        <form onSubmit={save} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Renombrar archivo</DialogTitle>
            <DialogDescription>El enlace no cambia: seguirá funcionando donde ya lo uses.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="rename">Nombre</Label>
            <div className="flex items-center gap-2">
              <Input
                id="rename"
                autoFocus
                value={name}
                maxLength={200}
                readOnly={busy}
                aria-invalid={!!error}
                aria-describedby={error ? 'rename-error' : undefined}
                onFocus={(e) => e.target.select()}
                onChange={(e) => setName(e.target.value)}
              />
              <span className="text-sm text-muted-foreground">.{file.extension_file.replace(/^\./, '')}</span>
            </div>
            {error && <ErrorText id="rename-error">{error}</ErrorText>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              {busy ? 'Guardando…' : 'Guardar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
