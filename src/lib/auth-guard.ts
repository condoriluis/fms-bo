import 'server-only';
import { cache } from 'react';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db, withRetry } from '@/lib/db';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'USER';
}

type Guard = { ok: true; user: CurrentUser } | { ok: false; response: NextResponse };

const deny = (error: string, status: number): Guard => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
});

/**
 * Usuario de la sesión según la BD: el token puede conservar un rol antiguo
 * o pertenecer a alguien desactivado o que cambió su contraseña. Lanza si la BD no responde.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const user = await withRetry(() =>
    db.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, role: true, active: true, session_version: true } })
  );
  if (!user?.active || user.session_version !== session!.user.version) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
});

export async function requireUser(role?: 'ADMIN'): Promise<Guard> {
  try {
    const user = await getCurrentUser();
    if (!user) return deny('Debes iniciar sesión', 401);
    if (role && user.role !== role) return deny('No tienes permiso para esta acción', 403);
    return { ok: true, user };
  } catch (error) {
    console.error('[auth-guard]', error);
    return deny('No se pudo verificar tu sesión. Inténtalo de nuevo.', 503);
  }
}
