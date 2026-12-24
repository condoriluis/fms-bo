'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { FolderPlus, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { hasFilters } from '@/lib/files/query';
import { fetchJson } from '@/lib/fetch-json';
import type { FileItem } from '@/lib/files/types';
import { MAX_DEPTH, pathTo, type FolderItem } from '@/lib/folders/tree';
import { countFiles, plural } from '@/lib/labels';
import { ACCEPT } from '@/lib/storage/formats';
import type { ProviderOption } from '@/lib/storage/rules';
import { cn } from '@/lib/utils';
import { EmptyState } from './components/EmptyState';
import { DeleteFileDialog, RenameFileDialog } from './components/FileDialogs';
import { DeleteFolderDialog, FolderNameDialog, MoveDialog } from './components/FolderDialogs';
import { Breadcrumb, FolderList } from './components/Folders';
import { FileGrid } from './components/FileGrid';
import { ActiveFilters, FilesToolbar, type ViewMode } from './components/FilesToolbar';
import { FileTable } from './components/FileTable';
import { UploadDialog, UploadPanel } from './components/upload/UploadDialog';
import { useDropFiles } from './hooks/useDropFiles';
import { useFiles, type FilesPageData } from './hooks/useFiles';
import { useFolders } from './hooks/useFolders';
import { useUploadQueue } from './hooks/useUploadQueue';

const FilePreviewDialog = dynamic(() => import('./components/FilePreviewDialog').then((m) => m.FilePreviewDialog));

const VIEW_KEY = 'fms_view';
type FileDialog = { type: 'preview' | 'rename' | 'move' | 'delete'; file: FileItem };
type FolderDialog = { type: 'new' } | { type: 'rename' | 'move' | 'delete'; folder: FolderItem };

const focusFile = (id: number | undefined) =>
  requestAnimationFrame(() => {
    const target = document.querySelector<HTMLElement>(`[data-file-id="${id}"]`) ?? document.querySelector('h1');
    target?.focus();
  });

interface FilesClientProps {
  initialPage: FilesPageData;
  initialSearch: string;
  initialFolders: FolderItem[];
  providers: ProviderOption[];
  /** Rol comprobado en el servidor al cargar la página */
  isAdmin: boolean;
}

export function FilesClient({ initialPage, initialSearch, initialFolders, providers, isAdmin }: FilesClientProps) {
  const files = useFiles(initialPage, initialSearch);
  const { items, total, query } = files;
  const canUpload = isAdmin && providers.length > 0;
  const filtered = hasFilters(query);
  const { folders, reload: reloadFolders } = useFolders(initialFolders);
  const path = pathTo(folders, query.folderId);
  const folder = path.at(-1);
  const missingFolder = query.folderId !== null && !folder;
  const openFolder = (folderId: number | null) => {
    files.setQuery({ folderId, q: '', kind: null, folders: [] });
    document.querySelector('h1')?.focus();
  };
  const reloadAll = () => {
    files.reload();
    void reloadFolders();
  };

  const [view, setViewState] = useState<ViewMode>('list');
  useEffect(() => {
    if (localStorage.getItem(VIEW_KEY) === 'grid') setViewState('grid');
  }, []);
  const setView = (next: ViewMode) => {
    setViewState(next);
    localStorage.setItem(VIEW_KEY, next);
  };

  const fileInput = useRef<HTMLInputElement>(null);
  const uploads = useUploadQueue(providers, folder?.id ?? null, reloadAll);
  const [uploadOpen, setUploadOpen] = useState(false);
  const addFiles = (selected: File[]) => {
    if (uploads.add(selected)) setUploadOpen(true);
  };
  const dragging = useDropFiles(canUpload, addFiles);

  const [dialog, setDialog] = useState<FileDialog | null>(null);
  const closeDialog = () => {
    focusFile(dialog?.file.id_file);
    setDialog(null);
  };
  const [folderDialog, setFolderDialog] = useState<FolderDialog | null>(null);
  const closeFolderDialog = () => {
    const id = folderDialog && 'folder' in folderDialog ? folderDialog.folder.id : undefined;
    setFolderDialog(null);
    requestAnimationFrame(() =>
      (document.querySelector<HTMLElement>(`[data-folder-id="${id}"]`) ?? document.querySelector('h1'))?.focus()
    );
  };
  const folderDone = (message: string) => {
    reloadAll();
    closeFolderDialog();
    toast.success(message);
  };
  const handlers = {
    canEdit: isAdmin,
    onPreview: (file: FileItem) => setDialog({ type: 'preview', file }),
    onRename: (file: FileItem) => setDialog({ type: 'rename', file }),
    onMove: (file: FileItem) => setDialog({ type: 'move', file }),
    onDelete: (file: FileItem) => setDialog({ type: 'delete', file }),
  };

  const takeOut = (file: FileItem) => {
    const index = items.findIndex((f) => f.id_file === file.id_file);
    const next = items[index + 1] ?? items[index - 1];
    files.removeItem(file.id_file);
    setDialog(null);
    focusFile(next?.id_file);
    void reloadFolders();
  };

  const undoDelete = async (file: FileItem) => {
    try {
      await fetchJson(`/api/archivos/${file.id_file}/restaurar`, { method: 'POST' }, 'No se pudo restaurar el archivo');
      reloadAll();
      toast.success(`«${file.name_file}» se restauró`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const handleDeleted = (file: FileItem) => {
    takeOut(file);
    toast.success(`«${file.name_file}» está en la papelera`, {
      duration: 8000,
      action: { label: 'Deshacer', onClick: () => void undoDelete(file) },
    });
  };

  const handleMoved = (file: FileItem, target: number | null) => {
    // Al buscar se ven archivos de varias carpetas, así que sigue en la lista
    if (filtered) {
      files.updateItem(file.id_file, { folder_id: target });
      void reloadFolders();
      closeDialog();
    } else takeOut(file);
    toast.success(`«${file.name_file}» se movió a ${folders.find((f) => f.id === target)?.name ?? 'Archivos'}`);
  };

  const uploadButton = canUpload && (
    <Button className="max-md:h-11" onClick={() => setUploadOpen(true)}>
      <Upload /> Subir archivos
    </Button>
  );

  return (
    <div className="container space-y-4 py-6">
      {folder && <Breadcrumb folders={folders} current={folder.id} onOpen={openFolder} />}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 tabIndex={-1} className="text-2xl font-semibold tracking-tight break-words outline-none">{folder?.name ?? 'Archivos'}</h1>
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {filtered ? plural(total, 'resultado', 'resultados') : countFiles(total)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isAdmin && !missingFolder && path.length < MAX_DEPTH && (
            <Button variant="outline" className="max-md:h-11" onClick={() => setFolderDialog({ type: 'new' })}>
              <FolderPlus /> Nueva carpeta
            </Button>
          )}
          {uploadButton}
        </div>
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

      {!filtered && !missingFolder && (
        <FolderList
          folders={folders}
          parent={query.folderId}
          canEdit={isAdmin}
          onOpen={openFolder}
          onRename={(target) => setFolderDialog({ type: 'rename', folder: target })}
          onMove={(target) => setFolderDialog({ type: 'move', folder: target })}
          onDelete={(target) => setFolderDialog({ type: 'delete', folder: target })}
        />
      )}

      <div aria-busy={files.loading} className={cn('transition-opacity', files.loading && 'opacity-60')}>
        {items.length > 0 ? (
          view === 'list' ? (
            <FileTable items={items} sort={query.sort} onSort={(sort) => files.setQuery({ sort })} {...handlers} />
          ) : (
            <FileGrid items={items} {...handlers} />
          )
        ) : files.loading || files.error ? null : missingFolder ? (
          <EmptyState
            title="Esta carpeta ya no existe"
            action={<Button variant="outline" onClick={() => openFolder(null)}>Ver todos los archivos</Button>}
          />
        ) : filtered ? (
          <EmptyState
            title={query.q ? `No hay resultados para «${query.q}»` : 'Ningún archivo coincide con los filtros'}
            action={<Button variant="outline" onClick={files.clearFilters}>{query.q ? 'Limpiar búsqueda' : 'Limpiar filtros'}</Button>}
          />
        ) : folder ? (
          <EmptyState title="No hay archivos en esta carpeta" action={uploadButton} />
        ) : folders.length > 0 ? null : isAdmin ? (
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
            folderName={folder?.name}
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
      {dialog?.type === 'move' && (
        <MoveDialog
          item={{ type: 'file', file: dialog.file }}
          folders={folders}
          onClose={closeDialog}
          onDone={(target) => handleMoved(dialog.file, target)}
        />
      )}
      {folderDialog?.type === 'new' && (
        <FolderNameDialog parent={query.folderId} onClose={closeFolderDialog} onDone={() => folderDone('Carpeta creada')} />
      )}
      {folderDialog?.type === 'rename' && (
        <FolderNameDialog
          folder={folderDialog.folder} parent={query.folderId}
          onClose={closeFolderDialog} onDone={() => folderDone('Nombre actualizado')}
        />
      )}
      {folderDialog?.type === 'move' && (
        <MoveDialog
          item={{ type: 'folder', folder: folderDialog.folder }} folders={folders}
          onClose={closeFolderDialog} onDone={() => folderDone('Carpeta movida')}
        />
      )}
      {folderDialog?.type === 'delete' && (
        <DeleteFolderDialog
          folder={folderDialog.folder} folders={folders}
          onClose={closeFolderDialog} onDone={() => folderDone('Carpeta eliminada')}
        />
      )}
      {dialog?.type === 'delete' && (
        <DeleteFileDialog file={dialog.file} onClose={closeDialog} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
