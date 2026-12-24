import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { requireUser } from '@/lib/auth-guard';
import { isServerStorageEnabled } from '@/lib/storage/providers';

function sanitizeFileName(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9.\-_]/g, '');
}

export async function POST(req: NextRequest) {
  try {

    const guard = await requireUser('ADMIN');
    if (!guard.ok) return guard.response;

    if (!isServerStorageEnabled()) {
      return NextResponse.json(
        { error: 'El almacenamiento en el servidor no está habilitado' },
        { status: 404 }
      );
    }

    const formData = await req.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { error: 'No se proporcionó ningún archivo' },
        { status: 400 }
      );
    }

    const allowedTypes = [
      'application/zip',
      'text/plain',
      'audio/mpeg',
      'application/pdf',
    ];
    const isImage = file.type.startsWith('image/');
    const isAllowed = allowedTypes.includes(file.type);

    if (!isImage && !isAllowed) {
      return NextResponse.json(
        { error: 'Solo se permiten archivos de imagen, zip, txt, mp3 o pdf' },
        { status: 400 }
      );
    }

    const uploadDir = path.join(process.cwd(), 'public', 'assets', 'images');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const safeFileName = sanitizeFileName(file.name);
    const filePath = path.join(uploadDir, safeFileName);
    fs.writeFileSync(filePath, buffer);

    const url = `${process.env.NEXT_PUBLIC_SITE_URL}/assets/images/${safeFileName}`;
    return NextResponse.json({ url });
  } catch {
    return NextResponse.json({ error: 'Error al subir el archivo' }, { status: 500 });
  }
}
