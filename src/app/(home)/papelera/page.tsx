import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { after } from 'next/server';
import { DbUnavailable } from '@/components/db-unavailable';
import { getCurrentUser } from '@/lib/auth-guard';
import { getDbErrorCode } from '@/lib/db';
import { listTrash, purgeExpired } from '@/lib/files/trash';
import { TrashClient } from './TrashClient';

export const metadata: Metadata = { title: 'Papelera' };
export const dynamic = 'force-dynamic';

async function load() {
  try {
    const user = await getCurrentUser();
    return { ok: true, user, trash: user?.role === 'ADMIN' ? await listTrash() : null, now: Date.now() } as const;
  } catch (error) {
    console.error('[papelera]', error);
    return { ok: false, code: getDbErrorCode(error) } as const;
  }
}

export default async function TrashPage() {
  const result = await load();
  if (!result.ok) return <DbUnavailable code={result.code} />;
  if (!result.trash) redirect(result.user ? '/' : '/login');
  after(purgeExpired);
  return <TrashClient initialItems={result.trash.items} initialTotal={result.trash.total} now={result.now} />;
}
