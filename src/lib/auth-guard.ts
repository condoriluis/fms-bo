import 'server-only';
import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { db } from '@/lib/db';

type Guard =
  | { ok: true; user: { id: number; role: 'ADMIN' | 'USER' } }
  | { ok: false; response: NextResponse };

const deny = (error: string, status: number): Guard => ({
  ok: false,
  response: NextResponse.json({ error }, { status }),
});

/**
 * Comprueba la sesión contra la BD: el token puede conservar un rol antiguo
 * o pertenecer a un usuario que ya fue desactivado.
 */
export async function requireUser(role?: 'ADMIN'): Promise<Guard> {
  try {
    const session = await auth();
    const id = Number(session?.user?.id);
    if (!Number.isSafeInteger(id) || id <= 0) return deny('Debes iniciar sesión', 401);

    const user = await db.user.findUnique({
      where: { id },
      select: { id: true, role: true, active: true },
    });
    if (!user?.active) return deny('Debes iniciar sesión', 401);
    if (role && user.role !== role) return deny('No tienes permiso para esta acción', 403);

    return { ok: true, user: { id: user.id, role: user.role } };
  } catch (error) {
    console.error('[auth-guard]', error);
    return deny('No se pudo verificar tu sesión. Inténtalo de nuevo.', 503);
  }
}
