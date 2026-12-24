'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { hasFilters } from '@/lib/files/query';
import type { FileItem } from '@/lib/files/types';
import { countFiles, plural } from '@/lib/labels';
import { ACCEPT } from '@/lib/storage/formats';
import type { ProviderOption } from '@/lib/storage/rules';
import { cn } from '@/lib/utils';
import { EmptyState } from './components/EmptyState';
import { DeleteFileDialog, RenameFileDialog } from './components/FileDialogs';
import { FileGrid } from './components/FileGrid';
import { ActiveFilters, FilesToolbar, type ViewMode } from './components/FilesToolbar';
import { FileTable } from './components/FileTable';
import { UploadDialog, UploadPanel } from './components/upload/UploadDialog';
import { useDropFiles } from './hooks/useDropFiles';
import { useFiles, type FilesPageData } from './hooks/useFiles';
import { useUploadQueue } from './hooks/useUploadQueue';

const FilePreviewDialog = dynamic(() => import('./components/FilePreviewDialog').then((m) => m.FilePreviewDialog));

const VIEW_KEY = 'fms_view';
type OpenDialog = { type: 'preview' | 'rename' | 'delete'; file: FileItem } | null;

const focusFile = (id: number | undefined) =>
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-file-id="${id}"]`) ?? document.querySelector('h1');
    target?.focus();
  });

interface FilesClientProps {
  initialPage: FilesPageData;
  initialSearch: string;
  providers: ProviderOption[];
  /** Rol comprobado en el servidor al cargar la página */
  isAdmin: boolean;
}

export function FilesClient({ initialPage, initialSearch, providers, isAdmin }: FilesClientProps) {
  const files = useFiles(initialPage, initialSearch);
  const { items, total, query } = files;
  const canUpload = isAdmin && providers.length > 0;
  const filtered = hasFilters(query);

  const [view, setViewState] = useState<ViewMode>('list');
  useEffect(() => {
    if (localStorage.getItem(VIEW_KEY) === 'grid') setViewState('grid');
  }, []);
  const setView = (next: ViewMode) => {
    setViewState(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  const fileInput = useRef<HTMLInputElement>(null);
  const uploads = useUploadQueue(providers, files.reload);
  const [uploadOpen, setUploadOpen] = useState(false);
  const addFiles = (selected: File[]) => {
    if (uploads.add(selected)) setUploadOpen(true);
  };
  const dragging = useDropFiles(canUpload, addFiles);

  const [dialog, setDialog] = useState<OpenDialog>(null);
  const closeDialog = () => {
    focusFile(dialog?.file.id_file);
    setDialog(null);
  };
  const handlers = {
    canEdit: isAdmin,
    onPreview: (file: FileItem) => setDialog({ type: 'preview', file }),
    onRename: (file: FileItem) => setDialog({ type: 'rename', file }),
    onDelete: (file: FileItem) => setDialog({ type: 'delete', file }),
  };

  const handleDeleted = (file: FileItem) => {
    const index = items.findIndex((f) => f.id_file === file.id_file);
    const next = items[index + 1] ?? items[index - 1];
    files.removeItem(file.id_file);
    setDialog(null);
    focusFile(next?.id_file);
    toast.success(`«${file.name_file}» se eliminó`);
  };

  const uploadButton = canUpload && (
    <Button className="max-md:h-11" onClick={() => setUploadOpen(true)}>
      <Upload /> Subir archivos
    </Button>
  );

  return (
    <div className="container space-y-4 py-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">Archivos</h1>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {filtered ? plural(total, 'resultado', 'resultados') : countFiles(total)}
          </p>
        </div>
        {uploadButton}
      </div>

      {isAdmin && !canUpload && (
        <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          Configura un almacenamiento para poder subir archivos: faltan las credenciales de los proveedores en el servidor.
        </p>
      )}

      <input
        ref={fileInput}
        id="file-input"
        type="file"
        multiple
        accept={ACCEPT}
        aria-label="Archivos para subir"
        className="hidden"
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />

      <FilesToolbar query={query} setQuery={files.setQuery} view={view} setView={setView} />
      <ActiveFilters query={query} setQuery={files.setQuery} onClear={files.clearFilters} />

      {files.error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 p-4 text-sm">
          {files.error}
          <Button variant="outline" size="sm" onClick={files.reload}>Reintentar</Button>
        </div>
      )}

      <div aria-busy={files.loading} className={cn('transition-opacity', files.loading && 'opacity-60')}>
        {items.length > 0 ? (
          view === 'list' ? (
            <FileTable items={items} sort={query.sort} onSort={(sort) => files.setQuery({ sort })} {...handlers} />
          ) : (
            <FileGrid items={items} {...handlers} />
          )
        ) : files.loading || files.error ? null : filtered ? (
          <EmptyState
            title={query.q ? `No hay resultados para «${query.q}»` : 'Ningún archivo coincide con los filtros'}
            action={<Button variant="outline" onClick={files.clearFilters}>{query.q ? 'Limpiar búsqueda' : 'Limpiar filtros'}</Button>}
          />
        ) : isAdmin ? (
          <EmptyState title="Aún no hay archivos" description="Sube el primero para obtener su enlace." action={uploadButton} />
        ) : (
          <EmptyState title="Aún no hay archivos publicados" />
        )}
      </div>

      {items.length > 0 && files.hasMore && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-sm text-muted-foreground">Mostrando {items.length} de {total}</p>
          <Button variant="outline" onClick={files.loadMore} disabled={files.loadingMore || files.loading}>
            {files.loadingMore && <Loader2 className="animate-spin" />} Mostrar más
          </Button>
        </div>
      )}

      {canUpload && (
        <>
          {!uploadOpen && <UploadPanel state={uploads} onOpen={() => setUploadOpen(true)} />}
          <UploadDialog
            open={uploadOpen}
            onOpenChange={(open) => {
              setUploadOpen(open);
              if (!open && !uploads.uploading) uploads.clearDone();
            }}
            providers={providers}
            state={uploads}
            onPick={() => fileInput.current?.click()}
          />
          {dragging && (
            <div className="pointer-events-none fixed inset-2 z-[60] flex items-center justify-center rounded-xl border-2 border-dashed border-primary bg-background/85 text-lg font-medium">
              Suelta los archivos para añadirlos
            </div>
          )}
        </>
      )}

      {dialog?.type === 'preview' && (
        <FilePreviewDialog
          file={dialog.file}
          items={items}
          canEdit={isAdmin}
          onChange={handlers.onPreview}
          onClose={closeDialog}
          onRename={handlers.onRename}
          onDelete={handlers.onDelete}
        />
      )}
      {dialog?.type === 'rename' && (
        <RenameFileDialog
          file={dialog.file}
          onClose={closeDialog}
          onRenamed={(file, patch) => {
            files.updateItem(file.id_file, patch);
            closeDialog();
            toast.success('Nombre actualizado');
          }}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteFileDialog file={dialog.file} onClose={closeDialog} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
