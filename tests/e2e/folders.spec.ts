import { expect, test } from '@playwright/test';
import { createUser, db, resetDatabase } from './db';
import { choose, expectAccessible, login, menu, providerLog, row, rows, seed, text, uploads } from './helpers';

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

test('papelera: deshacer, restaurar y eliminar definitivamente', async ({ page, browser }) => {
  await seed(['Uno', 'Dos']);
  await login(page);
  const url = (await db.file.findFirstOrThrow({ where: { name_file: 'Uno' } })).url_file;

  await menu(page, 'Uno', 'Eliminar');
  await page.getByRole('dialog').getByRole('button', { name: 'Mover a la papelera' }).click();
  await expect(row(page, 'Uno')).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(row(page, 'Uno')).toBeVisible();
  // Al cerrarse, el aviso devuelve el foco y cerraría un menú recién abierto
  await expect(page.getByRole('button', { name: 'Deshacer' })).toHaveCount(0);

  await menu(page, 'Uno', 'Eliminar');
  await page.getByRole('dialog').getByRole('button', { name: 'Mover a la papelera' }).click();
  await expect(rows(page)).toHaveCount(1);
  expect(await providerLog()).toEqual([]);

  const visitor = await browser.newPage();
  await visitor.goto('/');
  await expect(rows(visitor)).toHaveCount(1);
  await visitor.goto('/?q=Uno');
  await expect(visitor.locator('#contenido').getByText('No hay resultados')).toBeVisible();
  await visitor.goto('/papelera');
  await expect(visitor).toHaveURL(/\/login$/);
  await visitor.close();

  await page.getByRole('button', { name: 'Menú de Persona de prueba' }).click();
  await page.getByRole('menuitem', { name: 'Papelera' }).click();
  await expect(page.getByRole('heading', { name: 'Papelera', level: 1 })).toBeVisible();
  await expect(page.getByText('Se elimina en 30 días')).toBeVisible();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Restaurar Uno.txt' }).click();
  await expect(page.getByText('La papelera está vacía')).toBeVisible();
  expect(await db.file.findFirstOrThrow({ where: { name_file: 'Uno' } })).toMatchObject({ deleted_at: null, url_file: url });

  await db.file.updateMany({ where: { name_file: 'Uno' }, data: { deleted_at: new Date() } });
  await page.reload();
  await page.getByRole('button', { name: 'Eliminar definitivamente Uno.txt' }).click();
  await expectAccessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('La papelera está vacía')).toBeVisible();
  expect(await db.file.count()).toBe(1);
  expect((await providerLog()).map((r) => r.method)).toEqual(['DELETE']);
});

test('a los 30 días se elimina; si el proveedor falla, se conserva', async ({ page }) => {
  const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
  await seed(['Vieja'], { deleted_at: ago(31) });
  await seed(['Con error'], { deleted_at: ago(40), url_file: 'https://test-bucket.s3.us-east-1.amazonaws.com/uploads/falla.txt' });
  await seed(['Reciente'], { deleted_at: ago(29) });
  await seed(['Normal']);
  await login(page);
  await page.goto('/papelera');
  const left = async () => (await db.file.findMany({ orderBy: { name_file: 'asc' } })).map((f) => f.name_file);
  await expect.poll(left).toEqual(['Con error', 'Normal', 'Reciente']);
});

test('carpetas: crear, subir, mover, buscar y navegar', async ({ page }) => {
  await seed(['Suelto', 'Otro']);
  await login(page);
  await page.getByRole('button', { name: 'Nueva carpeta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Campañas');
  await expectAccessible(page);
  await page.keyboard.press('Enter');
  const folder = page.getByRole('list', { name: 'Carpetas' }).getByRole('button', { name: /^Campañas/ });
  await expect(folder).toContainText('0 archivos');

  await page.getByRole('button', { name: 'Nueva carpeta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('campañas');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Ya hay una carpeta con ese nombre aquí')).toBeVisible();
  await page.keyboard.press('Escape');

  await menu(page, 'Suelto', 'Mover a carpeta');
  await page.getByRole('radio', { name: 'Campañas' }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Mover aquí' }).click();
  // La portada muestra todos los archivos e indica dónde está cada uno
  await expect(row(page, 'Suelto').getByTitle('En la carpeta Campañas')).toBeVisible();
  await expect(row(page, 'Otro').getByTitle(/^En la carpeta/)).toHaveCount(0);
  await expect(rows(page)).toHaveCount(2);
  await expect(folder).toContainText('1 archivo');
  expect((await db.file.findFirstOrThrow({ where: { name_file: 'Suelto' } })).date_updated_file).toBeNull();

  await folder.click();
  await expect(page.getByRole('heading', { name: 'Campañas', level: 1 })).toBeVisible();
  await expect(page).toHaveURL(/carpeta=\d+$/);
  await expect(rows(page)).toHaveCount(1);
  await expect(row(page, 'Suelto')).toBeVisible();

  await page.setInputFiles('#file-input', text('dentro.txt'));
  await choose(page, 'AWS S3');
  await expect(uploads(page).getByText('Aparecerán en la carpeta «Campañas»')).toBeVisible();
  await uploads(page).getByRole('button', { name: 'Subir 1 archivo' }).click();
  await expect(uploads(page).getByText('Subido', { exact: true })).toBeVisible();
  await uploads(page).getByRole('button', { name: 'Cerrar' }).first().click();
  await expect(rows(page)).toHaveCount(2);

  await page.getByRole('button', { name: 'Nueva carpeta' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('2026');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('list', { name: 'Carpetas' }).getByRole('button', { name: /^2026/ })).toBeVisible();
  const inner = await db.folder.findFirstOrThrow({ where: { name: '2026' } });
  await seed(['Suelto profundo'], { folder_id: inner.id });
  await page.reload();
  await expect(rows(page)).toHaveCount(2);

  const search = page.getByRole('searchbox', { name: 'Buscar archivos' });
  await search.fill('suelto');
  await expect(rows(page)).toHaveCount(2);
  await expect(row(page, 'Suelto profundo')).toBeVisible();
  await page.getByRole('navigation', { name: 'Ruta de carpetas' }).getByRole('button', { name: 'Archivos' }).click();
  await expect(search).toHaveValue('');
  await expect(rows(page)).toHaveCount(4);
  await search.fill('suelto');
  await expect(rows(page)).toHaveCount(2);

  await page.goto(`/?carpeta=${inner.id}`);
  await expect(page.getByRole('heading', { name: '2026', level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Ruta de carpetas' })).toContainText('Campañas');
  await expectAccessible(page);
  await page.goto('/?carpeta=999999');
  await expect(page.getByText('Esta carpeta ya no existe')).toBeVisible();
});

test('la portada no queda vacía aunque todo esté en carpetas', async ({ page, context }) => {
  await context.route('https://x.test/**', (route) => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"/>' }));
  const image = (n: number) => ({ type_file: 'image/png', url_file: `https://x.test/${n}.png` });
  const [full, few, empty] = await Promise.all(['Fotos', 'Pocas', 'Vacía'].map((name) => db.folder.create({ data: { name } })));
  for (let n = 1; n <= 5; n++) {
    await seed([`Foto ${n}`], { ...image(n), folder_id: full!.id, date_created_file: new Date(Date.UTC(2026, 0, n)) });
  }
  await seed(['Borrada'], { ...image(9), folder_id: full!.id, deleted_at: new Date() });
  await seed(['Única'], { ...image(6), folder_id: few!.id });
  await seed(['Nota'], { folder_id: few!.id });

  await page.goto('/');
  const main = page.locator('#contenido');
  await expect(main.getByText('7 archivos', { exact: true })).toBeVisible();
  await expect(main.getByRole('heading', { name: 'Todos los archivos' })).toBeVisible();
  await expect(main.locator('tbody tr')).toHaveCount(7);
  const covers = (id: number) => main.locator(`[data-folder-id="${id}"] img`).evaluateAll((all) => all.map((img) => img.getAttribute('src')));
  expect(await covers(full!.id)).toEqual([5, 4, 3, 2].map((n) => `https://x.test/${n}.png`));
  expect(await covers(few!.id)).toEqual(['https://x.test/6.png']);
  expect(await covers(empty!.id)).toEqual([]);
  await expectAccessible(page);

  await main.getByRole('button', { name: /^Pocas/ }).click();
  await expect(main.locator('tbody tr')).toHaveCount(2);
  await expect(main.getByTitle(/^En la carpeta/)).toHaveCount(0);
});

test('eliminar una carpeta mueve su contenido y no borra archivos', async ({ page }) => {
  const a = await db.folder.create({ data: { name: 'A' } });
  const b = await db.folder.create({ data: { name: 'B' } });
  // Mismo nombre que su carpeta: al subir de nivel no debe chocar con ella
  await db.folder.create({ data: { name: 'A', parent_id: a.id } });
  await seed(['Uno', 'Dos'], { folder_id: a.id });
  await seed(['Borrado'], { folder_id: a.id, deleted_at: new Date() });
  await login(page);

  const card = (name: string) => page.getByRole('list', { name: 'Carpetas' }).getByRole('listitem').filter({ has: page.getByTitle(name, { exact: true }) });
  await expect(card('A')).toContainText('1 carpeta · 2 archivos');
  await page.getByRole('button', { name: 'Más acciones de la carpeta A' }).click();
  await page.getByRole('menuitem', { name: 'Mover' }).click();
  await expect(page.getByRole('radio', { name: 'A', exact: true }).first()).toBeDisabled();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Más acciones de la carpeta A' }).click();
  await page.getByRole('menuitem', { name: 'Eliminar' }).click();
  await page.getByRole('radio', { name: 'B', exact: true }).click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Mover contenido y eliminar' }).click();
  await expect(card('B')).toContainText('1 carpeta · 2 archivos');
  await expect(page.getByRole('list', { name: 'Carpetas' }).getByRole('listitem')).toHaveCount(1);
  expect(await db.file.count({ where: { folder_id: b.id } })).toBe(3);
  expect(await providerLog()).toEqual([]);

  for (const width of [360, 768]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  }
});

test('las carpetas validan ciclos y simultaneidad en el servidor', async ({ page }) => {
  const a = await db.folder.create({ data: { name: 'A' } });
  const b = await db.folder.create({ data: { name: 'B' } });
  await login(page);
  const patch = (id: number, parent_id: number) => page.request.patch(`/api/carpetas/${id}`, { data: { parent_id } });
  const results = await Promise.all([patch(a.id, b.id), patch(b.id, a.id)]);
  expect(results.map((r) => r.status()).sort()).toEqual([200, 400]);
  await seed(['x'], { folder_id: a.id });
  expect((await page.request.delete(`/api/carpetas/${a.id}`, { data: {} })).status()).toBe(409);
  const file = await db.file.findFirstOrThrow();
  expect((await page.request.patch('/api/archivos', { data: { id_file: file.id_file, folder_id: 999999 } })).status()).toBe(400);
  // Sin pasar por la papelera no se puede borrar definitivamente
  expect((await page.request.delete(`/api/archivos/${file.id_file}?definitivo=1`)).status()).toBe(404);
});
