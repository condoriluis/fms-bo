import { expect, test, type Page } from '@playwright/test';
import { createUser, db, PASSWORD, resetDatabase } from './db';
import { expectAccessible, login } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  await resetDatabase();
  await createUser('admin@test.invalid');
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /hydrat|nested|React|Warning/i.test(m.text())) errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));
test.afterAll(() => db.$disconnect());

const find = (email: string) => db.user.findUniqueOrThrow({ where: { email } });
const item = (page: Page, email: string) => page.getByRole('list', { name: 'Usuarios' }).getByRole('listitem').filter({ hasText: email });
const act = async (page: Page, email: string, action: string, confirm = action) => {
  await item(page, email).getByRole('button', { name: /^Acciones de/ }).click();
  await page.getByRole('menuitem', { name: action }).click();
  await page.getByRole('dialog').getByRole('button', { name: confirm }).click();
};
const readLink = async (page: Page) => {
  const link = await page.getByLabel('Enlace de acceso').inputValue();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  return link;
};
const choosePassword = async (page: Page, password: string) => {
  await page.fill('#password', password);
  await page.fill('#confirmPassword', password);
  await page.getByRole('button', { name: 'Guardar y entrar' }).click();
};
const userButton = (page: Page) => page.getByRole('banner').getByRole('button', { name: /^Menú de/ });

test('invitar, elegir contraseña, cambiar rol y desactivar', async ({ page, browser }) => {
  await login(page);
  await userButton(page).click();
  await page.getByRole('menuitem', { name: 'Usuarios' }).click();
  await expect(item(page, 'admin@test.invalid')).toContainText('(tú)');
  await expect(item(page, 'admin@test.invalid').getByRole('button')).toHaveCount(0);

  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  await expectAccessible(page);
  await page.getByLabel('Nombre').fill('Bea');
  await page.getByLabel('Email').fill('ADMIN@test.invalid');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toHaveText('Ya hay una cuenta con ese email');
  await page.getByLabel('Email').fill('Bea@test.invalid');
  await page.getByRole('button', { name: 'Crear usuario' }).click();
  await expect(page.getByRole('heading', { name: 'Enlace para Bea' })).toBeVisible();
  await expectAccessible(page);
  const first = await readLink(page);
  await expect(page.getByRole('button', { name: 'Nuevo usuario' })).toBeFocused();
  await expect(item(page, 'bea@test.invalid')).toContainText('Usuario · Invitación pendiente');
  await expectAccessible(page);

  // Un enlace nuevo anula el anterior
  await act(page, 'bea@test.invalid', 'Nuevo enlace de invitación', 'Crear enlace');
  const second = await readLink(page);
  expect(JSON.stringify(await db.accessLink.findMany())).not.toContain(second.split('/').pop());

  const guest = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage();
  await guest.goto(first);
  await expect(guest.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
  await expectAccessible(guest);
  await guest.goto(second);
  await expect(guest.getByRole('heading', { name: 'Hola, Bea' })).toBeVisible();
  await expectAccessible(guest);
  await choosePassword(guest, 'clave-de-bea');
  await expect(guest.getByRole('button', { name: 'Menú de Bea' })).toBeVisible();
  await guest.goto(second);
  await expect(guest.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
  // Sin rol de administrador no llega a la gestión
  await guest.goto('/usuarios');
  await expect(guest).toHaveURL('/');

  await page.reload();
  await expect(item(page, 'bea@test.invalid')).toContainText('Último acceso:');
  await act(page, 'bea@test.invalid', 'Hacer administrador');
  await expect(item(page, 'bea@test.invalid')).toContainText('Administrador · Activo');
  await guest.goto('/usuarios');
  await expect(guest.getByRole('heading', { name: 'Usuarios' })).toBeVisible();

  await act(page, 'bea@test.invalid', 'Desactivar');
  await expect(item(page, 'bea@test.invalid')).toContainText('Desactivado');
  expect((await guest.request.post('/api/carpetas', { data: { name: 'X', parent_id: null } })).status()).toBe(401);
  await guest.goto('/');
  await expect(guest.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();

  // Al reactivar vuelve a poder entrar, pero la sesión de antes no revive
  await act(page, 'bea@test.invalid', 'Reactivar');
  await expect(item(page, 'bea@test.invalid')).toContainText('Activo');
  await guest.reload();
  await expect(guest.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await guest.context().close();
});

test('eliminar una invitación y página en móvil', async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await db.user.create({ data: { name: 'Nombre larguísimo '.repeat(5), email: `${'x'.repeat(100)}@test.invalid`, password: '' } });
  await page.goto('/usuarios');
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await act(page, 'xxx', 'Eliminar invitación');
  await expect(page.getByRole('list', { name: 'Usuarios' }).getByRole('listitem')).toHaveCount(1);
  expect(await db.user.count()).toBe(1);
});

test('un enlace sirve tras bloquearse el login, y cierra las demás sesiones', async ({ page, browser }) => {
  await createUser('bea@test.invalid', 'USER');
  const other = await (await browser.newContext()).newPage();
  await other.goto(new URL('/login', test.info().project.use.baseURL).href);
  await other.fill('#email', 'bea@test.invalid');
  await other.fill('#password', PASSWORD);
  await other.click('button[type=submit]');
  await expect(userButton(other)).toBeVisible();

  await login(page);
  const link = await page.request.post(`/api/usuarios/${(await find('bea@test.invalid')).id}/enlace`);
  const { token } = await link.json();
  await page.context().clearCookies();
  await page.goto('/login');
  await expect(page.getByText('¿Olvidaste tu contraseña?')).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await page.fill('#email', 'bea@test.invalid');
    await page.fill('#password', 'olvidada');
    const answered = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.click('button[type=submit]');
    await answered;
    await expect(page.getByRole('button', { name: 'Iniciar sesión' })).toBeEnabled();
  }
  await expect(page.getByRole('alert').filter({ hasText: 'Demasiados intentos' })).toBeVisible();

  await page.goto(`/acceso/${token}`);
  await choosePassword(page, 'clave-nueva-1');
  await expect(userButton(page)).toBeVisible();
  await other.goto('/');
  await expect(other.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await other.context().close();

  // Caducado
  await db.accessLink.create({ data: { user_id: (await find('bea@test.invalid')).id, token_hash: 'x', expires_at: new Date(0) } });
  await page.goto('/acceso/x');
  await expect(page.getByRole('heading', { name: 'Este enlace ya no sirve' })).toBeVisible();
});

test('cambiar mi contraseña mantiene esta sesión y cierra las demás', async ({ page, browser }) => {
  await login(page);
  const other = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage();
  await login(other);
  await userButton(page).click();
  await page.getByRole('menuitem', { name: 'Mi cuenta' }).click();
  await expect(page.getByRole('heading', { name: 'Mi cuenta' })).toBeVisible();
  await expectAccessible(page);

  const fill = async (current: string, next: string) => {
    await page.fill('#current', current);
    await page.fill('#password', next);
    await page.fill('#confirmPassword', next);
    await page.getByRole('button', { name: 'Cambiar contraseña' }).click();
  };
  await fill('equivocada', 'clave-nueva-1');
  await expect(page.getByText('La contraseña actual no es correcta')).toBeVisible();
  await fill(PASSWORD, 'clave-nueva-1');
  await expect(page.getByText('Contraseña cambiada', { exact: true })).toBeVisible();
  await page.goto('/papelera');
  await expect(page.getByRole('heading', { name: 'Papelera' })).toBeVisible();
  await other.goto('/papelera');
  await expect(other).toHaveURL(/\/login$/);
  await other.context().close();
});

test('nunca quedan cero administradores ni se toca la cuenta propia', async ({ page, browser }) => {
  const bea = await createUser('bea@test.invalid');
  const admin = await find('admin@test.invalid');
  await login(page);
  const other = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage();
  await login(other, 'bea@test.invalid');

  for (const res of [
    await page.request.patch(`/api/usuarios/${admin.id}`, { data: { active: false } }),
    await page.request.post(`/api/usuarios/${admin.id}/enlace`),
    await page.request.delete(`/api/usuarios/${admin.id}`),
  ]) expect(res.status()).toBe(400);
  // Solo se eliminan invitaciones, no cuentas en uso
  expect((await page.request.delete(`/api/usuarios/${bea.id}`)).status()).toBe(409);

  // Una invitación pendiente no cuenta como administrador
  await db.user.create({ data: { name: 'Pendiente', email: 'p@test.invalid', password: '', role: 'ADMIN' } });
  for (let i = 0; i < 8; i++) {
    const change = i % 2 ? { role: 'USER' } : { active: false };
    await Promise.all([
      page.request.patch(`/api/usuarios/${bea.id}`, { data: change }),
      other.request.patch(`/api/usuarios/${admin.id}`, { data: change }),
    ]);
    expect(await db.user.count({ where: { role: 'ADMIN', active: true, password: { not: '' } } })).toBe(1);
    await db.user.updateMany({ where: { password: { not: '' } }, data: { role: 'ADMIN', active: true, session_version: 0 } });
  }

  // El mismo email a la vez crea una sola cuenta
  const results = await Promise.all([0, 1, 2, 3].map(() => page.request.post('/api/usuarios', { data: { name: 'Eva', email: 'eva@test.invalid', role: 'USER' } })));
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409, 409, 409]);
  await other.context().close();
});
