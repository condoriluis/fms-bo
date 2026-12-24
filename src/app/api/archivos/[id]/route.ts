import { after, NextResponse } from 'next/server';
import { parseId } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { db } from '@/lib/db';
import { deleteForever, purgeExpired } from '@/lib/files/trash';

// DELETE: mueve a la papelera. Con ?definitivo=1 borra del proveedor algo que
// ya está en la papelera (solo admin)
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  const gone = () => NextResponse.json({ error: 'El archivo ya no existe' }, { status: 404 });

  try {
    if (new URL(req.url).searchParams.get('definitivo') !== '1') {
      const { count } = await db.file.updateMany({
        where: { id_file: id.data, deleted_at: null },
        data: { deleted_at: new Date() },
      });
      after(purgeExpired);
      return count ? NextResponse.json({ ok: true }) : gone();
    }

    const file = await db.file.findFirst({ where: { id_file: id.data, deleted_at: { not: null } } });
    if (!file) return gone();
    const result = await deleteForever(file);
    return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.reason }, { status: 502 });
  } catch (error) {
    console.error(`[archivos] error eliminando ${id.data}:`, error);
    return NextResponse.json({ error: 'Error al eliminar archivo' }, { status: 500 });
  }
}
