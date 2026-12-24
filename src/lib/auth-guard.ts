import 'server-only';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db, withRetry } from '@/lib/db';

export interface CurrentUser {
  id: number;
  role: 'ADMIN' | 'USER';
}

type Guard = { ok: true; user: CurrentUser } | { ok: false; response: NextResponse };

const deny = (error: string, status: number): Guard => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
});

/**
 * Usuario de la sesión según la BD: el token puede conservar un rol antiguo
 * o pertenecer a alguien que ya fue desactivado. Lanza si la BD no responde.
 */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const session = await auth();
  const id = Number(session?.user?.id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  const user = await withRetry(() =>
    db.user.findUnique({ where: { id }, select: { id: true, role: true, active: true } })
  );
  return user?.active ? { id: user.id, role: user.role } : null;
}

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
