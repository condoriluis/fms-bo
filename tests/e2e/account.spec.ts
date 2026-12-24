import { expect, test } from '@playwright/test';
import { createUser, db, PASSWORD, resetDatabase } from './db';
import { expectAccessible, login } from './helpers';

test.beforeEach(async () => {
  await resetDatabase();
  await createUser('admin@test.invalid');
});
test.afterAll(() => db.$disconnect());

test('cambiar mi contraseña mantiene esta sesión y cierra las demás', async ({ page, browser }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await login(page);
  const other = await (await browser.newContext({ baseURL: new URL(page.url()).origin })).newPage();
  await login(other);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole('banner').getByRole('button', { name: /^Menú de/ }).click();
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
  expect(errors).toEqual([]);
});

test('hay un solo administrador: no se pueden crear más cuentas', async ({ page }) => {
  await login(page);
  for (const path of ['/register', '/usuarios']) expect((await page.goto(path))!.status(), path).toBe(404);
  expect((await page.request.post('/api/usuarios', { data: {} })).status()).toBe(404);
});
