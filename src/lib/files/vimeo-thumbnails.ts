import 'server-only';
import type { File as FileModel } from '@prisma/client';
import { db } from '@/lib/db';
import { fetchVimeoThumbnail, parseVimeoId } from '@/lib/vimeo';

const MAX_PER_RUN = 5;
const MAX_ATTEMPTS = 10;
const MINUTE = 60_000;

// En memoria: cada instancia empieza de cero, pero nunca retrasa la página
const attempts = new Map<number, { count: number; next: number }>();

/**
 * Vimeo genera la miniatura minutos después de la subida. Se llama con after(),
 * cuando la respuesta ya salió, y espera cada vez más entre intentos.
 */
export async function hydrateVimeoThumbnails(files: FileModel[]) {
  const now = Date.now();
  const targets = files
    .filter((file) => {
      if (file.thumbnail_vimeo_file !== null || !parseVimeoId(file.url_file)) return false;
      const previous = attempts.get(file.id_file);
      return !previous || (previous.count < MAX_ATTEMPTS && previous.next <= now);
    })
    .slice(0, MAX_PER_RUN);

  await Promise.all(
    targets.map(async (file) => {
      const count = (attempts.get(file.id_file)?.count ?? 0) + 1;
      attempts.set(file.id_file, { count, next: now + MINUTE * 2 ** (count - 1) });

      const thumbnail = await fetchVimeoThumbnail(parseVimeoId(file.url_file)!);
      if (!thumbnail) return;
      await db.file.updateMany({
        where: { id_file: file.id_file },
        data: { thumbnail_vimeo_file: thumbnail },
      });
      attempts.delete(file.id_file);
    })
  ).catch((error) => console.error('[vimeo] miniaturas:', error));
}
