import 'server-only';
import bcrypt from 'bcryptjs';
import { db, withRetry } from '@/lib/db';

/**
 * Busca sin distinguir mayúsculas. Prefiere la coincidencia exacta porque
 * puede haber cuentas antiguas guardadas con mayúsculas.
 */
export async function findUserByEmail(email: string) {
  const candidates = await withRetry(() =>
    db.user.findMany({ where: { email: { equals: email, mode: 'insensitive' } }, take: 20 })
  );
  // PostgreSQL compara con ILIKE, donde "_" y "%" son comodines
  const matches = candidates.filter((u) => u.email.toLowerCase() === email.toLowerCase());
  return matches.find((u) => u.email === email) ?? matches[0] ?? null;
}

export async function hasExistingAdmin(): Promise<boolean> {
  const admin = await withRetry(() =>
    db.user.findFirst({ where: { role: 'ADMIN' }, select: { id: true } })
  );
  return admin !== null;
}

/** Cambia la contraseña y anula las sesiones abiertas. Devuelve false si la actual no es correcta. */
export async function changePassword(id: number, current: string, next: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id }, select: { password: true } });
  if (!user || !(await bcrypt.compare(current, user.password))) return false;
  const { count } = await db.user.updateMany({
    // Si otra petición la cambió mientras tanto, la actual ya no es esta
    where: { id, active: true, password: user.password },
    data: { password: await bcrypt.hash(next, 10), session_version: { increment: 1 } },
  });
  return count > 0;
}

/** Contraseña nueva sin conocer la anterior. Devuelve el email, o null si no es un administrador activo. */
export async function resetAdminPassword(email: string, next: string): Promise<string | null> {
  const user = await findUserByEmail(email);
  if (!user?.active || user.role !== 'ADMIN') return null;
  await db.user.update({
    where: { id: user.id },
    data: { password: await bcrypt.hash(next, 10), session_version: { increment: 1 } },
  });
  return user.email;
}
