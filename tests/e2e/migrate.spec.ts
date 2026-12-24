import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { PrismaClient } from '@prisma/client';

const base = new URL(process.env.TEST_DATABASE_URL ?? 'postgresql://localhost/none_test');
const NAME = 'fms_migrate_test';
const url = Object.assign(new URL(base), { pathname: `/${NAME}` }).href;
const oldSchema = readFileSync('prisma/migrations/0_init/migration.sql', 'utf8');

const admin = new PrismaClient({ datasourceUrl: base.href });
let db: PrismaClient;

const run = async (sql: string) => {
  for (const statement of sql.split(';').filter((s) => s.trim())) await db.$executeRawUnsafe(statement);
};
const migrate = (env: Record<string, string> = {}) => {
  const res = spawnSync('node', ['scripts/migrate-on-deploy.mjs'], {
    env: { ...process.env, VERCEL_ENV: 'production', DATABASE_URL: url, DIRECT_URL: url, ...env },
    encoding: 'utf8',
  });
  return { ok: res.status === 0, output: res.stdout + res.stderr };
};
const tables = async () =>
  (await db.$queryRaw<Array<{ t: string }>>`SELECT table_name::text AS t FROM information_schema.tables WHERE table_schema = 'public'`).map((r) => r.t);

test.describe.configure({ timeout: 60_000 });
test.beforeEach(async () => {
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await admin.$executeRawUnsafe(`CREATE DATABASE ${NAME}`);
  db = new PrismaClient({ datasourceUrl: url });
});
test.afterEach(() => db.$disconnect());
test.afterAll(async () => {
  await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS ${NAME} WITH (FORCE)`);
  await admin.$disconnect();
});

test('base con datos y tablas ajenas: aplica lo que falta y no toca nada más', async () => {
  await run(oldSchema);
  await run(`
    CREATE TABLE otra_app (id INT PRIMARY KEY);
    ALTER TABLE files ALTER COLUMN name_file TYPE VARCHAR(255);
    ALTER TABLE users ALTER COLUMN "updatedAt" SET DEFAULT now();
    DROP INDEX password_reset_tokens_email_idx;
    INSERT INTO users (name, email, password, "updatedAt") VALUES ('Ana', 'ana@test.invalid', 'x', now());
    INSERT INTO files (name_file, name_folder_file, extension_file, type_file, size_file, url_file)
      VALUES ('Foto', 'AWS S3', 'png', 'image/png', 5, 'https://x/y.png')`);
  const read = async () => [
    await db.$queryRaw`SELECT to_jsonb(u) - 'last_login_at' - 'session_version' AS row FROM users u`,
    await db.$queryRaw`SELECT to_jsonb(f) - 'deleted_at' - 'folder_id' AS row FROM files f`,
  ];
  const before = await read();

  const first = migrate();
  expect(first.ok, first.output).toBe(true);
  expect(await read()).toEqual(before);
  expect(await db.file.findMany({ select: { deleted_at: true, folder_id: true } })).toEqual([{ deleted_at: null, folder_id: null }]);
  expect(await tables()).toEqual(expect.arrayContaining(['login_attempts', 'folders', 'otra_app']));

  const second = migrate();
  expect(second.ok, second.output).toBe(true);
});

test('si DIRECT_URL no sirve, usa DATABASE_URL', async () => {
  await run(oldSchema);
  for (const DIRECT_URL of ['', 'postgresql://postgres:x@127.0.0.1:1/x', 'no-es-una-url']) {
    const res = migrate({ DIRECT_URL, DATABASE_URL: `${url}?pgbouncer=true&connection_limit=1` });
    expect(res.ok, res.output).toBe(true);
  }
  expect(await tables()).toContain('folders');
});

test('si DIRECT_URL es otra base de datos, no la modifica', async () => {
  await run(oldSchema);
  await admin.$executeRawUnsafe('DROP DATABASE IF EXISTS fms_otra_test');
  await admin.$executeRawUnsafe('CREATE DATABASE fms_otra_test');
  const other = url.replace(NAME, 'fms_otra_test');
  const res = migrate({ DIRECT_URL: other });
  expect(res.ok, res.output).toBe(true);
  expect(await tables()).toContain('folders');
  const otherDb = new PrismaClient({ datasourceUrl: other });
  const [row] = await otherDb.$queryRaw<Array<{ t: string | null }>>`SELECT to_regclass('folders')::text AS t`;
  await otherDb.$disconnect();
  await admin.$executeRawUnsafe('DROP DATABASE fms_otra_test');
  expect(row!.t).toBeNull();
});

test('base vacía: crea todas las tablas', async () => {
  const res = migrate();
  expect(res.ok, res.output).toBe(true);
  expect(await tables()).toEqual(expect.arrayContaining(['users', 'files', 'login_attempts']));
});

test('estructura inesperada: cancela y no cambia nada', async () => {
  await run(oldSchema);
  await run('ALTER TABLE files DROP COLUMN size_file');
  const before = await tables();
  const res = migrate();
  expect(res.ok).toBe(false);
  expect(res.output).toContain('NO APLICADAS');
  expect(res.output).toContain('size_file');
  expect(await tables()).toEqual(before);
});

test('sin conexión cancela el despliegue; fuera de producción no hace nada', async () => {
  const down = 'postgresql://postgres:secreta@127.0.0.1:1/x';
  const res = migrate({ DATABASE_URL: down, DIRECT_URL: down });
  expect(res.ok).toBe(false);
  expect(res.output).toContain('NO APLICADAS');
  expect(res.output).not.toContain('secreta');
  expect(migrate({ DATABASE_URL: down, DIRECT_URL: down, VERCEL_ENV: 'preview' })).toEqual({ ok: true, output: '' });
  expect(await tables()).toEqual([]);
});

test('si falla la migración, cancela el despliegue', async () => {
  await run(oldSchema);
  // Un disparador que rechaza el cambio, como haría una falta de permisos
  await db.$executeRawUnsafe(`CREATE FUNCTION rechazar() RETURNS event_trigger LANGUAGE plpgsql AS
    $$ BEGIN IF tg_tag = 'ALTER TABLE' THEN RAISE EXCEPTION 'rechazado'; END IF; END $$`);
  await db.$executeRawUnsafe('CREATE EVENT TRIGGER rechazo ON ddl_command_start EXECUTE FUNCTION rechazar()');
  const res = migrate();
  expect(res.ok).toBe(false);
  expect(res.output).toContain('rechazado');
  expect(await tables()).not.toContain('login_attempts');
});
