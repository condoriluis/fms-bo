import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-guard';
import { parseBody } from '@/lib/api';
import { trackUpload } from '@/lib/files/pending-uploads';
import { getProvider } from '@/lib/storage/providers';
import { getUploadIssue } from '@/lib/storage/rules';
import { signUploadSchema } from '@/lib/validations/file';
import { vimeoHeaders } from '@/lib/vimeo';

const VIMEO_API = 'https://api.vimeo.com';

// POST: crea el video en Vimeo y devuelve el upload_link para que el
// navegador suba los bytes directo con PATCH (tus)
// (las functions de Vercel tienen límite de 4.5MB en el body, el archivo no debe pasar por aquí)
export async function POST(req: NextRequest) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const accessToken = process.env.VIMEO_ACCESS_TOKEN;
  if (!accessToken) {
    return NextResponse.json({ error: 'Falta el ACCESS TOKEN de Vimeo' }, { status: 400 });
  }

  const parsed = await parseBody(req, signUploadSchema);
  if (!parsed.ok) return parsed.response;
  const { fileName: name, mimeType, size } = parsed.data;

  const issue = getUploadIssue(getProvider('Vimeo'), { mime: mimeType, size });
  if (issue) return NextResponse.json({ error: issue }, { status: 400 });

  try {
    const createRes = await fetch(`${VIMEO_API}/me/videos`, {
      method: 'POST',
      headers: vimeoHeaders(accessToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        name,
        // Público explícito para que el enlace sea visible sin importar los
        // valores por defecto de privacidad de la cuenta
        privacy: { view: 'anybody' },
        upload: { approach: 'tus', size },
      }),
    });

    const created = await createRes.json().catch(() => null);
    if (!createRes.ok) {
      throw new Error(created?.error || 'Error creando el video en Vimeo');
    }

    const uploadLink = created?.upload?.upload_link;
    const videoUrl = created?.link;
    if (!uploadLink || !videoUrl) {
      throw new Error('No se obtuvo el link de subida de Vimeo');
    }

    await trackUpload({ name_folder_file: 'Vimeo', url_file: videoUrl });
    // El upload_link se autentica solo (ticket firmado); el token NO se expone al navegador
    return NextResponse.json({ uploadLink, url: videoUrl });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Upload failed' },
      { status: 500 }
    );
  }
}
