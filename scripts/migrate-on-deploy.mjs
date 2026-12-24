/**
 * Aplica las migraciones pendientes durante el build de producción en Vercel.
 * El código publicado necesita esas migraciones: si no se pueden aplicar,
 * cancela el despliegue y sigue publicada la versión anterior.
 */
import { spawnSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const BASELINE = '0_init';
// Lo que usan la app y las migraciones. Otras diferencias (tipos, índices,
// valores por defecto) no impiden aplicarlas.
const REQUIRED = {
  files: [
    'id_file', 'name_file', 'name_folder_file', 'extension_file', 'type_file', 'size_file', 'url_file',
    'thumbnail_vimeo_file', 'id_mailchimp', 'date_created_file', 'date_updated_file',
  ],
  users: ['id', 'name', 'email', 'password', 'role', 'active', 'createdAt', 'updatedAt'],
};

if (process.env.VERCEL_ENV !== 'production') process.exit(0);

function fail(message) {
  console.error(`\n[migraciones] NO APLICADAS. ${message}\n[migraciones] La base de datos no ha cambiado. Se cancela el despliegue y sigue la versión anterior.\n`);
  process.exit(1);
}

/** Las migraciones necesitan una sesión: en Supabase, el puerto 5432 y no el 6543. */
function toSessionUrl(value) {
  try {
    const url = new URL(value);
    if (/\.supabase\.(com|co)$/.test(url.hostname)) url.port = '5432';
    for (const param of ['pgbouncer', 'connection_limit', 'pool_timeout']) url.searchParams.delete(param);
    return url.href;
  } catch {
    return value;
  }
}

/** DIRECT_URL puede faltar o admitir solo IPv6 (Vercel no); DATABASE_URL es la que ya usa la app. */
const candidates = [
  ...new Set([process.env.DIRECT_URL, process.env.DATABASE_URL].filter(Boolean).map(toSessionUrl)),
];

async function readState(url) {
  const db = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    const rows = await db.$queryRaw`
      SELECT table_name::text AS "table", column_name::text AS "column"
      FROM information_schema.columns WHERE table_schema = current_schema()`;
    const columns = {};
    for (const { table, column } of rows) (columns[table] ??= []).push(column);
    const applied = columns._prisma_migrations
      ? await db.$queryRaw`
          SELECT 1 FROM _prisma_migrations
          WHERE migration_name = ${BASELINE} AND finished_at IS NOT NULL AND rolled_back_at IS NULL`
      : [];
    // Distingue dos bases con las mismas tablas
    const [ids] = await db.$queryRaw`
      SELECT current_database()::text AS name, to_regclass('files')::oid::text AS files, to_regclass('users')::oid::text AS users`;
    const [first] = columns.files?.includes('date_created_file')
      ? await db.$queryRaw`SELECT min(date_created_file)::text AS date FROM files`
      : [];
    return { columns, baselined: applied.length > 0, identity: JSON.stringify([ids, first]) };
  } finally {
    await db.$disconnect();
  }
}

async function tryState(name, url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await readState(url);
    } catch (error) {
      const reason = String(error.message).trim().split('\n').pop();
      console.warn(`[migraciones] ${name} sin conexión: ${error.errorCode ?? error.code ?? ''} ${reason}`);
    }
  }
  return null;
}

async function connect() {
  if (!process.env.DATABASE_URL) fail('Falta DATABASE_URL.');
  const app = await tryState('DATABASE_URL', process.env.DATABASE_URL);
  if (!app) fail('No se pudo conectar con la base de datos de la app.');
  for (const url of candidates) {
    const state = await tryState('La conexión de sesión', url);
    if (state?.identity === app.identity) return { url, ...state };
    if (state) console.warn('[migraciones] DIRECT_URL apunta a otra base de datos: no se usa.');
  }
  return fail('Ninguna conexión permite aplicar cambios en la base de datos de la app.');
}

function prisma(url, args) {
  const { status } = spawnSync('npx', ['prisma', ...args], {
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
    stdio: 'inherit',
    timeout: 120_000,
  });
  return status === 0;
}

const { url, columns, baselined } = await connect();

// Base creada antes de existir las migraciones: se registra la inicial sin ejecutarla
if (!baselined && (columns.files || columns.users)) {
  const missing = Object.entries(REQUIRED).flatMap(([table, names]) =>
    names.filter((name) => !columns[table]?.includes(name)).map((name) => `${table}.${name}`)
  );
  if (missing.length) fail(`La base de datos no tiene la estructura esperada. Falta: ${missing.join(', ')}`);
  if (!prisma(url, ['migrate', 'resolve', '--applied', BASELINE])) fail('No se pudo registrar la estructura inicial.');
}

if (!prisma(url, ['migrate', 'deploy'])) {
  console.error('[migraciones] La migración falló: se cancela el despliegue. Revisa el error de arriba.');
  process.exit(1);
}
