'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { fetchJson } from '@/lib/fetch-json';
import { getExtension, resolveFormat, stripExtension } from '@/lib/storage/formats';
import { getUploadIssue, type ProviderOption, type StorageFolder } from '@/lib/storage/rules';
import { uploadToStorage, UploadCancelled, type UploadResult } from '@/lib/uploads';

const PARALLEL_UPLOADS = 3;
const LAST_FOLDER_KEY = 'fms_last_folder';

export interface QueueItem {
  id: string;
  file: File;
  name: string;
  ext: string;
  mime: string;
  preview: string;
  status: 'queued' | 'uploading' | 'done' | 'error';
  progress: number;
  error?: string;
  url?: string;
}

const readLastFolder = () => {
  try {
    return localStorage.getItem(LAST_FOLDER_KEY);
  } catch {
    return null;
  }
};

const isPending = (item: QueueItem) => item.status === 'queued' || item.status === 'error';

export function useUploadQueue(providers: ProviderOption[], folderId: number | null, onUploaded: () => void) {
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [chosen, setChosen] = useState<StorageFolder | null>(null);
  const [lastUsed, setLastUsed] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const controllers = useRef(new Map<string, AbortController>());
  // Si el proveedor recibió el archivo pero falló el registro, reintentar no lo sube otra vez
  const stored = useRef(new Map<string, { folder: StorageFolder; result: UploadResult }>());
  const removed = useRef(new Set<string>());
  const previews = useRef(new Map<string, string>());

  const issueIn = (provider: ProviderOption | undefined, item: QueueItem) =>
    provider ? getUploadIssue(provider, { mime: item.mime, size: item.file.size }) : null;

  // Destino: el elegido a mano; si no, el primero que acepta todos los archivos
  const pending = queue.filter(isPending);
  const onlyVideos = pending.length > 0 && pending.every((i) => i.mime.startsWith('video/'));
  const preferred = [lastUsed, onlyVideos ? 'Vimeo' : null, ...providers.map((p) => p.name)];
  const recommended = preferred
    .map((name) => providers.find((p) => p.name === name))
    .find((p) => p && pending.every((item) => !issueIn(p, item)));
  const folder = chosen ?? recommended?.name ?? providers[0]?.name ?? 'Cloudinary';
  const provider = providers.find((p) => p.name === folder);

  const issueOf = (item: QueueItem) => (isPending(item) ? issueIn(provider, item) : null);
  const ready = pending.filter((item) => !issueOf(item));

  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const patch = (id: string, change: Partial<QueueItem>) =>
    setQueue((prev) => prev.map((item) => (item.id === id ? { ...item, ...change } : item)));

  const drop = (id: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== id));
    stored.current.delete(id);
    const url = previews.current.get(id);
    if (url) URL.revokeObjectURL(url);
    previews.current.delete(id);
  };

  /** Devuelve cuántos archivos se añadieron. */
  const add = (files: File[]): number => {
    if (!uploading) {
      setLastUsed(readLastFolder());
      if (!pending.length) setChosen(null);
    }
    const rejected: string[] = [];
    const added: QueueItem[] = [];
    const isQueued = (file: File) =>
      [...queue.filter((i) => i.status !== 'done'), ...added].some(
        ({ file: f }) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified
      );

    for (const file of files) {
      const format = resolveFormat(file.name, file.type);
      if (!format) {
        rejected.push(file.name);
        continue;
      }
      if (isQueued(file)) continue;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const preview = format.kind === 'image' ? URL.createObjectURL(file) : '';
      if (preview) previews.current.set(id, preview);
      added.push({
        id,
        file,
        name: stripExtension(file.name).trim().slice(0, 200) || 'archivo',
        ext: getExtension(file.name) || format.exts[0]!,
        mime: format.mime,
        preview,
        status: 'queued',
        progress: 0,
      });
    }

    if (added.length) setQueue((prev) => [...prev, ...added]);
    if (rejected.length) {
      toast.error(`Formato no permitido: ${rejected.join(', ')}`, {
        description: 'Se aceptan imágenes, videos, audio, PDF, ZIP y TXT.',
      });
    }
    return added.length;
  };

  const uploadOne = async (item: QueueItem, target: StorageFolder, destination: number | null): Promise<boolean> => {
    const { id } = item;
    const name = item.name.trim() || stripExtension(item.file.name).slice(0, 200) || 'archivo';
    const controller = new AbortController();
    controllers.current.set(id, controller);
    patch(id, { name, status: 'uploading', progress: 0, error: undefined });

    try {
      const previous = stored.current.get(id);
      const result =
        previous?.folder === target
          ? previous.result
          : await uploadToStorage(
              target,
              { file: item.file, mime: item.mime, name },
              { signal: controller.signal, onProgress: (progress) => patch(id, { progress }) }
            );
      stored.current.set(id, { folder: target, result });
      patch(id, { progress: 100 });

      await fetchJson(
        '/api/archivos',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name_file: name,
            name_folder_file: target,
            extension_file: item.ext,
            type_file: item.mime,
            size_file: item.file.size,
            url_file: result.url,
            id_mailchimp: result.mailchimpId ?? null,
            folder_id: destination,
          }),
        },
        'No se pudo registrar el archivo'
      );
      patch(id, { status: 'done', url: result.url });
      return true;
    } catch (error) {
      if (error instanceof UploadCancelled) drop(id);
      else {
        patch(id, {
          status: 'error',
          error: (error instanceof Error && error.message) || 'No se pudo subir el archivo',
        });
      }
      return false;
    } finally {
      controllers.current.delete(id);
    }
  };

  const start = async () => {
    if (uploading || !ready.length) return;
    const target = folder;
    // Se fija al empezar: se puede abrir otra carpeta mientras sube
    const destination = folderId;
    const waiting = [...ready];
    setChosen(target);
    setUploading(true);
    removed.current.clear();
    let done = 0;
    let failed = 0;

    const worker = async () => {
      for (let item = waiting.shift(); item; item = waiting.shift()) {
        if (removed.current.has(item.id)) continue;
        if (await uploadOne(item, target, destination)) done++;
        else if (!removed.current.has(item.id)) failed++;
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_UPLOADS }, worker));

    setUploading(false);
    // Lo que falló se reintenta en el mismo destino
    if (!failed) setChosen(null);
    if (done) {
      setLastUsed(target);
      try {
        localStorage.setItem(LAST_FOLDER_KEY, target);
      } catch {
        // Sin almacenamiento local solo se pierde la preferencia
      }
      toast.success(done === 1 ? 'Archivo subido' : `${done} archivos subidos`);
      onUploaded();
    }
    if (failed) {
      toast.error(failed === 1 ? 'No se pudo subir 1 archivo' : `No se pudieron subir ${failed} archivos`, {
        description: 'El motivo aparece junto a cada archivo. Puedes volver a intentarlo.',
      });
    }
  };

  const remove = (id: string) => {
    removed.current.add(id);
    const controller = controllers.current.get(id);
    if (controller) controller.abort();
    else drop(id);
  };

  return {
    queue,
    add,
    remove,
    rename: (id: string, name: string) => patch(id, { name }),
    clearDone: () => queue.filter((i) => i.status === 'done').forEach((i) => drop(i.id)),
    folder,
    setFolder: setChosen,
    incompatible: (option: ProviderOption) => pending.filter((item) => issueIn(option, item)).length,
    issueOf,
    readyCount: ready.length,
    pendingCount: pending.length,
    uploading,
    start,
  };
}

export type UploadQueueState = ReturnType<typeof useUploadQueue>;
