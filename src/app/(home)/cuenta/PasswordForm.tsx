'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { changePasswordAction } from '@/actions/auth';
import { FormField } from '@/components/auth/form-field';
import { Button } from '@/components/ui';
import { changePasswordSchema, type ChangePasswordInput } from '@/lib/validations/auth';

export function PasswordForm({ email }: { email: string }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: '', password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: ChangePasswordInput) => {
    const result = await changePasswordAction(data).catch(() => ({ error: 'No hay conexión con el servidor' }));
    if ('error' in result) return setError('root', { message: result.error });
    reset();
    toast.success('Contraseña cambiada');
    if (!result.signedIn) router.push('/login');
    router.refresh();
  };

  const common = { readOnly: isSubmitting };
  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      {/* Para que el gestor de contraseñas sepa qué cuenta actualizar */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <FormField id="current" type="password" label="Contraseña actual" autoComplete="current-password" error={errors.current?.message} {...common} {...register('current')} />
      <FormField id="password" type="password" label="Contraseña nueva" autoComplete="new-password" help="Mínimo 8 caracteres" error={errors.password?.message} {...common} {...register('password')} />
      <FormField id="confirmPassword" type="password" label="Repite la contraseña nueva" autoComplete="new-password" error={errors.confirmPassword?.message} {...common} {...register('confirmPassword')} />
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="max-md:h-11 max-md:w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        Cambiar contraseña
      </Button>
    </form>
  );
}
