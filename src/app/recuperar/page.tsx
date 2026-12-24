import type { Metadata } from 'next';
import { AuthCard } from '@/components/auth/auth-card';
import { isRecoveryEnabled, MIN_RECOVERY_TOKEN } from '@/lib/setup-token';
import { RecoverForm } from './RecoverForm';

export const metadata: Metadata = { title: 'Recuperar acceso' };
export const dynamic = 'force-dynamic';

export default function RecoverPage() {
  const enabled = isRecoveryEnabled();
  return (
    <AuthCard
      title="Recuperar acceso"
      description={
        enabled
          ? 'Elige una contraseña nueva con el código de instalación del servidor'
          : `Falta el código de instalación. Define SETUP_TOKEN en el servidor, con al menos ${MIN_RECOVERY_TOKEN} caracteres, y vuelve a desplegar.`
      }
      footer={{ text: '¿La recordaste?', href: '/login', link: 'Inicia sesión' }}
    >
      {enabled && <RecoverForm />}
    </AuthCard>
  );
}
