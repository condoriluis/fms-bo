import 'server-only';
import { NextResponse } from 'next/server';
import { matchesSignature, resolveFormat } from './formats';
import { getProvider } from './providers';
import { getUploadIssue, type StorageFolder } from './rules';

type Upload =
  | { ok: true; file: File; bytes: Buffer }
  | { ok: false; response: NextResponse };

/** Lee y valida un archivo cuyos bytes pasan por nuestra API. */
export async function readUpload(req: Request, folder: StorageFolder): Promise<Upload> {
  const reject = (error: string): Upload => ({
    ok: false,
    response: NextResponse.json({ error }, { status: 400 }),
  });

  const formData = await req.formData().catch(() => null);
  const file = formData?.get('file');
  if (!(file instanceof File)) return reject('No se proporcionó ningún archivo');

  const format = resolveFormat(file.name, file.type);
  if (!format) return reject('Formato no permitido');

  const issue = getUploadIssue(getProvider(folder), { mime: format.mime, size: file.size });
  if (issue) return reject(issue);

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!matchesSignature(bytes, format.mime)) return reject('El contenido no corresponde al tipo de archivo');

  return { ok: true, file, bytes };
}
