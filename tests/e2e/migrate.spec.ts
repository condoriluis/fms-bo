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
    INSERT INTO users (name, email, password, "updatedAt") VALUES ('Ana', 'ana@test.invalid', 'x', now());
    INSERT INTO files (name_file, name_folder_file, extension_file, type_file, size_file, url_file)
      VALUES ('Foto', 'AWS S3', 'png', 'image/png', 5, 'https://x/y.png')`);
  const before = [await db.$queryRaw`SELECT * FROM users`, await db.$queryRaw`SELECT * FROM files`];

  const first = migrate();
  expect(first.ok, first.output).toBe(true);
  expect([await db.$queryRaw`SELECT * FROM users`, await db.$queryRaw`SELECT * FROM files`]).toEqual(before);
  expect(await tables()).toEqual(expect.arrayContaining(['login_attempts', 'otra_app']));

  const second = migrate();
  expect(second.ok, second.output).toBe(true);
});

test('base vacía: crea todas las tablas', async () => {
  const res = migrate();
  expect(res.ok, res.output).toBe(true);
  expect(await tables()).toEqual(expect.arrayContaining(['users', 'files', 'login_attempts']));
});

test('estructura inesperada: cancela sin cambiar nada', async () => {
  await run(oldSchema);
  await run('ALTER TABLE files DROP COLUMN size_file');
  const before = await tables();
  const res = migrate();
  expect(res.ok).toBe(false);
  expect(res.output).toContain('size_file');
  expect(await tables()).toEqual(before);
});

test('sin conexión cancela el despliegue; fuera de producción no hace nada', async () => {
  const down = 'postgresql://postgres:secreta@127.0.0.1:1/x';
  const res = migrate({ DATABASE_URL: down, DIRECT_URL: down });
  expect(res.ok).toBe(false);
  expect(res.output).not.toContain('secreta');
  expect(migrate({ DATABASE_URL: down, DIRECT_URL: down, VERCEL_ENV: 'preview' })).toEqual({ ok: true, output: '' });
  expect(await tables()).toEqual([]);
});
