/**
 * Aplica las migraciones pendientes durante el build de producción en Vercel.
 * - Si no puede conectar o la estructura no es la esperada, avisa y no toca la
 *   base de datos: la app debe funcionar también sin las migraciones pendientes.
 * - Si falla la migración, cancela el despliegue y sigue la versión anterior.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';

const SCHEMA = 'prisma/schema.prisma';
const BASELINE = '0_init';
const BASELINE_SCHEMA = `prisma/migrations/${BASELINE}/schema.prisma`;

if (process.env.VERCEL_ENV !== 'production') process.exit(0);

function skip(message) {
  console.warn(`\n[migraciones] NO APLICADAS. ${message}\n[migraciones] La base de datos no ha cambiado y el despliegue continúa.\n`);
  process.exit(0);
}

/** DIRECT_URL y, por si solo admite IPv6 (Vercel no), el pooler de Supabase en modo sesión. */
function candidateUrls() {
  const urls = [process.env.DIRECT_URL];
  try {
    const pooler = new URL(process.env.DATABASE_URL);
    if (pooler.hostname.endsWith('.pooler.supabase.com')) {
      pooler.port = '5432';
      pooler.searchParams.delete('pgbouncer');
      urls.push(pooler.href);
    }
  } catch {
    // Sin DATABASE_URL válida solo queda DIRECT_URL
  }
  return [...new Set(urls.filter(Boolean))];
}

async function readState(url) {
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const [found] = await db.$queryRaw`
      SELECT to_regclass('_prisma_migrations') IS NOT NULL AS history,
             to_regclass('users') IS NOT NULL OR to_regclass('files') IS NOT NULL AS tables`;
    const baselined =
      found.history &&
      (await db.$queryRaw`
        SELECT 1 FROM _prisma_migrations
        WHERE migration_name = ${BASELINE} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`).length > 0;
    return { needsBaseline: found.tables && !baselined };
  } finally {
    await db.$disconnect();
  }
}

async function connect() {
  const urls = candidateUrls();
  if (!urls.length) skip('Falta DIRECT_URL.');
  for (const url of urls) {
    try {
      return { url, ...(await readState(url)) };
    } catch (error) {
      console.warn(`[migraciones] Sin conexión con ${new URL(url).host} (${error.errorCode ?? error.code ?? error.message.trim().split('\n').pop()})`);
    }
  }
  return skip('No se pudo conectar con la base de datos.');
}

function prisma(url, args, options = {}) {
  return spawnSync('npx', ['prisma', ...args], {
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    encoding: 'utf8',
    timeout: 120_000,
    ...options,
  });
}

/** Diferencias con el esquema inicial, sin contar tablas ajenas a esta app. */
function findDrift(url) {
  const { status, stdout, stderr } = prisma(url, [
    'migrate', 'diff', '--script',
    '--from-schema-datasource', SCHEMA,
    '--to-schema-datamodel', BASELINE_SCHEMA,
  ]);
  if (status !== 0) skip(`No se pudo comparar la base de datos.\n${stderr}`);

  const ownNames = [...readFileSync(SCHEMA, 'utf8').matchAll(/@@map\("(\w+)"\)/g)].map((m) => `"${m[1]}"`);
  return stdout
    .split(/^(?=-- )/m)
    .filter((step) => step.trim() && !step.startsWith('-- This is an empty migration'))
    .filter((step) => !/^-- Drop(Table|ForeignKey|Enum)\b/.test(step) || ownNames.some((n) => step.includes(n)))
    .join('');
}

const { url, needsBaseline } = await connect();

if (needsBaseline) {
  const drift = findDrift(url);
  if (drift) skip(`La base de datos no coincide con la estructura esperada. Diferencias:\n\n${drift}`);
  const { status } = prisma(url, ['migrate', 'resolve', '--applied', BASELINE], { stdio: 'inherit' });
  if (status !== 0) skip('No se pudo registrar la estructura inicial.');
}

const { status } = prisma(url, ['migrate', 'deploy'], { stdio: 'inherit' });
if (status !== 0) {
  console.error('[migraciones] La migración falló: se cancela el despliegue. Revisa el error de arriba.');
  process.exit(1);
}
