import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-guard';
import { trackUpload } from '@/lib/files/pending-uploads';
import { readUpload } from '@/lib/storage/read-upload';

export async function POST(req: NextRequest) {

  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const upload = await readUpload(req, 'Mailchimp');
  if (!upload.ok) return upload.response;

  const apiKey = process.env.MAILCHIMP_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Falta la API KEY de Mailchimp' }, { status: 400 });
  }

  const serverPrefix = apiKey.split('-')[1];

  const payload = {
    name: upload.file.name,
    file_data: upload.bytes.toString('base64'),
  };

  try {
    const res = await fetch(`https://${serverPrefix}.api.mailchimp.com/3.0/file-manager/files`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`anystring:${apiKey}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok) {
      throw new Error(data.detail || 'Error uploading file to Mailchimp');
    }

    await trackUpload({ name_folder_file: 'Mailchimp', url_file: data.full_size_url, id_mailchimp: data.id });
    return NextResponse.json({ id: data.id, url: data.full_size_url });
   
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 });
  }
}
