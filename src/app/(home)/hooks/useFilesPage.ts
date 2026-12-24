'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { QueuedFile, UploadFile } from '@/lib/constants/typeFile';
import type { FileRecord } from '@/lib/file-service';
import { getExtension, resolveFormat, stripExtension } from '@/lib/storage/formats';
import { getUploadIssue, STORAGE_FOLDERS, type ProviderOption, type StorageFolder } from '@/lib/storage/rules';
import { uploadToStorage, UploadCancelled, type UploadResult } from '@/lib/uploads';
import { filterFiles, sortFiles } from '../utils/fileFilters';

const PAGE_SIZE = 10;
const PARALLEL_UPLOADS = 3;

const formatBytes = (bytes: number) => (bytes ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : '0 MB');

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const toUploadFile = (f: FileRecord): UploadFile => ({
  id_file: f.id_file,
  name_file: f.name_file,
  name_folder_file: f.name_folder_file,
  extension_file: `.${f.extension_file.replace(/^\./, '')}`,
  type_file: f.type_file,
  size_file: f.size_file ?? 0,
  size_file_display: formatBytes(f.size_file ?? 0),
  url_file: f.url_file,
  thumbnail_vimeo_file: f.thumbnail_vimeo_file,
  id_mailchimp: f.id_mailchimp ?? undefined,
  date_updated_file: f.date_updated_file ?? f.date_created_file,
  preview: f.url_file,
});

async function readError(res: Response, fallback: string) {
  const body = await res.json().catch(() => null);
  return new Error(body?.error || fallback);
}

export function useFilesPage(initialFiles: FileRecord[], providers: ProviderOption[]) {
  const [files, setFiles] = useState<UploadFile[]>(() => initialFiles.map(toUploadFile));
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [folder, setFolder] = useState<StorageFolder>(providers[0]?.name ?? 'Cloudinary');
  const [isDragging, setIsDragging] = useState(false);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [search, setSearchValue] = useState('');
  const [filterBy, setFilterByValue] = useState('all');
  const [sortBy, setSortByValue] = useState('newest');
  const [folderFilters, setFolderFiltersValue] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(STORAGE_FOLDERS.map((f) => [f, true]))
  );

  // Cambiar un criterio vuelve al principio de la lista
  const resetting =
    <T,>(set: (value: T) => void) =>
    (value: T) => {
      set(value);
      setVisibleCount(PAGE_SIZE);
    };
  const setSearch = resetting(setSearchValue);
  const setFilterBy = resetting(setFilterByValue);
  const setSortBy = resetting(setSortByValue);
  const toggleFolder = (name: string, checked: boolean) => {
    setFolderFiltersValue((prev) => ({ ...prev, [name]: checked }));
    setVisibleCount(PAGE_SIZE);
  };

  const filteredFiles = useMemo(
    () => sortFiles(filterFiles(files, { search, type: filterBy, folders: folderFilters }), sortBy),
    [files, search, filterBy, folderFilters, sortBy]
  );

  const provider = providers.find((p) => p.name === folder);
  const issueOf = (file: QueuedFile) =>
    provider ? getUploadIssue(provider, { mime: file.type_file, size: file.size_file }) : null;

  // Lo que está en cola va siempre primero, sin que los filtros lo oculten.
  // Las incompatibilidades con el destino se muestran antes de subir.
  const queuedFiles: UploadFile[] = queue.map((file) =>
    file.status === 'uploading'
      ? file
      : { ...file, name_folder_file: folder, error: issueOf(file) ?? file.error }
  );
  const displayedFiles = [...queuedFiles, ...filteredFiles.slice(0, visibleCount)];
  const readyCount = queue.filter((f) => f.status !== 'uploading' && !issueOf(f)).length;

  const controllers = useRef(new Map<string, AbortController>());
  // Si el proveedor recibió el archivo pero falló el registro, reintentar no lo sube otra vez
  const stored = useRef(new Map<string, { folder: StorageFolder; result: UploadResult }>());
  const cancelled = useRef(new Set<string>());
  const previews = useRef(new Map<string, string>());

  const releasePreview = (id: string) => {
    const url = previews.current.get(id);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(id);
  };

  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  const patchQueued = (id: string, patch: Partial<QueuedFile>) =>
    setQueue((prev) => prev.map((f) => (f.id_temp === id ? { ...f, ...patch } : f)));

  const dropQueued = (id: string) => {
    setQueue((prev) => prev.filter((f) => f.id_temp !== id));
    stored.current.delete(id);
    releasePreview(id);
  };

  const handleCopy = async (link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Link copiado al portapapeles');
    } catch {
      toast.error('No se pudo copiar el enlace');
    }
  };

  const handleAddFiles = (selected: File[]) => {
    const rejected: string[] = [];
    const added: QueuedFile[] = [];
    const isQueued = (file: File) =>
      [...queue, ...added].some(
        ({ __originalFile: f }) =>
          f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
      );

    for (const file of selected) {
      const format = resolveFormat(file.name, file.type);
      if (!format) {
        rejected.push(file.name);
        continue;
      }
      if (isQueued(file)) continue;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const preview = URL.createObjectURL(file);
      previews.current.set(id, preview);
      added.push({
        id_file: 0,
        id_temp: id,
        name_file: stripExtension(file.name).trim().slice(0, 200) || 'archivo',
        name_folder_file: folder,
        extension_file: `.${getExtension(file.name) || format.exts[0]}`,
        type_file: format.mime,
        size_file: file.size,
        size_file_display: formatBytes(file.size),
        url_file: preview,
        preview,
        date_updated_file: new Date(),
        status: 'queued',
        __originalFile: file,
      });
    }

    if (added.length) setQueue((prev) => [...prev, ...added]);
    if (rejected.length) toast.error(`Formato no permitido: ${rejected.join(', ')}`);
  };

  const uploadOne = async (file: QueuedFile, target: StorageFolder): Promise<boolean> => {
    const id = file.id_temp;
    const controller = new AbortController();
    controllers.current.set(id, controller);
    patchQueued(id, { status: 'uploading', progress: 0, error: undefined, name_folder_file: target });

    try {
      const previous = stored.current.get(id);
      const result =
        previous?.folder === target
          ? previous.result
          : await uploadToStorage(target, file, {
              signal: controller.signal,
              onProgress: (progress) => patchQueued(id, { progress }),
            });
      stored.current.set(id, { folder: target, result });
      patchQueued(id, { progress: 100 });

      const res = await fetch('/api/archivos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name_file: file.name_file,
          name_folder_file: target,
          extension_file: file.extension_file.slice(1),
          type_file: file.type_file,
          size_file: file.size_file,
          url_file: result.url,
          id_mailchimp: result.mailchimpId ?? null,
        }),
      });
      if (!res.ok) throw await readError(res, 'No se pudo registrar el archivo');

      const created: FileRecord = await res.json();
      setFiles((prev) => [toUploadFile(created), ...prev]);
      dropQueued(id);
      return true;
    } catch (error) {
      if (error instanceof UploadCancelled) {
        dropQueued(id);
      } else {
        patchQueued(id, {
          status: 'error',
          progress: undefined,
          error: errorMessage(error, 'No se pudo subir el archivo'),
        });
      }
      return error instanceof UploadCancelled;
    } finally {
      controllers.current.delete(id);
    }
  };

  const handleUpload = async () => {
    const pending = queue.filter((f) => f.status !== 'uploading' && !issueOf(f));
    if (uploading || !pending.length) return;

    const target = folder;
    setUploading(true);
    cancelled.current.clear();
    let failed = 0;
    let done = 0;

    const worker = async () => {
      for (let file = pending.shift(); file; file = pending.shift()) {
        if (cancelled.current.has(file.id_temp)) continue;
        const ok = await uploadOne(file, target);
        if (!ok) failed++;
        else if (!cancelled.current.has(file.id_temp)) done++;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_UPLOADS }, worker));
    setUploading(false);

    if (failed) {
      toast.error(failed === 1 ? 'No se pudo subir 1 archivo' : `No se pudieron subir ${failed} archivos`, {
        description: 'El motivo aparece junto a cada archivo. Puedes volver a intentarlo.',
      });
    }
    if (done) {
      toast.success(failed ? `Archivos subidos: ${done}` : 'Archivos subidos correctamente');
      if (target === 'Vimeo') {
        toast.info('Vimeo procesa el video unos minutos; el enlace es visible cuando termina', {
          duration: 8000,
        });
      }
    }
  };

  const handleRemoveQueued = (file: UploadFile) => {
    if (!file.id_temp) return;
    cancelled.current.add(file.id_temp);
    const controller = controllers.current.get(file.id_temp);
    if (controller) controller.abort();
    else dropQueued(file.id_temp);
  };

  /** Devuelve false si no se guardó. */
  const handleRename = async (file: UploadFile, name: string): Promise<boolean> => {
    if (file.id_temp) {
      patchQueued(file.id_temp, { name_file: name });
      return true;
    }
    try {
      const res = await fetch('/api/archivos', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id_file: file.id_file, name_file: name }),
      });
      if (!res.ok) throw await readError(res, 'No se pudo actualizar el nombre');
      const { date_updated_file } = await res.json();

      setFiles((prev) =>
        prev.map((f) => (f.id_file === file.id_file ? { ...f, name_file: name, date_updated_file } : f))
      );
      toast.success('Nombre actualizado correctamente');
      return true;
    } catch (error) {
      toast.error('No se pudo actualizar el nombre', {
        description: error instanceof TypeError ? 'Revisa tu conexión' : errorMessage(error, ''),
      });
      return false;
    }
  };

  const handleDelete = async (file: UploadFile) => {
    try {
      const res = await fetch(`/api/archivos/${file.id_file}`, { method: 'DELETE' });
      // 404: otra persona ya lo eliminó, así que también se quita de la lista
      if (!res.ok && res.status !== 404) throw await readError(res, 'No se pudo eliminar el archivo');

      setFiles((prev) => prev.filter((f) => f.id_file !== file.id_file));
      toast.success('Archivo eliminado correctamente');
    } catch (error) {
      toast.error(errorMessage(error, 'Error eliminando archivo'));
    }
  };

  return {
    files,
    queue,
    displayedFiles,
    readyCount,
    totalCount: files.length,
    filteredCount: filteredFiles.length,
    shownCount: Math.min(visibleCount, filteredFiles.length),
    showMore: () => setVisibleCount((count) => count + PAGE_SIZE),
    search, setSearch,
    filterBy, setFilterBy,
    sortBy, setSortBy,
    folder, setFolder,
    folderFilters, toggleFolder,
    isDragging, setIsDragging,
    uploading,
    handleCopy, handleAddFiles, handleUpload, handleRemoveQueued, handleRename, handleDelete,
  };
}
