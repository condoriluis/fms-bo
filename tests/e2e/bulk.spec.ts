import { expect, test } from '@playwright/test';
import { createUser, db, resetDatabase } from './db';
import { choose, expectAccessible, login, providerLog, queued, rows, seed, text, uploads } from './helpers';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

let errors: string[] = [];
test.beforeEach(async ({ page }) => {
  await resetDatabase();
  await providerLog();
  await createUser('admin@test.invalid');
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /hydrat|nested|React|Warning/i.test(m.text())) errors.push(m.text());
  });
});
test.afterEach(() => expect(errors).toEqual([]));
test.afterAll(() => db.$disconnect());

test('selección múltiple: rango, copiar, mover, eliminar y deshacer', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const folder = await db.folder.create({ data: { name: 'Destino' } });
  await seed(Array.from({ length: 30 }, (_, i) => `Doc ${i}`));
  await login(page);
  const box = (i: number) => page.getByRole('checkbox', { name: `Seleccionar Doc ${i}.txt` });
  const bar = page.getByRole('region', { name: 'Selección' });
  const all = page.getByRole('checkbox', { name: 'Seleccionar todos los que se ven' });
  const active = () => db.file.count({ where: { deleted_at: null } });

  await expect(bar).toHaveCount(0);
  await box(1).check();
  await box(4).click({ modifiers: ['Shift'] });
  await expect(bar).toContainText('4 seleccionados');
  await box(2).uncheck();
  await expect(bar).toContainText('3 seleccionados');
  await expectAccessible(page);

  await bar.getByRole('button', { name: 'Copiar enlaces' }).click();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText().then((t) => t.split('\n').length))).toBe(3);

  // Al cambiar lo que se ve, no queda nada seleccionado a escondidas
  await page.getByRole('searchbox').fill('Doc 2');
  await expect(rows(page)).toHaveCount(11);
  await expect(bar).toHaveCount(0);
  await page.getByRole('searchbox').fill('');
  await expect(rows(page)).toHaveCount(24);
  await expect(bar).toHaveCount(0);

  await box(1).check();
  await box(3).check();
  await bar.getByRole('button', { name: 'Mover' }).click();
  const move = page.getByRole('dialog', { name: 'Mover 2 archivos' });
  await move.getByRole('radio', { name: 'Destino' }).click();
  await move.getByRole('button', { name: 'Mover aquí' }).click();
  await expect(page.getByText('2 archivos movidos a Destino')).toBeVisible();
  expect(await db.file.count({ where: { folder_id: folder.id } })).toBe(2);
  await expect(bar).toHaveCount(0);

  await expect(rows(page)).toHaveCount(24);
  await all.check();
  await expect(bar).toContainText('24 seleccionados');
  await bar.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByRole('dialog', { name: '¿Mover 24 archivos a la papelera?' })).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Mover a la papelera' }).click();
  // Aparecen los que quedaban en la página siguiente
  await expect(rows(page)).toHaveCount(4);
  expect(await active()).toBe(6);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(rows(page)).toHaveCount(24);
  expect(await active()).toBe(30);
});

test('selección en móvil y en cuadrícula', async ({ page }) => {
  await seed(['Uno', 'Dos', 'Tres']);
  await login(page);
  await page.setViewportSize({ width: 360, height: 740 });
  await expect(page.getByRole('checkbox')).toHaveCount(0);
  await page.getByRole('button', { name: 'Más acciones de Uno.txt' }).click();
  await page.getByRole('menuitem', { name: 'Seleccionar' }).click();
  await page.getByRole('checkbox', { name: 'Seleccionar Dos.txt' }).check();
  await expectAccessible(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
  await page.getByRole('checkbox', { name: 'Seleccionar Tres.txt' }).check();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Eliminar seleccionados' }).click();
  await page.getByRole('button', { name: 'Mover a la papelera' }).click();
  await expect(page.getByText('Aún no hay archivos')).toBeVisible();
  expect(await db.file.count({ where: { deleted_at: { not: null } } })).toBe(3);
});

test('un fallo al eliminar varios se explica y no cambia la lista', async ({ page }) => {
  await seed(['Uno', 'Dos']);
  await login(page);
  await page.getByRole('checkbox', { name: 'Seleccionar todos los que se ven' }).check();
  await page.getByRole('button', { name: 'Eliminar seleccionados' }).click();
  await page.route('**/api/archivos/lote', (route) => route.abort());
  await page.getByRole('button', { name: 'Mover a la papelera' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('No hay conexión con el servidor');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await expect(rows(page)).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Selección' })).toContainText('2 seleccionados');
});

test('subidas interrumpidas: se limpian pasadas 48 h y nunca lo que está en uso', async ({ page }) => {
  await login(page);
  await page.setInputFiles('#file-input', [text('bien.txt'), text('lenta.txt')]);
  await choose(page, 'AWS S3');
  await uploads(page).getByRole('button', { name: 'Subir 2 archivos' }).click();
  await expect(queued(page, 'bien')).toContainText('Subido');
  // Se cancela a mitad: queda anotada solo la que no llegó a la lista
  await uploads(page).getByRole('button', { name: 'Cancelar lenta' }).click();
  await expect.poll(async () => (await db.pendingUpload.findMany()).map((p) => p.url_file)).toEqual([
    expect.stringMatching(/uploads\/lenta-[0-9a-f]{8}\.txt$/),
  ]);

  const old = new Date(Date.now() - 49 * 3_600_000);
  await db.pendingUpload.updateMany({ data: { created_at: old } });
  const cloud = (path: string) => `https://res.cloudinary.com/test-cloud/image/upload/${path}`;
  await seed(['Imagen en uso'], { name_folder_file: 'Cloudinary', url_file: cloud('v17/files/uso-11111111.png') });
  await seed(['En papelera'], { deleted_at: new Date(), url_file: 'https://test-bucket.s3.us-east-1.amazonaws.com/uploads/papelera.txt' });
  const pending = (name_folder_file: string, url_file: string, match_key = url_file, created_at = old) => ({ name_folder_file, url_file, match_key, created_at });
  await db.pendingUpload.createMany({
    data: [
      pending('Cloudinary', cloud('files/uso-11111111'), '/files/uso-11111111'),
      pending('Cloudinary', cloud('files/suelta-22222222'), '/files/suelta-22222222'),
      pending('AWS S3', 'https://test-bucket.s3.us-east-1.amazonaws.com/uploads/papelera.txt'),
      pending('AWS S3', 'https://test-bucket.s3.us-east-1.amazonaws.com/uploads/reciente.txt', undefined, new Date()),
    ],
  });
  await providerLog();

  await page.goto('/papelera');
  await expect.poll(async () => (await db.pendingUpload.findMany()).map((p) => p.url_file)).toEqual([
    expect.stringContaining('reciente.txt'),
  ]);
  const removed = (await providerLog()).map((r) => r.publicId ?? r.path).sort();
  expect(removed).toEqual([expect.stringMatching(/lenta-[0-9a-f]{8}\.txt$/), 'files/suelta-22222222']);
  expect(await db.file.count()).toBe(3);
  await page.goto('/');
  await expect(page.getByRole('checkbox', { name: 'Seleccionar Imagen en uso.txt' })).toBeVisible();
});

test('si el proveedor falla al limpiar, se reintenta después', async ({ page }) => {
  await db.pendingUpload.create({
    data: {
      name_folder_file: 'Cloudinary', match_key: '/files/falla-1',
      url_file: 'https://res.cloudinary.com/test-cloud/image/upload/files/falla-1', created_at: new Date(0),
    },
  });
  await login(page);
  await page.goto('/papelera');
  await expect.poll(async () => (await providerLog()).length).toBe(1);
  expect(await db.pendingUpload.count()).toBe(1);
});
