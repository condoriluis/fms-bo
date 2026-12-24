import { NextResponse } from 'next/server';
import { parseBody, parseId } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { folderErrorResponse } from '@/lib/folders/response';
import { deleteFolder, updateFolder } from '@/lib/folders/store';
import { deleteFolderSchema, updateFolderSchema } from '@/lib/validations/folder';

type Context = { params: Promise<{ id: string }> };

// PATCH: renombrar o mover (solo admin)
export async function PATCH(req: Request, { params }: Context) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  const parsed = await parseBody(req, updateFolderSchema);
  if (!parsed.ok) return parsed.response;

  try {
    await updateFolder(id.data, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return folderErrorResponse(error);
  }
}

// DELETE: elimina la carpeta y mueve su contenido a move_to (solo admin)
export async function DELETE(req: Request, { params }: Context) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  const parsed = await parseBody(req, deleteFolderSchema);
  if (!parsed.ok) return parsed.response;

  try {
    await deleteFolder(id.data, parsed.data.move_to);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return folderErrorResponse(error);
  }
}
