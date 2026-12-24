import { expect, request, test, type APIRequestContext } from '@playwright/test';
import { createUser, db, PASSWORD, resetDatabase } from './db';

let ip = 0;
const newContext = (baseURL: string) =>
  request.newContext({ baseURL, extraHTTPHeaders: { 'x-real-ip': `10.0.0.${++ip}` } });

async function login(ctx: APIRequestContext, email: string, password = PASSWORD) {
  const { csrfToken } = await (await ctx.get('/api/auth/csrf')).json();
  const res = await ctx.post('/api/auth/callback/credentials', {
    form: { csrfToken, email, password },
    maxRedirects: 0,
  });
  return res.headers().location ?? '';
}

test.beforeEach(resetDatabase);
test.afterAll(() => db.$disconnect());

const WRITE_ROUTES: Array<[string, string]> = [
  ['POST', '/api/archivos'],
  ['PATCH', '/api/archivos'],
  ['DELETE', '/api/archivos/2147483647'],
  ['POST', '/api/storage/server'],
  ['POST', '/api/storage/s3'],
  ['POST', '/api/storage/cloudinary'],
  ['POST', '/api/storage/mailchimp'],
  ['POST', '/api/storage/vimeo'],
];

test('permisos de cada ruta', async ({ baseURL }) => {
  const [anonymous, user, inactive, admin] = await Promise.all(
    [0, 1, 2, 3].map(() => newContext(baseURL!))
  ) as [APIRequestContext, APIRequestContext, APIRequestContext, APIRequestContext];
  await createUser('user@test.invalid', 'USER');
  await createUser('inactive@test.invalid');
  await createUser('admin@test.invalid');
  await login(user, 'user@test.invalid');
  await login(inactive, 'inactive@test.invalid');
  await login(admin, 'admin@test.invalid');
  // Se desactiva después del login: su token sigue siendo válido
  await db.user.update({ where: { email: 'inactive@test.invalid' }, data: { active: false } });

  for (const [method, path] of WRITE_ROUTES) {
    const status = async (ctx: APIRequestContext) =>
      (await ctx.fetch(path, { method, data: method === 'DELETE' ? undefined : {} })).status();
    expect(await status(anonymous), `${method} ${path} sin sesión`).toBe(401);
    expect(await status(user), `${method} ${path} USER`).toBe(403);
    expect(await status(inactive), `${method} ${path} desactivado`).toBe(401);
    expect([400, 404], `${method} ${path} ADMIN`).toContain(await status(admin));
  }

  expect((await anonymous.get('/api/archivos')).status()).toBe(401);
  expect((await inactive.get('/api/archivos')).status()).toBe(401);
  expect((await user.get('/api/archivos')).status()).toBe(200);
});

test('un JSON roto o una URL peligrosa responden 400', async ({ baseURL }) => {
  await createUser('admin@test.invalid');
  const admin = await newContext(baseURL!);
  await login(admin, 'admin@test.invalid');

  const broken = await admin.post('/api/archivos', {
    headers: { 'Content-Type': 'application/json' },
    data: Buffer.from('{roto'),
  });
  expect(broken.status()).toBe(400);

  const dangerous = await admin.post('/api/archivos', {
    data: {
      name_file: 'x', name_folder_file: 'AWS S3', extension_file: 'png',
      type_file: 'image/png', size_file: 1, url_file: 'javascript:alert(1)',
    },
  });
  expect(dangerous.status()).toBe(400);
  expect(await db.file.count()).toBe(0);
});

test('el login se bloquea tras 5 fallos, solo para esa cuenta y conexión', async ({ baseURL }) => {
  await createUser('admin@test.invalid');
  const attacker = await newContext(baseURL!);
  for (let i = 0; i < 5; i++) {
    expect(await login(attacker, 'admin@test.invalid', 'mala')).toContain('code=credentials');
  }
  expect(await login(attacker, 'admin@test.invalid')).toContain('code=rate_limited');

  const owner = await newContext(baseURL!);
  expect(await login(owner, 'admin@test.invalid')).not.toContain('error');

  await db.loginAttempt.updateMany({ data: { window_start: new Date(Date.now() - 16 * 60_000) } });
  expect(await login(attacker, 'admin@test.invalid')).not.toContain('error');
});

test('el email no distingue mayúsculas, tampoco en cuentas antiguas', async ({ baseURL }) => {
  await createUser('Vieja_Cuenta@test.invalid');
  await createUser('viejaXcuenta@test.invalid', 'USER');
  const ctx = await newContext(baseURL!);
  expect(await login(ctx, 'vieja_cuenta@TEST.invalid')).not.toContain('error');
  const session = await (await ctx.get('/api/auth/session')).json();
  expect(session.user.role).toBe('ADMIN');
});
