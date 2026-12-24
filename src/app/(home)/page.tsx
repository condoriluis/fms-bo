import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { DbUnavailable } from '@/components/db-unavailable';
import { getCurrentUser } from '@/lib/auth-guard';
import { listFiles } from '@/lib/files/list';
import { parseFilesQuery, toSearchParams } from '@/lib/files/query';
import { hydrateVimeoThumbnails } from '@/lib/files/vimeo-thumbnails';
import { getAvailableProviders } from '@/lib/storage/providers';
import { FilesClient } from './FilesClient';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function load(searchParams: SearchParams) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) {
    if (typeof value === 'string') params.set(key, value);
  }
  const query = parseFilesQuery(params);
  try {
    const user = await getCurrentUser();
    const page = user ? await listFiles(query) : null;
    return { ok: true, user, page, search: toSearchParams(query).toString() } as const;
  } catch (error) {
    console.error('[archivos]', error);
    return { ok: false } as const;
  }
}

export default async function HomePage({ searchParams }: { searchParams: SearchParams }) {
  const result = await load(searchParams);
  if (!result.ok) return <DbUnavailable />;

  const { user, page, search } = result;
  if (!user || !page) redirect('/login');
  after(() => hydrateVimeoThumbnails(page.items));

  return (
    <Suspense>
      <FilesClient
        initialPage={page}
        initialSearch={search}
        providers={getAvailableProviders()}
        isAdmin={user.role === 'ADMIN'}
      />
    </Suspense>
  );
}
