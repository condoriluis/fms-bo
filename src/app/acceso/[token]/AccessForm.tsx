'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { redeemLinkAction } from '@/actions/auth';
import { FormField } from '@/components/auth/form-field';
import { Button } from '@/components/ui';
import { newPasswordSchema, type NewPasswordInput } from '@/lib/validations/auth';

export function AccessForm({ token, email }: { token: string; email: string }) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordInput>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = async (data: NewPasswordInput) => {
    const result = await redeemLinkAction(token, data).catch(() => ({ error: 'No hay conexión con el servidor' }));
    if ('error' in result) return setError('root', { message: result.error });
    router.replace(result.signedIn ? '/' : '/login');
    router.refresh();
  };

  const common = { readOnly: isSubmitting };
  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <FormField id="email" type="email" label="Email" autoComplete="username" value={email} readOnly />
      <FormField id="password" type="password" label="Contraseña" autoComplete="new-password" help="Mínimo 8 caracteres" error={errors.password?.message} {...common} {...register('password')} />
      <FormField id="confirmPassword" type="password" label="Repite la contraseña" autoComplete="new-password" error={errors.confirmPassword?.message} {...common} {...register('confirmPassword')} />
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        Guardar y entrar
      </Button>
    </form>
  );
}
