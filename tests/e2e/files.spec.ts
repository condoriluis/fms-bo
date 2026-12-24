import { expect, test, type Page } from '@playwright/test';
import { createUser, db, PASSWORD, resetDatabase } from './db';

const FAKE = 'http://localhost:4100';
const providerLog = async (): Promise<Array<{ method: string; path: string; publicId?: string }>> =>
  (await fetch(`${FAKE}/log`)).json();

const text = (name: string, content = 'hola') => ({
  name, mimeType: 'text/plain', buffer: Buffer.from(content),
});

async function login(page: Page, email = 'admin@test.invalid') {
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();
}

const s3 = (key: string) => `https://test-bucket.s3.us-east-1.amazonaws.com/uploads/${key}`;
const seed = (names: string[], extra = {}) =>
  db.file.createMany({
    data: names.map((name, i) => ({
      name_file: name, name_folder_file: 'AWS S3', extension_file: 'txt', type_file: 'text/plain',
      size_file: 1000 + i, url_file: s3(`${i}.txt`),
      date_created_file: new Date(Date.UTC(2026, 0, 20 - i, 15)), ...extra,
    })),
  });

const rows = (page: Page) => page.locator('table tbody tr');
const row = (page: Page, name: string) => rows(page).filter({ hasText: name });

test.beforeEach(async () => {
  await resetDatabase();
  await providerLog();
});
test.afterAll(() => db.$disconnect());

test('el listado exige iniciar sesión', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});

test('registro del primer admin: pide el código y muestra la sesión sin recargar', async ({ page }) => {
  await page.goto('/register');
  await page.fill('#name', 'Ana');
  await page.fill('#email', 'Ana@Test.invalid');
  await page.fill('#password', PASSWORD);
  await page.fill('#confirmPassword', PASSWORD);
  await page.fill('#setupToken', 'incorrecto');
  await page.click('button[type=submit]');
  await expect(page.getByText('El código de instalación no es correcto')).toBeVisible();
  expect(await db.user.count()).toBe(0);

  await page.fill('#setupToken', process.env.SETUP_TOKEN!);
  await page.click('button[type=submit]');
  await expect(page.getByRole('button', { name: 'Salir' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Files' })).toBeVisible();
  expect((await db.user.findFirstOrThrow()).email).toBe('ana@test.invalid');

  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('subir, renombrar y borrar', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);

  await page.setInputFiles('#file-input', [text('Mi nota.txt'), text('otra.txt')]);
  await page.getByRole('radio', { name: 'AWS S3' }).click();

  // Renombrar antes de subir
  await row(page, 'Mi nota').getByRole('button', { name: 'Renombrar Mi nota' }).click();
  await page.keyboard.type('Acta final');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Start Up' }).click();
  await expect(page.getByText('Archivos subidos correctamente')).toBeVisible();

  const saved = await db.file.findMany({ orderBy: { name_file: 'asc' } });
  expect(saved.map((f) => f.name_file)).toEqual(['Acta final', 'otra']);
  expect(saved[0]!.url_file).toMatch(/uploads\/mi-nota-[0-9a-f]{8}\.txt$/);
  expect((await providerLog()).filter((r) => r.method === 'PUT')).toHaveLength(2);

  await page.reload();
  await row(page, 'Acta final').getByRole('button', { name: 'Renombrar Acta final' }).click();
  await page.keyboard.type('Acta 2026');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Acta 2026')).toBeVisible();

  await row(page, 'Acta 2026').locator('button:has(svg.lucide-trash)').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(row(page, 'Acta 2026')).toHaveCount(0);
  expect(await db.file.count()).toBe(1);
  expect((await providerLog()).at(-1)).toMatchObject({
    method: 'DELETE',
    path: expect.stringMatching(/mi-nota-[0-9a-f]{8}\.txt$/),
  });
});

test('progreso, cancelación, error con motivo y reintento', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  await page.setInputFiles('#file-input', [text('lenta.txt'), text('falla.txt'), text('bien.txt')]);
  await page.getByRole('radio', { name: 'AWS S3' }).click();
  await page.getByRole('button', { name: 'Start Up' }).click();

  await expect(row(page, 'lenta').getByRole('progressbar')).toBeVisible();
  await expect(row(page, 'falla')).toContainText('Error 500');
  await row(page, 'lenta').getByRole('button', { name: 'Cancelar lenta' }).click();
  await expect(row(page, 'lenta')).toHaveCount(0);
  await expect(page.getByText('No se pudo subir 1 archivo')).toBeVisible();
  expect((await db.file.findMany()).map((f) => f.name_file)).toEqual(['bien']);

  // El fallido sigue en cola y se puede reintentar o quitar
  await expect(page.getByRole('button', { name: 'Start Up' })).toBeEnabled();
  await row(page, 'falla').getByRole('button', { name: 'Quitar falla' }).click();
  await expect(row(page, 'falla')).toHaveCount(0);
});

test('si falla el registro, reintentar no sube el archivo dos veces', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  let fail = true;
  await page.route('**/api/archivos', (route) =>
    fail && route.request().method() === 'POST' ? route.abort() : route.continue()
  );
  await page.setInputFiles('#file-input', text('nota.txt'));
  await page.getByRole('radio', { name: 'AWS S3' }).click();
  await page.getByRole('button', { name: 'Start Up' }).click();
  await expect(page.getByText('No se pudo subir 1 archivo')).toBeVisible();

  fail = false;
  await page.getByRole('button', { name: 'Start Up' }).click();
  await expect(page.getByText('Archivos subidos correctamente')).toBeVisible();
  expect(await db.file.count()).toBe(1);
  expect((await providerLog()).filter((r) => r.method === 'PUT')).toHaveLength(1);
});

test('avisa antes de subir si el destino no acepta el archivo', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  await page.setInputFiles('#file-input', text('nota.txt'));
  await page.getByRole('radio', { name: 'Vimeo' }).click();
  await expect(row(page, 'nota')).toContainText('Vimeo solo acepta videos');
  await expect(page.getByRole('button', { name: 'Start Up' })).toBeDisabled();
});

test('si el proveedor no borra, el registro se conserva', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['video'], {
    name_folder_file: 'Cloudinary',
    url_file: 'https://res.cloudinary.com/test-cloud/video/upload/v1/files/falla.mp4',
  });
  await login(page);
  await row(page, 'video').locator('button:has(svg.lucide-trash)').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('No se pudo eliminar el archivo de Cloudinary')).toBeVisible();
  expect(await db.file.count()).toBe(1);
  expect(await providerLog()).toContainEqual({
    method: 'POST', path: '/v1_1/test-cloud/video/destroy', publicId: 'files/falla',
  });
});

test('la fila no se mueve al renombrar y se recupera si falla', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['Foto 7', 'Otra']);
  await login(page);
  await page.getByPlaceholder('Search Files').fill('Foto 7');
  await row(page, 'Foto 7').getByRole('button', { name: 'Renombrar Foto 7' }).click();
  const input = page.getByLabel('Nuevo nombre de Foto 7');
  await input.fill('zzz');
  await expect(rows(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(row(page, 'Foto 7')).toBeVisible();

  await row(page, 'Foto 7').getByRole('button', { name: 'Renombrar Foto 7' }).click();
  await input.fill('');
  await page.keyboard.press('Enter');
  await expect(page.getByText('El nombre no puede estar vacío')).toBeVisible();
  await expect(row(page, 'Foto 7')).toBeVisible();

  await page.route('**/api/archivos', (route) => route.abort());
  await row(page, 'Foto 7').getByRole('button', { name: 'Renombrar Foto 7' }).click();
  await input.fill('No se guarda');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No se pudo actualizar el nombre')).toBeVisible();
  await expect(row(page, 'Foto 7')).toBeVisible();
});

test('fechas, contador y "Mostrar más"', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(Array.from({ length: 12 }, (_, i) => `Doc ${i}`));
  await seed(['Suelto'], { name_folder_file: 'Carpeta antigua', type_file: 'image/png' });
  await login(page);

  const more = page.getByRole('button', { name: 'Mostrar más archivos' });
  await expect(rows(page)).toHaveCount(10);
  await expect(page.getByText('Mostrando 10 de 13')).toBeVisible();
  await expect(row(page, 'Doc 1').first()).toContainText('19/01/2026 11:00');
  await more.click();
  await expect(rows(page)).toHaveCount(13);
  await expect(more).toHaveCount(0);
  await expect(row(page, 'Suelto')).toBeVisible();

  await page.getByPlaceholder('Search Files').fill('Doc 11');
  await expect(rows(page)).toHaveCount(1);
  await expect(more).toHaveCount(0);
});

test('un USER solo puede ver y copiar, en ambas vistas', async ({ page }) => {
  await createUser('user@test.invalid', 'USER');
  await seed(['Informe']);
  await login(page, 'user@test.invalid');
  for (const view of ['list', 'grid']) {
    if (view === 'grid') await page.locator('button:has(svg.lucide-layout-grid)').click();
    await expect(page.locator('main').getByText('Informe').locator('visible=true')).toHaveCount(1);
    await expect(page.locator('main svg.lucide-trash')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Renombrar/ })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add Files' })).toHaveCount(0);
  }
});
