import 'server-only';
import type { File as FileModel } from '@prisma/client';
import { db, withRetry } from '@/lib/db';
import { removeFromStorage, StorageError } from '@/lib/storage/remove';
import { purgePendingUploads } from './pending-uploads';
import { TRASH_DAYS } from './types';

const MAX_PER_RUN = 5;
const DAY = 24 * 60 * 60_000;
export const TRASH_LIMIT = 200;

export async function listTrash() {
  const where = { deleted_at: { not: null } };
  const [items, total] = await withRetry(() =>
    Promise.all([
      db.file.findMany({ where, orderBy: [{ deleted_at: 'desc' }, { id_file: 'desc' }], take: TRASH_LIMIT }),
      db.file.count({ where }),
    ])
  );
  return { items, total };
}

export type DeleteResult = { ok: true } | { ok: false; reason: string };

/** Borra el archivo del proveedor y después su registro. Si el primero falla, el registro se conserva. */
export async function deleteForever(file: FileModel): Promise<DeleteResult> {
  try {
    await removeFromStorage(file);
  } catch (error) {
    console.error(`[papelera] no se pudo borrar ${file.id_file} de ${file.name_folder_file}:`, error);
    return {
      ok: false,
      reason: error instanceof StorageError ? error.message : `No se pudo eliminar el archivo de ${file.name_folder_file}`,
    };
  }
  // deleteMany no falla si otra petición borró el registro a la vez
  await db.file.deleteMany({ where: { id_file: file.id_file } });
  return { ok: true };
}

/**
 * Elimina lo que lleva más de 30 días en la papelera y las subidas a medias. Se llama con after()
 * cuando un admin la usa, así que no necesita una tarea programada.
 */
export async function purgeExpired() {
  await purgePendingUploads();
  try {
    const where = { deleted_at: { lt: new Date(Date.now() - TRASH_DAYS * DAY) } };
    const total = await db.file.count({ where });
    // Desde un punto al azar: los que siempre fallan no bloquean a los demás
    const skip = Math.floor(Math.random() * Math.max(1, total - MAX_PER_RUN + 1));
    const expired = await db.file.findMany({ where, orderBy: { id_file: 'asc' }, skip, take: MAX_PER_RUN });
    await Promise.all(expired.map(deleteForever));
  } catch (error) {
    console.error('[papelera] limpieza:', error);
  }
}
