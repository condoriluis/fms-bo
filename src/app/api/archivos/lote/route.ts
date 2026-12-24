import { after, NextResponse } from 'next/server';
import { parseBody } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { db, isMissingFolder } from '@/lib/db';
import { purgeExpired } from '@/lib/files/trash';
import { bulkSchema } from '@/lib/validations/file';

// POST: papelera, restaurar o mover varios archivos a la vez (solo admin).
// Los que ya no están se ignoran; `count` indica cuántos cambiaron.
export async function POST(req: Request) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const parsed = await parseBody(req, bulkSchema);
  if (!parsed.ok) return parsed.response;
  const { ids, ...change } = parsed.data;

  const active = { id_file: { in: ids }, deleted_at: null };
  try {
    switch (change.action) {
      case 'trash': {
        const { count } = await db.file.updateMany({ where: active, data: { deleted_at: new Date() } });
        after(purgeExpired);
        return NextResponse.json({ count });
      }
      case 'restore':
        return NextResponse.json(
          await db.file.updateMany({
            where: { id_file: { in: ids }, deleted_at: { not: null } },
            data: { deleted_at: null },
          })
        );
      case 'move':
        return NextResponse.json(await db.file.updateMany({ where: active, data: { folder_id: change.folder_id } }));
    }
  } catch (error) {
    if (isMissingFolder(error)) return NextResponse.json({ error: 'La carpeta ya no existe' }, { status: 400 });
    console.error('[lote]', error);
    return NextResponse.json({ error: 'No se pudo completar la acción. Inténtalo de nuevo.' }, { status: 500 });
  }
}
