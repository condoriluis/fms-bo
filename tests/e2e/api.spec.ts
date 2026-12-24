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
  ['DELETE', '/api/archivos/2147483647?definitivo=1'],
  ['POST', '/api/archivos/2147483647/restaurar'],
  ['POST', '/api/archivos/lote'],
  ['POST', '/api/carpetas'],
  ['PATCH', '/api/carpetas/2147483647'],
  ['DELETE', '/api/carpetas/2147483647'],
  ['POST', '/api/usuarios'],
  ['PATCH', '/api/usuarios/2147483647'],
  ['DELETE', '/api/usuarios/2147483647'],
  ['POST', '/api/usuarios/2147483647/enlace'],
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
      (await ctx.fetch(path, { method, data: {} })).status();
    expect(await status(anonymous), `${method} ${path} sin sesión`).toBe(401);
    expect(await status(user), `${method} ${path} USER`).toBe(403);
    expect(await status(inactive), `${method} ${path} desactivado`).toBe(401);
    expect([400, 404], `${method} ${path} ADMIN`).toContain(await status(admin));
  }

  // El listado es público
  expect((await anonymous.get('/api/archivos')).status()).toBe(200);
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

test('paginación: recorre todo una vez, con empates y borrados a mitad', async ({ baseURL }) => {
  await createUser('user@test.invalid', 'USER');
  await db.file.createMany({
    data: Array.from({ length: 57 }, (_, i) => ({
      name_file: ['Ángel', 'angel', 'Zeta', 'ñandú', 'nube'][i % 5]!, name_folder_file: 'AWS S3',
      extension_file: 'txt', type_file: 'text/plain', size_file: i % 3, url_file: 'https://x.invalid',
      date_created_file: new Date(Date.UTC(2026, 0, 1 + (i % 4), 0, 0, 0, i % 2)),
    })),
  });
  const ctx = await newContext(baseURL!);
  await login(ctx, 'user@test.invalid');

  type Page = { items: Array<{ id_file: number; name_file: string }>; nextCursor: string | null; total: number };
  const getPage = async (orden: string, cursor: string | null): Promise<Page> => {
    const res = await ctx.get('/api/archivos', { params: { orden, limite: 10, ...(cursor && { cursor }) } });
    expect(res.status(), orden).toBe(200);
    return res.json();
  };
  const names: Record<string, string[]> = {};
  for (const orden of ['recientes', 'antiguos', 'nombre', 'nombre-desc', 'pesados', 'livianos']) {
    const ids: number[] = [];
    names[orden] = [];
    let cursor: string | null = null;
    do {
      const page: Page = await getPage(orden, cursor);
      expect(page.total).toBe(57);
      ids.push(...page.items.map((f) => f.id_file));
      names[orden].push(...page.items.map((f) => f.name_file));
      cursor = page.nextCursor;
    } while (cursor);
    expect(new Set(ids).size, orden).toBe(57);
    expect(ids, orden).toHaveLength(57);
  }
  expect(names.nombre![0]!.toLowerCase()).toMatch(/^[aá]ngel$/);
  expect([...new Set(names.nombre)].slice(-3)).toEqual(['nube', 'ñandú', 'Zeta']);

  const first = await (await ctx.get('/api/archivos?limite=10')).json();
  await db.file.delete({ where: { id_file: first.items.at(-1).id_file } });
  const second = await (await ctx.get(`/api/archivos?limite=100&cursor=${first.nextCursor}`)).json();
  expect(second.items).toHaveLength(47);

  expect((await ctx.get('/api/archivos?cursor=roto')).status()).toBe(400);
  expect((await ctx.get('/api/archivos?orden=x&tipo=y&origen=z&limite=-5&q=%00%27')).status()).toBe(200);
});
