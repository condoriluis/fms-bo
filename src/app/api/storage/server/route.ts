import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-guard';
import { buildStorageKey } from '@/lib/storage/key';
import { isServerStorageEnabled } from '@/lib/storage/providers';
import { readUpload } from '@/lib/storage/read-upload';

export async function POST(req: NextRequest) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  if (!isServerStorageEnabled()) {
    return NextResponse.json(
      { error: 'El almacenamiento en el servidor no está habilitado' },
      { status: 404 }
    );
  }

  const upload = await readUpload(req, 'Server');
  if (!upload.ok) return upload.response;

  try {
    const uploadDir = path.join(process.cwd(), 'public', 'assets', 'images');
    await mkdir(uploadDir, { recursive: true });

    const { key, ext } = buildStorageKey(upload.file.name);
    await writeFile(path.join(uploadDir, `${key}.${ext}`), upload.bytes);

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
    return NextResponse.json({ url: new URL(`/assets/images/${key}.${ext}`, siteUrl).href });
  } catch (error) {
    console.error('[server-storage]', error);
    return NextResponse.json({ error: 'Error al subir el archivo' }, { status: 500 });
  }
}
