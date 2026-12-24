import AxeBuilder from '@axe-core/playwright';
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
  await expect(page.getByRole('heading', { name: 'Archivos', level: 1 })).toBeVisible();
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
const uploads = (page: Page) => page.getByRole('dialog', { name: 'Subir archivos' });
const queued = (page: Page, name: string) =>
  uploads(page).getByRole('listitem').filter({ has: page.getByLabel(new RegExp(`(Nombre de|Quitar|Cancelar|Copiar enlace de|Subiendo) ${name}`)) });
const menu = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: new RegExp(`^Más acciones de ${name}`) }).click();
  await page.getByRole('menuitem', { name: action }).click();
};
const choose = (page: Page, folder: string) => uploads(page).getByRole('radio', { name: folder }).click();

async function expectAccessible(page: Page) {
  // Las animaciones de entrada alteran el contraste medido
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html} ${n.failureSummary}`))).toEqual([]);
}

test.use({ contextOptions: { reducedMotion: 'reduce' } });

let consoleErrors: string[] = [];
test.beforeEach(async ({ page }) => {
  await resetDatabase();
  await providerLog();
  consoleErrors = [];
  page.on('pageerror', (e) => consoleErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /hydrat|nested|React|Warning/i.test(m.text())) consoleErrors.push(m.text());
  });
});
test.afterEach(async ({ page }) => {
  expect(consoleErrors).toEqual([]);
  await expect(page.getByText('Algo salió mal')).toHaveCount(0);
});
test.afterAll(() => db.$disconnect());

test('sin sesión se ven los archivos, pero no se pueden cambiar', async ({ page }) => {
  await seed(['Foto pública']);
  await page.goto('/');
  await expect(row(page, 'Foto pública')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Subir archivos' })).toHaveCount(0);
  await row(page, 'Foto pública').getByRole('button', { name: /^Más acciones|^Acciones/ }).click();
  await expect(page.getByRole('menuitem').first()).toBeVisible();
  await expect(page.getByRole('menuitem', { name: /Renombrar|Eliminar/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expectAccessible(page);
  await page.getByRole('link', { name: 'Iniciar sesión' }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test('registro del primer admin y cierre de sesión', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('link', { name: 'Crea el administrador' }).click();
  await page.fill('#name', 'Ana');
  await page.fill('#email', 'Ana@Test.invalid');
  await page.fill('#password', PASSWORD);
  await page.fill('#confirmPassword', PASSWORD);
  await page.fill('#setupToken', 'incorrecto');
  await expectAccessible(page);
  await page.click('button[type=submit]');
  await expect(page.getByText('El código de instalación no es correcto')).toBeVisible();
  expect(await db.user.count()).toBe(0);

  await page.fill('#setupToken', process.env.SETUP_TOKEN!);
  await page.click('button[type=submit]');
  await expect(page.getByRole('button', { name: 'Menú de Ana' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Subir archivos' }).first()).toBeVisible();
  expect((await db.user.findFirstOrThrow()).email).toBe('ana@test.invalid');

  await page.goto('/login');
  await expect(page).toHaveURL(/\/$/);
  await page.getByRole('button', { name: 'Menú de Ana' }).click();
  await page.getByRole('menuitem', { name: 'Salir' }).click();
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Subir archivos' })).toHaveCount(0);
});

test('el login muestra el error en el formulario', async ({ page }) => {
  await createUser('admin@test.invalid');
  await page.goto('/login');
  await page.fill('#email', 'admin@test.invalid');
  await page.fill('#password', 'mala');
  await page.click('button[type=submit]');
  await expect(page.getByText('Email o contraseña incorrectos')).toBeVisible();
  await expectAccessible(page);
});

test('subir, copiar enlaces, renombrar y borrar', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await createUser('admin@test.invalid');
  await login(page);

  await page.setInputFiles('#file-input', [text('Mi nota.txt'), text('otra.txt')]);
  await choose(page, 'AWS S3');
  await page.getByLabel('Nombre de Mi nota.txt').fill('Acta final');
  await expectAccessible(page);
  await uploads(page).getByRole('button', { name: 'Subir 2 archivos' }).click();
  await expect(page.getByText('2 archivos subidos')).toBeVisible();

  const saved = await db.file.findMany({ orderBy: { name_file: 'asc' } });
  expect(saved.map((f) => f.name_file)).toEqual(['Acta final', 'otra']);
  expect(saved[0]!.url_file).toMatch(/uploads\/mi-nota-[0-9a-f]{8}\.txt$/);
  expect((await providerLog()).filter((r) => r.method === 'PUT')).toHaveLength(2);

  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  await uploads(page).getByRole('button', { name: 'Copiar enlace de Acta final' }).click();
  await expect.poll(clipboard).toBe(saved[0]!.url_file);
  await uploads(page).getByRole('button', { name: 'Copiar todos los enlaces' }).click();
  await expect.poll(async () => (await clipboard()).split('\n').length).toBe(2);
  await uploads(page).getByRole('button', { name: 'Cerrar' }).first().click();

  await menu(page, 'Acta final', 'Renombrar');
  await page.getByLabel('Nombre', { exact: true }).fill('Acta 2026');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Acta 2026')).toBeVisible();
  await page.reload();

  await menu(page, 'Acta 2026', 'Eliminar');
  const dialog = page.getByRole('dialog', { name: '¿Eliminar «Acta 2026.txt»?' });
  await expectAccessible(page);
  await dialog.getByRole('button', { name: 'Eliminar' }).click();
  await expect(row(page, 'Acta 2026')).toHaveCount(0);
  await expect(page.locator('[data-file-id]')).toBeFocused();
  expect(await db.file.count()).toBe(1);
  expect((await providerLog()).at(-1)).toMatchObject({
    method: 'DELETE',
    path: expect.stringMatching(/mi-nota-[0-9a-f]{8}\.txt$/),
  });
});

test('progreso, segundo plano, cancelación, error con motivo y reintento', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  await page.setInputFiles('#file-input', [text('lenta.txt'), text('falla.txt'), text('bien.txt')]);
  await choose(page, 'AWS S3');
  await uploads(page).getByRole('button', { name: 'Subir 3 archivos' }).click();

  await expect(uploads(page).getByRole('progressbar', { name: 'Subiendo lenta' })).toBeVisible();
  await expect(queued(page, 'falla')).toContainText('Error 500');
  await uploads(page).getByRole('button', { name: 'Seguir en segundo plano' }).click();
  await expect(uploads(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver', exact: true }).click();

  await uploads(page).getByRole('button', { name: 'Cancelar lenta' }).click();
  await expect(queued(page, 'lenta')).toHaveCount(0);
  await expect(page.getByText('No se pudo subir 1 archivo')).toBeVisible();
  expect((await db.file.findMany()).map((f) => f.name_file)).toEqual(['bien']);

  await expect(uploads(page).getByRole('button', { name: 'Subir 1 archivo' })).toBeEnabled();
  await uploads(page).getByRole('button', { name: 'Quitar falla' }).click();
  await expect(queued(page, 'falla')).toHaveCount(0);
});

test('si falla el registro, reintentar no sube el archivo dos veces', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  let fail = true;
  await page.route('**/api/archivos', (route) =>
    fail && route.request().method() === 'POST' ? route.abort() : route.continue()
  );
  await page.setInputFiles('#file-input', text('nota.txt'));
  await choose(page, 'AWS S3');
  await uploads(page).getByRole('button', { name: 'Subir 1 archivo' }).click();
  await expect(page.getByText('No se pudo subir 1 archivo')).toBeVisible();

  fail = false;
  await uploads(page).getByRole('button', { name: 'Subir 1 archivo' }).click();
  await expect(page.getByText('Archivo subido', { exact: true })).toBeVisible();
  expect(await db.file.count()).toBe(1);
  expect((await providerLog()).filter((r) => r.method === 'PUT')).toHaveLength(1);
});

test('recomienda destino y avisa de incompatibilidades antes de subir', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  await page.setInputFiles('#file-input', { name: 'v.mp4', mimeType: 'video/mp4', buffer: Buffer.from('x') });
  await expect(uploads(page).getByRole('radio', { name: 'Vimeo' })).toBeChecked();
  await page.setInputFiles('#file-input', text('nota.txt'));
  await expect(uploads(page).getByRole('radio', { name: 'Vimeo' })).not.toBeChecked();
  await expect(uploads(page).getByText('1 no es compatible').first()).toBeVisible();
  await choose(page, 'Vimeo');
  await expect(queued(page, 'nota')).toContainText('Vimeo solo acepta videos');
  await expect(uploads(page).getByRole('button', { name: 'Subir 1 archivo' })).toBeEnabled();
});

test('arrastrar sobre cualquier parte de la página', async ({ page }) => {
  await createUser('admin@test.invalid');
  await login(page);
  const data = await page.evaluateHandle(() => {
    const transfer = new DataTransfer();
    transfer.items.add(new File(['hola'], 'arrastrado.txt', { type: 'text/plain' }));
    return transfer;
  });
  await page.dispatchEvent('footer', 'dragenter', { dataTransfer: data });
  await expect(page.getByText('Suelta los archivos para añadirlos')).toBeVisible();
  await page.dispatchEvent('footer', 'drop', { dataTransfer: data });
  await expect(queued(page, 'arrastrado')).toBeVisible();
  await expect(page.getByText('Suelta los archivos para añadirlos')).toHaveCount(0);
});

test('si el proveedor no borra, el registro se conserva', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['video'], {
    name_folder_file: 'Cloudinary',
    url_file: 'https://res.cloudinary.com/test-cloud/video/upload/v1/files/falla.mp4',
  });
  await login(page);
  await menu(page, 'video', 'Eliminar');
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByRole('dialog').getByText('No se pudo eliminar el archivo de Cloudinary')).toBeVisible();
  expect(await db.file.count()).toBe(1);
  expect(await providerLog()).toContainEqual({
    method: 'POST', path: '/v1_1/test-cloud/video/destroy', publicId: 'files/falla',
  });
});

test('renombrar con F2: vacío, sin red y cancelar conservan el nombre', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['Foto 7', 'Otra']);
  await login(page);
  await row(page, 'Foto 7').locator('[data-file-id]').focus();
  await page.keyboard.press('F2');
  const input = page.getByLabel('Nombre', { exact: true });
  await expect(input).toBeFocused();
  await input.fill('');
  await page.keyboard.press('Enter');
  await expect(page.getByText('El nombre no puede estar vacío')).toBeVisible();

  await page.route('**/api/archivos', (route) => route.abort());
  await input.fill('No se guarda');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No hay conexión con el servidor')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(row(page, 'Foto 7')).toBeVisible();
  await expect(row(page, 'Foto 7').locator('[data-file-id]')).toBeFocused();
});

test('búsqueda, filtros en la URL, orden y "Mostrar más"', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(Array.from({ length: 30 }, (_, i) => `Doc ${i}`));
  await seed(['Suelto'], { name_folder_file: 'Carpeta antigua', type_file: 'image/png' });
  await seed(['100%_real'], { name_folder_file: 'Vimeo', type_file: 'video/mp4' });
  await login(page);

  const more = page.getByRole('button', { name: 'Mostrar más' });
  await expect(rows(page)).toHaveCount(24);
  await expect(page.getByText('Mostrando 24 de 32')).toBeVisible();
  await expect(row(page, 'Doc 1.').first()).toContainText('19/01/2026');
  await more.click();
  await expect(rows(page)).toHaveCount(32);
  await expect(more).toHaveCount(0);
  await expect(row(page, 'Suelto')).toBeVisible();
  await rows(page).last().scrollIntoViewIfNeeded();
  await expect(page.getByRole('columnheader', { name: 'Nombre' })).toBeInViewport();

  const search = page.getByRole('searchbox', { name: 'Buscar archivos' });
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await search.fill('doc 1');
  await expect(page.getByText('11 resultados')).toBeVisible();
  await search.fill('%_');
  await expect(rows(page)).toHaveCount(1);
  await search.fill('fotto');
  await expect(page.getByText('No hay resultados para «fotto»')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar búsqueda' }).click();
  await expect(search).toHaveValue('');
  await expect(rows(page)).toHaveCount(24);

  await page.getByRole('button', { name: 'Tipo: todos' }).click();
  await page.getByRole('menuitemradio', { name: 'Video' }).click();
  await expect(rows(page)).toHaveCount(1);
  await expect(page).toHaveURL(/tipo=video/);
  await page.reload();
  await expect(rows(page)).toHaveCount(1);
  await page.goBack();
  await expect(rows(page)).toHaveCount(24);
  await page.goForward();
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole('button', { name: 'Quitar filtro Video' }).click();

  await page.getByRole('button', { name: 'Origen: todos' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Vimeo' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'AWS S3' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByText('31 resultados')).toBeVisible();
  await page.getByRole('button', { name: 'Limpiar todo' }).click();

  // Cambios muy seguidos: cada uno cancela la petición anterior a medias
  await page.evaluate(async () => {
    const sort = document.querySelector<HTMLElement>('thead button')!;
    for (let i = 0; i < 60; i++) {
      sort.click();
      await new Promise((resolve) => setTimeout(resolve, i % 12));
    }
  });
  await page.getByRole('columnheader', { name: 'Modificado' }).getByRole('button').click();

  await page.getByRole('columnheader', { name: 'Nombre' }).getByRole('button').click();
  await expect(page.getByRole('columnheader', { name: 'Nombre' })).toHaveAttribute('aria-sort', 'ascending');
  await expect(rows(page).first()).toContainText('100%_real');
  await page.getByRole('columnheader', { name: 'Nombre' }).getByRole('button').click();
  await expect(rows(page).first()).toContainText('Suelto');
});

test('un fallo al cargar se explica y se puede reintentar', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['Informe', 'Otro']);
  await login(page);
  await page.route('**/api/archivos?**', (route) => route.abort());
  await page.getByRole('searchbox').fill('informe');
  await expect(page.locator('main').getByRole('alert')).toContainText('No hay conexión con el servidor');
  await page.unroute('**/api/archivos?**');
  await page.getByRole('button', { name: 'Reintentar' }).click();
  await expect(rows(page)).toHaveCount(1);
});

test('vista previa: recorrer con flechas y cerrar', async ({ page }) => {
  await createUser('admin@test.invalid');
  await seed(['Uno', 'Dos', 'Tres'], { type_file: 'application/zip', extension_file: 'zip' });
  await login(page);
  await row(page, 'Uno').locator('[data-file-id]').click();
  await expect(page.getByRole('dialog', { name: 'Uno.zip' })).toBeVisible();
  await expectAccessible(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('dialog', { name: 'Dos.zip' })).toBeVisible();
  await page.getByRole('button', { name: 'Archivo siguiente' }).click();
  await expect(page.getByRole('button', { name: 'Archivo siguiente' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(row(page, 'Tres').locator('[data-file-id]')).toBeFocused();
});

for (const theme of ['light', 'dark'] as const) {
  test(`accesibilidad y densidad, tema ${theme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await createUser('admin@test.invalid');
    const kinds = [['image/png', 'png'], ['video/mp4', 'mp4'], ['audio/mpeg', 'mp3'], ['application/pdf', 'pdf'], ['application/zip', 'zip']];
    for (const [i, [mime, ext]] of [...kinds, ...kinds, ...kinds].entries()) {
      await seed([`Archivo con un nombre bastante largo para probar ${i}`], { type_file: mime, extension_file: ext });
    }
    await login(page);
    await expectAccessible(page);

    const visible = () =>
      page.locator('[data-file-id]').evaluateAll(
        (els) => els.filter((el) => el.getBoundingClientRect().bottom <= window.innerHeight).length
      );
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(await visible()).toBeGreaterThanOrEqual(9);

    await page.getByRole('button', { name: 'Vista de cuadrícula' }).click();
    await expect(page.getByRole('list', { name: 'Lista de archivos' })).toBeVisible();
    await expectAccessible(page);
    await page.reload();
    await expect(page.getByRole('button', { name: 'Vista de cuadrícula' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Vista de lista' }).click();

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await visible()).toBeGreaterThanOrEqual(5);
    expect((await page.locator('[data-file-id]').first().boundingBox())!.width).toBeGreaterThan(220);
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Filtros' }).click();
    await page.getByRole('button', { name: 'Tipo: todos' }).click();
    await page.getByRole('menuitemradio', { name: 'Audio' }).click();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Ver resultados' }).click();
    await expect(rows(page)).toHaveCount(3);

    for (const width of [360, 768, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await overflow(), `ancho ${width}`).toBeLessThanOrEqual(0);
    }
  });
}

test('un USER solo puede ver y copiar, en ambas vistas', async ({ page }) => {
  await createUser('user@test.invalid', 'USER');
  await seed(['Informe']);
  await login(page, 'user@test.invalid');
  for (const view of ['lista', 'cuadrícula']) {
    await page.getByRole('button', { name: `Vista de ${view}` }).click();
    await expect(page.getByRole('button', { name: 'Copiar enlace de Informe.txt' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Subir archivos' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Más acciones de Informe.txt' }).click();
    await expect(page.getByRole('menuitem', { name: 'Descargar' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: /Renombrar|Eliminar/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});
