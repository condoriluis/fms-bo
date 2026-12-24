import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireUser } from '@/lib/auth-guard';
import { parseBody } from '@/lib/api';
import { trackUpload } from '@/lib/files/pending-uploads';
import { buildStorageKey } from '@/lib/storage/key';
import { getProvider } from '@/lib/storage/providers';
import { getUploadIssue } from '@/lib/storage/rules';
import { signUploadSchema } from '@/lib/validations/file';

// POST: genera una presigned URL para que el navegador suba directo a S3
// (las functions de Vercel tienen límite de 4.5MB en el body, el archivo no debe pasar por aquí)
export async function POST(req: NextRequest) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const parsed = await parseBody(req, signUploadSchema);
  if (!parsed.ok) return parsed.response;
  const { fileName, mimeType, size } = parsed.data;

  const issue = getUploadIssue(getProvider('AWS S3'), { mime: mimeType, size });
  if (issue) return NextResponse.json({ error: issue }, { status: 400 });

  const bucket = process.env.AWS_BUCKET_NAME;
  const region = process.env.AWS_REGION;
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!bucket || !region || !accessKeyId || !secretAccessKey) {
    return NextResponse.json({ error: 'Falta la configuración de AWS S3' }, { status: 400 });
  }

  try {
    const { key: name, ext } = buildStorageKey(fileName);
    const key = `uploads/${name}${ext && `.${ext}`}`;

    const uploadUrl = await getSignedUrl(
      new S3Client({ region, credentials: { accessKeyId, secretAccessKey } }),
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        ContentType: mimeType,
        ACL: 'public-read',
      }),
      { expiresIn: 300 }
    );

    const publicUrl = `https://${bucket}.s3.${region}.amazonaws.com/${key}`;
    await trackUpload({ name_folder_file: 'AWS S3', url_file: publicUrl });
    return NextResponse.json({ uploadUrl, publicUrl });
  } catch (error) {
    console.error('[s3]', error);
    return NextResponse.json({ error: 'No se pudo generar la URL de subida' }, { status: 500 });
  }
}
