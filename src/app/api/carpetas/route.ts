import { NextResponse } from 'next/server';
import { parseBody } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { folderErrorResponse } from '@/lib/folders/response';
import { createFolder, listFolders } from '@/lib/folders/store';
import { createFolderSchema } from '@/lib/validations/folder';

// GET: todas las carpetas (público, como el listado)
export async function GET() {
  try {
    return NextResponse.json({ folders: await listFolders() });
  } catch (error) {
    return folderErrorResponse(error);
  }
}

// POST: crear carpeta (solo admin)
export async function POST(req: Request) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const parsed = await parseBody(req, createFolderSchema);
  if (!parsed.ok) return parsed.response;

  try {
    return NextResponse.json(await createFolder(parsed.data.name, parsed.data.parent_id), { status: 201 });
  } catch (error) {
    return folderErrorResponse(error);
  }
}
