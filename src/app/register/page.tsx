import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { DbUnavailable } from '@/components/db-unavailable';
import { getDbErrorCode } from '@/lib/db';
import { isSetupTokenRequired } from '@/lib/setup-token';
import { hasExistingAdmin } from '@/lib/users';
import { RegisterForm } from './RegisterForm';

export const metadata: Metadata = { title: 'Crear cuenta' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const hasAdmin = await hasExistingAdmin().catch((error: unknown) => {
    console.error('[register]', error);
    return { code: getDbErrorCode(error) };
  });
  if (typeof hasAdmin === 'object') return <main><DbUnavailable code={hasAdmin.code} /></main>;
  if (hasAdmin) notFound(); // Solo se registra el primer administrador

  return (
    <AuthCard
      title="Crear cuenta"
      description="Registra el primer administrador"
      footer={{ text: '¿Ya tienes cuenta?', href: '/login', link: 'Inicia sesión' }}
    >
      <RegisterForm needsSetupToken={isSetupTokenRequired()} />
    </AuthCard>
  );
}
