import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { DbUnavailable } from '@/components/db-unavailable';
import { getCurrentUser } from '@/lib/auth-guard';
import { getDbErrorCode } from '@/lib/db';
import { LINK_HOURS, listUsers } from '@/lib/user-admin';
import { UsersClient } from './UsersClient';

export const metadata: Metadata = { title: 'Usuarios' };
export const dynamic = 'force-dynamic';

async function load() {
  try {
    const user = await getCurrentUser();
    return { ok: true, user, users: user?.role === 'ADMIN' ? await listUsers() : null } as const;
  } catch (error) {
    console.error('[usuarios]', error);
    return { ok: false, code: getDbErrorCode(error) } as const;
  }
}

export default async function UsersPage() {
  const result = await load();
  if (!result.ok) return <DbUnavailable code={result.code} />;
  if (!result.users) redirect(result.user ? '/' : '/login');
  return <UsersClient users={result.users} currentId={result.user!.id} linkHours={LINK_HOURS} />;
}
