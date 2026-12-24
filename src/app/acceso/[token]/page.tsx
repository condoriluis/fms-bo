import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { DbUnavailable } from '@/components/db-unavailable';
import { getDbErrorCode } from '@/lib/db';
import { findLinkUser } from '@/lib/user-admin';
import { AccessForm } from './AccessForm';

export const metadata: Metadata = { title: 'Elegir contraseña', referrer: 'no-referrer' };
export const dynamic = 'force-dynamic';

export default async function AccessPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result = await findLinkUser(token).then(
    (user) => ({ ok: true, user }) as const,
    (error: unknown) => {
      console.error('[acceso]', error);
      return { ok: false, code: getDbErrorCode(error) } as const;
    }
  );
  if (!result.ok) return <main><DbUnavailable code={result.code} /></main>;
  const { user } = result;
  if (!user) {
    return (
      <AuthCard
        title="Este enlace ya no sirve"
        description="Caducó, ya se usó o se creó otro más reciente. Pide uno nuevo a un administrador."
        footer={{ text: '¿Ya tienes contraseña?', href: '/login', link: 'Inicia sesión' }}
      >
        {null}
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title={user.pending ? `Hola, ${user.name}` : 'Nueva contraseña'}
      description={user.pending ? 'Elige una contraseña para entrar' : 'Se cerrará tu sesión en los demás dispositivos'}
    >
      <AccessForm token={token} email={user.email} />
    </AuthCard>
  );
}
