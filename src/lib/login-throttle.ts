import 'server-only';
import { createHash } from 'node:crypto';
import { db } from '@/lib/db';

const MAX_PER_ACCOUNT = 5;
const MAX_PER_IP = 20;

// Se guarda un hash para no almacenar emails ni direcciones IP
const hashKey = (value: string) => createHash('sha256').update(value).digest('hex');

const keysFor = (email: string, ip: string) => ({
  account: hashKey(`account:${email.toLowerCase()}:${ip}`),
  ip: hashKey(`ip:${ip}`),
});

/** Suma un intento de forma atómica y devuelve cuántos van en los últimos 15 minutos. */
async function hit(key: string): Promise<number> {
  const rows = await db.$queryRaw<Array<{ count: number }>>`
    INSERT INTO login_attempts (key, count, window_start) VALUES (${key}, 1, now())
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN login_attempts.window_start < now() - interval '15 minutes'
                   THEN 1 ELSE login_attempts.count + 1 END,
      window_start = CASE WHEN login_attempts.window_start < now() - interval '15 minutes'
                          THEN now() ELSE login_attempts.window_start END
    RETURNING count`;
  return Number(rows[0]?.count ?? 0);
}

// Mientras no se aplique la migración, el login sigue funcionando sin límite
function ignoreMissingTable(error: unknown) {
  if (!/login_attempts/.test(String((error as Error)?.message))) throw error;
  console.warn('[login] falta la tabla login_attempts: aplica las migraciones para limitar intentos');
}

/** El intento se cuenta antes de comprobar la contraseña para que no se cuelen en paralelo. */
export async function registerAttempt(email: string, ip: string): Promise<boolean> {
  const keys = keysFor(email, ip);
  try {
    const [account, byIp] = await Promise.all([hit(keys.account), hit(keys.ip)]);
    return account <= MAX_PER_ACCOUNT && byIp <= MAX_PER_IP;
  } catch (error) {
    ignoreMissingTable(error);
    return true;
  }
}

export async function clearAttempts(email: string, ip: string) {
  const keys = keysFor(email, ip);
  try {
    await db.$executeRaw`
      DELETE FROM login_attempts
      WHERE key = ${keys.account} OR window_start < now() - interval '1 day'`;
    // Un acceso correcto no gasta el cupo de la IP
    await db.$executeRaw`UPDATE login_attempts SET count = GREATEST(count - 1, 0) WHERE key = ${keys.ip}`;
  } catch (error) {
    ignoreMissingTable(error);
  }
}
