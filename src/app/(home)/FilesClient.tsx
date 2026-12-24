'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { FolderPlus, Loader2, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui';
import { hasFilters } from '@/lib/files/query';
import { fetchJson } from '@/lib/fetch-json';
import { filesLabel, type FileItem } from '@/lib/files/types';
import { childrenOf, MAX_DEPTH, pathTo, type FolderItem } from '@/lib/folders/tree';
import { countFiles, plural } from '@/lib/labels';
import { ACCEPT } from '@/lib/storage/formats';
import type { ProviderOption } from '@/lib/storage/rules';
import { cn } from '@/lib/utils';
import { EmptyState } from './components/EmptyState';
import { RenameFileDialog, TrashFilesDialog } from './components/FileDialogs';
import { DeleteFolderDialog, FolderNameDialog, MoveDialog } from './components/FolderDialogs';
import { Breadcrumb, FolderList } from './components/Folders';
import { FileGrid } from './components/FileGrid';
import { ActiveFilters, FilesToolbar, type ViewMode } from './components/FilesToolbar';
import { FileTable } from './components/FileTable';
import { SelectionBar } from './components/Selection';
import { UploadDialog, UploadPanel } from './components/upload/UploadDialog';
import { useDropFiles } from './hooks/useDropFiles';
import { useFiles, type FilesPageData } from './hooks/useFiles';
import { useFolders } from './hooks/useFolders';
import { useSelection } from './hooks/useSelection';
import { useUploadQueue } from './hooks/useUploadQueue';

const FilePreviewDialog = dynamic(() => import('./components/FilePreviewDialog').then((m) => m.FilePreviewDialog));

const VIEW_KEY = 'fms_view';
type FileDialog = { type: 'preview' | 'rename'; file: FileItem } | { type: 'move' | 'delete'; files: FileItem[] };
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
  const showFolders = !filtered && !missingFolder && childrenOf(folders, query.folderId).length > 0;
  // En la raíz y al buscar se mezclan archivos de varias carpetas
  const mixed = filtered || query.folderId === null;
  const placeOf = (file: FileItem) => (mixed ? folders.find((f) => f.id === file.folder_id)?.name : undefined);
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
    if (dialog) focusFile(('file' in dialog ? dialog.file : dialog.files[0])?.id_file);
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
  const selection = useSelection(items, files.search);
  const handlers = {
    selection,
    canEdit: isAdmin,
    onPreview: (file: FileItem) => setDialog({ type: 'preview', file }),
    onRename: (file: FileItem) => setDialog({ type: 'rename', file }),
    onMove: (file: FileItem) => setDialog({ type: 'move', files: [file] }),
    onDelete: (file: FileItem) => setDialog({ type: 'delete', files: [file] }),
  };

  const takeOut = (moved: FileItem[]) => {
    const ids = moved.map((f) => f.id_file);
    const index = items.findIndex((f) => f.id_file === ids.at(-1));
    const stays = (f: FileItem) => !ids.includes(f.id_file);
    const next = items.slice(index + 1).find(stays) ?? items.slice(0, index).findLast(stays);
    files.removeItems(ids);
    selection.clear();
    setDialog(null);
    focusFile(next?.id_file);
    void reloadFolders();
    // Con varios, la página puede quedar casi vacía aunque haya más
    if (ids.length > 1) files.reload();
  };

  const undoDelete = async (deleted: FileItem[]) => {
    try {
      await fetchJson(
        '/api/archivos/lote',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'restore', ids: deleted.map((f) => f.id_file) }),
        },
        'No se pudo restaurar'
      );
      reloadAll();
      toast.success(deleted.length === 1 ? `${filesLabel(deleted)} se restauró` : `${filesLabel(deleted)} restaurados`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const handleDeleted = (deleted: FileItem[]) => {
    takeOut(deleted);
    toast.success(`${filesLabel(deleted)} en la papelera`, {
      duration: 8000,
      action: { label: 'Deshacer', onClick: () => void undoDelete(deleted) },
    });
  };

  const handleMoved = (moved: FileItem[], target: number | null) => {
    if (mixed) {
      moved.forEach((file) => files.updateItem(file.id_file, { folder_id: target }));
      void reloadFolders();
      selection.clear();
      closeDialog();
    } else takeOut(moved);
    const place = folders.find((f) => f.id === target)?.name ?? 'Archivos';
    toast.success(moved.length === 1 ? `${filesLabel(moved)} se movió a ${place}` : `${filesLabel(moved)} movidos a ${place}`);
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

      {showFolders && (
        <section className="space-y-3 pb-2">
          <h2 className="text-sm font-medium text-muted-foreground">Carpetas</h2>
          <FolderList
            folders={folders}
            parent={query.folderId}
            canEdit={isAdmin}
            onOpen={openFolder}
            onRename={(target) => setFolderDialog({ type: 'rename', folder: target })}
            onMove={(target) => setFolderDialog({ type: 'move', folder: target })}
            onDelete={(target) => setFolderDialog({ type: 'delete', folder: target })}
          />
        </section>
      )}
      {showFolders && items.length > 0 && (
        <h2 className="text-sm font-medium text-muted-foreground">{folder ? 'Archivos' : 'Todos los archivos'}</h2>
      )}

      <div aria-busy={files.loading} className={cn('transition-opacity', files.loading && 'opacity-60')}>
        {items.length > 0 ? (
          view === 'list' ? (
            <FileTable items={items} sort={query.sort} onSort={(sort) => files.setQuery({ sort })} placeOf={placeOf} {...handlers} />
          ) : (
            <FileGrid items={items} placeOf={placeOf} {...handlers} />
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

      {isAdmin && (
        <SelectionBar
          selection={selection}
          onMove={() => setDialog({ type: 'move', files: selection.selected })}
          onDelete={() => setDialog({ type: 'delete', files: selection.selected })}
        />
      )}

      {canUpload && (
        <>
          {!uploadOpen && !selection.selected.length && <UploadPanel state={uploads} onOpen={() => setUploadOpen(true)} />}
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
          item={{ type: 'files', files: dialog.files }}
          folders={folders}
          onClose={closeDialog}
          onDone={(target) => handleMoved(dialog.files, target)}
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
        <TrashFilesDialog files={dialog.files} onClose={closeDialog} onDeleted={handleDeleted} />
      )}
    </div>
  );
}
