import 'server-only';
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
