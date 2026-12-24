import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createUser, db, PASSWORD, resetDatabase } from './db';
import { expectAccessible, login, row, rows, seed } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  await resetDatabase();
  await createUser('admin@test.invalid');
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(() => expect(errors).toEqual([]));
test.afterAll(() => db.$disconnect());

const clipboard = (page: Page) => page.evaluate(() => navigator.clipboard.readText());

test('descargar guarda el archivo con su nombre; si no se puede, lo abre', async ({ page, context }) => {
  await seed(['Informe']);
  await context.route('https://test-bucket.s3.us-east-1.amazonaws.com/**', (route) =>
    route.fulfill({ body: 'contenido', contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' } })
  );
  await page.goto('/');
  const download = async () => {
    await page.getByRole('button', { name: 'Más acciones de Informe.txt' }).click();
    await page.getByRole('menuitem', { name: 'Descargar' }).click();
  };
  const saved = page.waitForEvent('download');
  await download();
  expect((await saved).suggestedFilename()).toBe('Informe.txt');
  expect(await readFile(await (await saved).path(), 'utf8')).toBe('contenido');

  // El proveedor no permite leerlo desde la página
  await context.route('https://test-bucket.s3.us-east-1.amazonaws.com/**', (route) =>
    // Con fulfill(), Playwright añade por su cuenta el permiso CORS
    route.request().resourceType() === 'fetch' ? route.abort() : route.fulfill({ body: 'contenido', contentType: 'text/plain' })
  );
  const opened = page.waitForEvent('popup');
  await download();
  await expect(await opened).toHaveURL(/uploads\/0\.txt$/);
  await expect(page.getByText('Descargando…')).toHaveCount(0);
});

test('copiar como HTML ', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(['Guía']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Más acciones de Guía.txt' }).click();
  await page.getByRole('menuitem', { name: 'Copiar como HTML' }).click();
  await expect.poll(() => clipboard(page)).toBe('<a href="https://test-bucket.s3.us-east-1.amazonaws.com/uploads/0.txt">Guía.txt</a>');
});

test('Supr elimina con confirmación, solo para el administrador', async ({ page }) => {
  await seed(['Uno', 'Dos']);
  await page.goto('/');
  await row(page, 'Uno').locator('[data-file-id]').focus();
  await page.keyboard.press('Delete');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await login(page);
  await row(page, 'Uno').locator('[data-file-id]').focus();
  await page.keyboard.press('Delete');
  await page.getByRole('button', { name: 'Mover a la papelera' }).click();
  await expect(rows(page)).toHaveCount(1);
});

test('resumen: cuadra con el listado y es solo del administrador', async ({ page }) => {
  await seed(['A', 'B', 'C']);
  await seed(['Video'], { name_folder_file: 'Vimeo', type_file: 'video/mp4', size_file: 2_000_000_000, date_created_file: new Date() });
  await seed(['Video 2'], { name_folder_file: 'Vimeo', type_file: 'video/mp4', size_file: 2_000_000_000 });
  await seed(['Borrado'], { deleted_at: new Date(), size_file: 5000 });
  await page.goto('/resumen');
  await expect(page).toHaveURL(/\/login$/);
  await login(page);
  await page.getByRole('banner').getByRole('button', { name: /^Menú de/ }).click();
  await page.getByRole('menuitem', { name: 'Resumen' }).click();
  await expect(page.getByRole('heading', { name: 'Resumen' })).toBeVisible();
  const fact = (name: string) => page.locator('dl > div').filter({ has: page.getByText(name, { exact: true }) }).locator('dd');
  await expect(fact('Archivos')).toHaveText('5');
  // Más de lo que cabe en un entero de 32 bits
  await expect(fact('Espacio')).toHaveText('3,7 GB');
  await expect(fact('Subidos en 30 días')).toHaveText('1');
  await expect(fact('En la papelera')).toHaveText('1 · 5 KB');
  await expect(page.getByRole('table', { name: 'Por origen' }).getByRole('row', { name: /AWS S3/ })).toContainText('3');
  await expect(page.getByRole('table', { name: 'Por tipo' }).getByRole('row', { name: /Video/ })).toContainText('2');
  await expect(page.getByRole('listitem').first()).toContainText('Video');
  await expect(page.getByText('Borrado')).toHaveCount(0);
  await expectAccessible(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('recuperar el acceso con el código de instalación', async ({ page, browser }) => {
  const other = await (await browser.newContext({ baseURL: test.info().project.use.baseURL })).newPage();
  await login(other);
  await page.goto('/login');
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperar acceso' })).toBeVisible();
  await expectAccessible(page);
  const fill = async (email: string, code: string) => {
    await page.fill('#email', email);
    await page.fill('#setupToken', code);
    await page.fill('#password', 'clave-nueva-1');
    await page.fill('#confirmPassword', 'clave-nueva-1');
    const answered = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Guardar y entrar' }).click();
    await answered;
  };
  const wrong = page.getByText('El email o el código no son correctos');
  await fill('admin@test.invalid', 'codigo-equivocado');
  await expect(wrong).toBeVisible();
  await page.reload();
  await fill('nadie@test.invalid', process.env.SETUP_TOKEN!);
  await expect(wrong).toBeVisible();
  await createUser('user@test.invalid', 'USER');
  await page.reload();
  await fill('user@test.invalid', process.env.SETUP_TOKEN!);
  await expect(wrong).toBeVisible();

  await page.reload();
  await fill('admin@test.invalid', process.env.SETUP_TOKEN!);
  await expect(page.getByRole('heading', { name: 'Archivos', level: 1 })).toBeVisible();
  await page.goto('/papelera');
  await expect(page.getByRole('heading', { name: 'Papelera' })).toBeVisible();
  await other.goto('/papelera');
  await expect(other).toHaveURL(/\/login$/);
  await other.context().close();
});

test('la recuperación se bloquea tras 5 códigos equivocados', async ({ page }) => {
  await page.goto('/recuperar');
  await page.fill('#email', 'admin@test.invalid');
  await page.fill('#password', 'clave-nueva-1');
  await page.fill('#confirmPassword', 'clave-nueva-1');
  for (let i = 0; i < 6; i++) {
    await page.fill('#setupToken', i < 5 ? `equivocado-${i}` : process.env.SETUP_TOKEN!);
    const answered = page.waitForResponse((r) => r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Guardar y entrar' }).click();
    await answered;
    await expect(page.getByRole('button', { name: 'Guardar y entrar' })).toBeEnabled();
  }
  await expect(page.getByText(/Demasiados intentos/)).toBeVisible();
  // La contraseña no cambió y el login normal sigue disponible
  await login(page);
  expect(PASSWORD).not.toBe('clave-nueva-1');
});
