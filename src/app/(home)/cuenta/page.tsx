import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { DbUnavailable } from '@/components/db-unavailable';
import { Button } from '@/components/ui';
import { getCurrentUser } from '@/lib/auth-guard';
import { getDbErrorCode } from '@/lib/db';
import { roleLabel } from '@/lib/labels';
import { PasswordForm } from './PasswordForm';

export const metadata: Metadata = { title: 'Mi cuenta' };
export const dynamic = 'force-dynamic';

export default async function AccountPage() {
  const result = await getCurrentUser().then(
    (user) => ({ ok: true, user }) as const,
    (error: unknown) => ({ ok: false, code: getDbErrorCode(error) }) as const
  );
  if (!result.ok) return <DbUnavailable code={result.code} />;
  const { user } = result;
  if (!user) redirect('/login');

  return (
    <div className="container max-w-xl space-y-4 py-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2 max-md:h-11">
        <Link href="/"><ArrowLeft /> Volver a los archivos</Link>
      </Button>
      <h1 className="text-2xl font-semibold tracking-tight">Mi cuenta</h1>
      <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-lg border bg-card p-4 text-sm">
        <dt className="text-muted-foreground">Nombre</dt><dd className="min-w-0 break-words">{user.name}</dd>
        <dt className="text-muted-foreground">Email</dt><dd className="min-w-0 break-words">{user.email}</dd>
        <dt className="text-muted-foreground">Rol</dt><dd>{roleLabel(user.role)}</dd>
      </dl>
      <section aria-labelledby="cambiar" className="space-y-4 rounded-lg border bg-card p-4">
        <div>
          <h2 id="cambiar" className="font-semibold">Cambiar contraseña</h2>
          <p className="text-sm text-muted-foreground">Se cerrará tu sesión en los demás dispositivos.</p>
        </div>
        <PasswordForm email={user.email} />
      </section>
    </div>
  );
}
