import { NextRequest, NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { requireUser } from '@/lib/auth-guard';
import { parseBody } from '@/lib/api';
import { trackUpload } from '@/lib/files/pending-uploads';
import { buildStorageKey } from '@/lib/storage/key';
import { getProvider } from '@/lib/storage/providers';
import { getUploadIssue } from '@/lib/storage/rules';
import { signUploadSchema } from '@/lib/validations/file';

// POST: firma los parámetros para que el navegador suba directo a Cloudinary
// (las functions de Vercel tienen límite de 4.5MB en el body, el archivo no debe pasar por aquí)
export async function POST(req: NextRequest) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const parsed = await parseBody(req, signUploadSchema);
  if (!parsed.ok) return parsed.response;
  const { fileName, mimeType, size } = parsed.data;

  const issue = getUploadIssue(getProvider('Cloudinary'), { mime: mimeType, size });
  if (issue) return NextResponse.json({ error: issue }, { status: 400 });

  const apiKey = process.env.CLOUDINARY_API_KEY;
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!apiKey || !cloudName || !apiSecret) {
    return NextResponse.json({ error: 'Faltan las credenciales de Cloudinary' }, { status: 400 });
  }

  try {
    const resourceType = mimeType.startsWith('image/')
      ? 'image'
      : /^(video|audio)\//.test(mimeType)
        ? 'video'
        : 'raw';

    // En "raw" se mantiene sin extensión: Cloudinary puede bloquear la entrega
    // de enlaces .pdf y .zip según la configuración de la cuenta
    const publicId = buildStorageKey(fileName).key;
    const timestamp = Math.round(Date.now() / 1000);

    // Solo los parámetros enviados en el FormData (excepto file, api_key y cloud_name) se firman
    const signature = cloudinary.utils.api_sign_request(
      { folder: 'files', public_id: publicId, timestamp },
      apiSecret
    );

    await trackUpload({
      name_folder_file: 'Cloudinary',
      url_file: `https://res.cloudinary.com/${cloudName}/${resourceType}/upload/files/${publicId}`,
      // La URL final añade la versión y la extensión
      match_key: `/files/${publicId}`,
    });
    return NextResponse.json({ signature, timestamp, apiKey, cloudName, publicId, resourceType });
  } catch (error) {
    console.error('[cloudinary]', error);
    return NextResponse.json({ error: 'No se pudo firmar la subida' }, { status: 500 });
  }
}
