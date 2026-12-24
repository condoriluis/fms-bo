import { NextResponse } from 'next/server';
import { parseId } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { db } from '@/lib/db';

// POST: saca el archivo de la papelera (solo admin)
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;

  try {
    const { count } = await db.file.updateMany({
      where: { id_file: id.data, deleted_at: { not: null } },
      data: { deleted_at: null },
    });
    if (!count) return NextResponse.json({ error: 'El archivo ya no está en la papelera' }, { status: 404 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(`[archivos] error restaurando ${id.data}:`, error);
    return NextResponse.json({ error: 'No se pudo restaurar el archivo' }, { status: 500 });
  }
}
