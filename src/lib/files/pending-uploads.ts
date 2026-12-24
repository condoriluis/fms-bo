import 'server-only';
import { db } from '@/lib/db';
import { removeFromStorage } from '@/lib/storage/remove';
import type { StorageFolder } from '@/lib/storage/rules';

const MAX_PER_RUN = 5;
const GRACE_HOURS = 48;

interface PendingUpload {
  name_folder_file: StorageFolder;
  url_file: string;
  id_mailchimp?: number;
  /** Parte única de la URL final, si aún no se conoce entera. */
  match_key?: string;
}

/** Anota que se va a subir algo. Si falla no impide la subida: solo se pierde la limpieza. */
export async function trackUpload({ match_key, ...upload }: PendingUpload) {
  try {
    await db.pendingUpload.create({ data: { ...upload, match_key: match_key ?? upload.url_file } });
  } catch (error) {
    console.error('[subidas] no se pudo anotar:', error);
  }
}

/** El archivo ya está en la lista. */
export async function untrackUpload(url: string) {
  try {
    await db.$executeRaw`DELETE FROM pending_uploads WHERE position(match_key in ${url}) > 0`;
  } catch (error) {
    // Sin consecuencias: la limpieza comprueba de nuevo que no esté registrado
    console.error('[subidas] no se pudo quitar la anotación:', error);
  }
}

/** Borra del proveedor lo que se empezó a subir y nunca llegó a la lista. */
export async function purgePendingUploads() {
  try {
    const where = { created_at: { lt: new Date(Date.now() - GRACE_HOURS * 60 * 60_000) } };
    const total = await db.pendingUpload.count({ where });
    // Desde un punto al azar: los que siempre fallan no bloquean a los demás
    const skip = Math.floor(Math.random() * Math.max(1, total - MAX_PER_RUN + 1));
    const expired = await db.pendingUpload.findMany({ where, orderBy: { id: 'asc' }, skip, take: MAX_PER_RUN });
    await Promise.all(
      expired.map(async (upload) => {
        // Incluye la papelera. Esta consulta es lo que protege los archivos en uso
        const [used] = await db.$queryRaw<Array<{ used: boolean }>>`
          SELECT EXISTS (SELECT 1 FROM files WHERE position(${upload.match_key} in url_file) > 0) AS used`;
        if (!used) return;
        if (!used.used) {
          try {
            await removeFromStorage(upload);
          } catch (error) {
            console.error(`[subidas] no se pudo limpiar ${upload.id} de ${upload.name_folder_file}:`, error);
            return;
          }
        }
        await db.pendingUpload.deleteMany({ where: { id: upload.id } });
      })
    );
  } catch (error) {
    console.error('[subidas] limpieza:', error);
  }
}
