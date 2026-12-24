import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth-guard';

export async function POST(req: NextRequest) {

  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;

  const formData = await req.formData();
  const file = formData.get('file') as File;

  if (!file) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  const apiKey = process.env.MAILCHIMP_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'Falta la API KEY de Mailchimp' }, { status: 400 });
  }

  const serverPrefix = apiKey.split('-')[1];

  const arrayBuffer = await file.arrayBuffer();
  const base64File = Buffer.from(arrayBuffer).toString('base64');

  const payload = {
    name: file.name,
    file_data: base64File,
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

    return NextResponse.json({ id: data.id, url: data.full_size_url });
   
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Unknown error' }, { status: 500 });
  }
}
