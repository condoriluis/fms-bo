import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-guard';
import { db } from '@/lib/db';
import { removeFromStorage, StorageError } from '@/lib/storage/remove';

const MAX_INT4 = 2_147_483_647;

// DELETE: borra el archivo del proveedor y después su registro (solo admin)
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > MAX_INT4) {
    return NextResponse.json({ error: 'ID de archivo inválido' }, { status: 400 });
  }

  try {
    const file = await db.file.findUnique({ where: { id_file: id } });
    if (!file) return NextResponse.json({ error: 'El archivo ya no existe' }, { status: 404 });

    try {
      await removeFromStorage(file);
    } catch (error) {
      // El registro se conserva para poder reintentar
      console.error(`[archivos] no se pudo borrar ${id} de ${file.name_folder_file}:`, error);
      const reason =
        error instanceof StorageError
          ? error.message
          : `No se pudo eliminar el archivo de ${file.name_folder_file}`;
      return NextResponse.json({ error: reason }, { status: 502 });
    }

    // deleteMany no falla si otra petición borró el registro a la vez
    await db.file.deleteMany({ where: { id_file: id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(`[archivos] error eliminando ${id}:`, error);
    return NextResponse.json({ error: 'Error al eliminar archivo' }, { status: 500 });
  }
}
