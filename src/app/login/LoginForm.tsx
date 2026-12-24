'use client';

import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useForm } from 'react-hook-form';
import { loginAction } from '@/actions/auth';
import { FormField } from '@/components/auth/form-field';
import { Button } from '@/components/ui/button';
import { loginSchema, type LoginInput } from '@/lib/validations/auth';

const STORAGE_KEY = 'fms_remembered_email';

export function LoginForm() {
  const router = useRouter();
  const { update } = useSession();
  const [remember, setRemember] = useState(false);
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    setValue('email', saved);
    setRemember(true);
  }, [setValue]);

  const onSubmit = async (data: LoginInput) => {
    if (remember) localStorage.setItem(STORAGE_KEY, data.email);
    else localStorage.removeItem(STORAGE_KEY);

    const result = await loginAction(data).catch(() => ({ error: 'No hay conexión con el servidor' }));
    if ('error' in result) return setError('root', { message: result.error });
    await update();
    router.push('/');
    router.refresh();
  };

  return (
    // method="post": si se envía antes de cargar, la contraseña no acaba en la URL
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
      <FormField id="email" type="email" label="Email" autoComplete="email" autoFocus readOnly={isSubmitting} error={errors.email?.message} {...register('email')} />
      <FormField id="password" type="password" label="Contraseña" autoComplete="current-password" readOnly={isSubmitting} error={errors.password?.message} {...register('password')} />
      <label className="flex min-h-6 w-fit cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4 accent-primary" />
        Recordar email
      </label>
      {errors.root && <p role="alert" className="text-sm text-destructive">{errors.root.message}</p>}
      <Button type="submit" className="h-11 w-full" disabled={isSubmitting}>
        {isSubmitting && <Loader2 className="animate-spin" />}
        {isSubmitting ? 'Entrando…' : 'Iniciar sesión'}
      </Button>
      <p className="text-center text-sm">
        <Link href="/recuperar" className="text-muted-foreground underline underline-offset-4 hover:text-foreground">¿Olvidaste tu contraseña?</Link>
      </p>
    </form>
  );
}
