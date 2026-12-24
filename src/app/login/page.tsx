import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthCard } from '@/components/auth/auth-card';
import { getCurrentUser } from '@/lib/auth-guard';
import { hasExistingAdmin } from '@/lib/users';
import { LoginForm } from './LoginForm';

export const metadata: Metadata = { title: 'Iniciar sesión' };
export const dynamic = 'force-dynamic';

export default async function LoginPage() {
  // Sin base de datos se muestra igualmente el formulario, sin el enlace de registro
  const [user, hasAdmin] = await Promise.all([
    getCurrentUser().catch(() => null),
    hasExistingAdmin().catch(() => true),
  ]);
  if (user) redirect('/');

  return (
    <AuthCard
      title="Iniciar sesión"
      description="Entra para subir y administrar archivos"
      footer={hasAdmin ? undefined : { text: '¿Primera vez?', href: '/register', link: 'Crea el administrador' }}
    >
      <LoginForm />
    </AuthCard>
  );
}
