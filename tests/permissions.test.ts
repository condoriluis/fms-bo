// Prueba de integración contra una app en marcha y su base de datos de pruebas:
//   TEST_BASE_URL=http://localhost:3000 TEST_DATABASE_URL=postgresql://… npm test
// Crea usuarios temporales y los elimina al terminar. Sin esas variables se omite.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const { TEST_BASE_URL: BASE, TEST_DATABASE_URL: DB_URL } = process.env;
const skip = !BASE || !DB_URL;

const ROUTES: Array<[string, string]> = [
  ['POST', '/api/archivos'],
  ['PATCH', '/api/archivos'],
  ['DELETE', '/api/archivos/2147483647'],
  ['POST', '/api/storage/server'],
  ['POST', '/api/storage/s3'],
  ['POST', '/api/storage/cloudinary'],
  ['POST', '/api/storage/mailchimp'],
  ['POST', '/api/storage/vimeo'],
];

const password = 'clave-de-prueba';
const suffix = `${Date.now()}@test.invalid`;
const emails = { admin: `admin-${suffix}`, user: `user-${suffix}`, inactive: `inactive-${suffix}` };
const cookies: Record<string, string> = {};
let db: PrismaClient;

const readCookies = (res: Response) =>
  res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

async function login(email: string) {
  const csrf = await fetch(`${BASE}/api/auth/csrf`);
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const initial = readCookies(csrf);
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: 'POST',
    redirect: 'manual',
    headers: { Cookie: initial },
    body: new URLSearchParams({ csrfToken, email, password }),
  });
  const session = readCookies(res);
  assert.match(session, /session-token=/, `no se pudo iniciar sesión como ${email}`);
  return `${initial}; ${session}`;
}

const call = ([method, path]: [string, string], cookie = '') =>
  fetch(BASE + path, {
    method,
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: method === 'DELETE' ? undefined : '{}',
  }).then((r) => r.status);

before(async () => {
  if (skip) return;
  db = new PrismaClient({ datasourceUrl: DB_URL });
  const hash = await bcrypt.hash(password, 4);
  for (const [name, email] of Object.entries(emails)) {
    await db.user.create({
      data: { name, email, password: hash, role: name === 'user' ? 'USER' : 'ADMIN' },
    });
    cookies[name] = await login(email);
  }
  // Se desactiva después del login: su token sigue siendo válido
  await db.user.update({ where: { email: emails.inactive }, data: { active: false } });
});

after(async () => {
  if (skip) return;
  await db.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
  await db.$disconnect();
});

for (const route of ROUTES) {
  test(`permisos ${route.join(' ')}`, { skip }, async () => {
    assert.equal(await call(route), 401, 'sin sesión');
    assert.equal(await call(route, cookies.user), 403, 'rol USER');
    assert.equal(await call(route, cookies.inactive), 401, 'usuario desactivado');
    const admin = await call(route, cookies.admin);
    assert.ok(admin !== 401 && admin !== 403, `ADMIN recibió ${admin}`);
  });
}
