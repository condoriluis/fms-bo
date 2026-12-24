'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { fetchJson, RequestError } from '@/lib/fetch-json';
import { fullName, TRASH_DAYS, type FileItem } from '@/lib/files/types';
import { formatBytes } from '@/lib/format';
import { countFiles, plural } from '@/lib/labels';
import { EmptyState } from '../components/EmptyState';
import { DeleteForeverDialog } from '../components/FileDialogs';
import { FileThumbnail } from '../components/FileThumbnail';
import { FolderTag } from '../components/FolderTag';

const DAY = 24 * 60 * 60_000;
const daysLeft = (file: FileItem, now: number) =>
  Math.max(0, Math.ceil(TRASH_DAYS - (now - new Date(file.deleted_at!).getTime()) / DAY));

export function TrashClient({ initialItems, initialTotal, now }: { initialItems: FileItem[]; initialTotal: number; now: number }) {
  const [items, setItems] = useState(initialItems);
  const [deleting, setDeleting] = useState<FileItem | null>(null);
  const [restoring, setRestoring] = useState<number[]>([]);
  const total = initialTotal - (initialItems.length - items.length);

  const remove = (file: FileItem) => {
    setItems((prev) => prev.filter((f) => f.id_file !== file.id_file));
    document.querySelector('h1')?.focus();
  };

  const restore = async (file: FileItem) => {
    setRestoring((prev) => [...prev, file.id_file]);
    try {
      await fetchJson(`/api/archivos/${file.id_file}/restaurar`, { method: 'POST' }, 'No se pudo restaurar el archivo');
      remove(file);
      toast.success(`«${file.name_file}» se restauró`);
    } catch (error) {
      // 404: ya lo restauró o eliminó otra persona
      if (error instanceof RequestError && error.status === 404) remove(file);
      toast.error((error as Error).message);
    } finally {
      setRestoring((prev) => prev.filter((id) => id !== file.id_file));
    }
  };

  return (
    <div className="container space-y-4 py-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 max-md:h-11">
        <Link href="/"><ArrowLeft /> Volver a los archivos</Link>
      </Button>
      <div>
        <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Papelera</h1>
        <p aria-live="polite" className="text-sm text-muted-foreground">{countFiles(total)}</p>
      </div>
      <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">
        Mientras un archivo está aquí, su enlace sigue funcionando y ocupa espacio. A los {TRASH_DAYS} días se elimina
        definitivamente.
      </p>

      {items.length === 0 ? (
        <EmptyState title="La papelera está vacía" />
      ) : (
        <ul aria-label="Archivos en la papelera" className="divide-y rounded-lg border bg-card">
          {items.map((file) => {
            const left = daysLeft(file, now);
            const busy = restoring.includes(file.id_file);
            return (
              <li key={file.id_file} className="flex items-center gap-3 px-3 py-2">
                <FileThumbnail file={file} size={80} className="size-10 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="truncate font-medium" title={fullName(file)}>{fullName(file)}</p>
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5 max-md:hidden">
                      <FolderTag folder={file.name_folder_file} />
                      <span>· {formatBytes(file.size_file)} ·</span>
                    </span>
                    <span className="truncate">{left ? `Se elimina en ${plural(left, 'día', 'días')}` : 'Se elimina pronto'}</span>
                  </p>
                </div>
                <Button variant="outline" size="sm" className="max-md:size-11" aria-label={`Restaurar ${fullName(file)}`} disabled={busy} onClick={() => restore(file)}>
                  {busy ? <Loader2 className="animate-spin" /> : <RotateCcw />}
                  <span className="max-md:hidden">Restaurar</span>
                </Button>
                <Button
                  variant="ghost" size="icon" title="Eliminar definitivamente" disabled={busy}
                  aria-label={`Eliminar definitivamente ${fullName(file)}`}
                  className="text-destructive hover:text-destructive max-md:size-11"
                  onClick={() => setDeleting(file)}
                >
                  <Trash2 />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {total > items.length && items.length > 0 && (
        <p className="text-center text-sm text-muted-foreground">Se muestran los {items.length} más recientes de {total}.</p>
      )}

      {deleting && (
        <DeleteForeverDialog
          file={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(file) => {
            setDeleting(null);
            remove(file);
            toast.success(`«${file.name_file}» se eliminó definitivamente`);
          }}
        />
      )}
    </div>
  );
}
