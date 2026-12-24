'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useForm } from 'react-hook-form';
import { registerAction } from '@/actions/auth';
import { FormField } from '@/components/auth/form-field';
import { Button } from '@/components/ui/button';
import { registerSchema, type RegisterInput } from '@/lib/validations/auth';

export function RegisterForm({ needsSetupToken }: { needsSetupToken: boolean }) {
  const router = useRouter();
  const { update } = useSession();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '', setupToken: '' },
  });

  const onSubmit = async (data: RegisterInput) => {
    const result = await registerAction(data).catch(() => ({ error: 'No hay conexión con el servidor' }));
    if ('error' in result) return setError('root', { message: result.error });
    await update();
    router.push('/');
    router.refresh();
  };

  const common = { readOnly: isSubmitting };
  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <FormField id="name" label="Nombre" autoComplete="name" error={errors.name?.message} {...common} {...register('name')} />
      <FormField id="email" type="email" label="Email" autoComplete="email" error={errors.email?.message} {...common} {...register('email')} />
      <FormField id="password" type="password" label="Contraseña" autoComplete="new-password" help="Mínimo 8 caracteres" error={errors.password?.message} {...common} {...register('password')} />
      <FormField id="confirmPassword" type="password" label="Confirmar contraseña" autoComplete="new-password" error={errors.confirmPassword?.message} {...common} {...register('confirmPassword')} />
      {needsSetupToken && (
        <FormField id="setupToken" type="password" label="Código de instalación" autoComplete="off" help="Es el valor de SETUP_TOKEN configurado en el servidor." {...common} {...register('setupToken')} />
      )}
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        {isSubmitting ? 'Creando cuenta…' : 'Crear cuenta'}
      </Button>
    </form>
  );
}
