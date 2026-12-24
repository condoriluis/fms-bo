'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { recoverAction } from '@/actions/auth';
import { FormField } from '@/components/auth/form-field';
import { Button } from '@/components/ui';
import { recoverSchema, type RecoverInput } from '@/lib/validations/auth';

export function RecoverForm() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RecoverInput>({
    resolver: zodResolver(recoverSchema),
    defaultValues: { email: '', setupToken: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: RecoverInput) => {
    const result = await recoverAction(data).catch(() => ({ error: 'No hay conexión con el servidor' }));
    if ('error' in result) return setError('root', { message: result.error });
    router.replace(result.signedIn ? '/' : '/login');
    router.refresh();
  };

  const common = { readOnly: isSubmitting };
  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <FormField id="email" type="email" label="Email" autoComplete="username" error={errors.email?.message} {...common} {...register('email')} />
      <FormField id="setupToken" type="password" label="Código de instalación" autoComplete="off" help="Es el valor de SETUP_TOKEN configurado en el servidor." error={errors.setupToken?.message} {...common} {...register('setupToken')} />
      <FormField id="password" type="password" label="Contraseña nueva" autoComplete="new-password" help="Mínimo 8 caracteres" error={errors.password?.message} {...common} {...register('password')} />
      <FormField id="confirmPassword" type="password" label="Repite la contraseña nueva" autoComplete="new-password" error={errors.confirmPassword?.message} {...common} {...register('confirmPassword')} />
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        Guardar y entrar
      </Button>
    </form>
  );
}
