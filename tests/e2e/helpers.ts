import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { db, PASSWORD } from './db';

export const providerLog = async (): Promise<Array<{ method: string; path: string; publicId?: string }>> =>
  (await fetch(`http://localhost:${process.env.FAKE_PORT ?? 4100}/log`)).json();

export const text = (name: string, content = 'hola') => ({
  name, mimeType: 'text/plain', buffer: Buffer.from(content),
});

export async function login(page: Page, email = 'admin@test.invalid') {
  await page.goto('/login');
  await page.fill('#email', email);
  await page.fill('#password', PASSWORD);
  await page.click('button[type=submit]');
  await expect(page.getByRole('heading', { name: 'Archivos', level: 1 })).toBeVisible();
}

const s3 = (key: string) => `https://test-bucket.s3.us-east-1.amazonaws.com/uploads/${key}`;
export const seed = (names: string[], extra = {}) =>
  db.file.createMany({
    data: names.map((name, i) => ({
      name_file: name, name_folder_file: 'AWS S3', extension_file: 'txt', type_file: 'text/plain',
      size_file: 1000 + i, url_file: s3(`${i}.txt`),
      date_created_file: new Date(Date.UTC(2026, 0, 20 - i, 15)), ...extra,
    })),
  });

export const rows = (page: Page) => page.locator('table tbody tr');
export const row = (page: Page, name: string) => rows(page).filter({ hasText: name });
export const uploads = (page: Page) => page.getByRole('dialog', { name: 'Subir archivos' });
export const queued = (page: Page, name: string) =>
  uploads(page).getByRole('listitem').filter({ has: page.getByLabel(new RegExp(`(Nombre de|Quitar|Cancelar|Copiar enlace de|Subiendo) ${name}`)) });
export const menu = async (page: Page, name: string, action: string) => {
  await page.getByRole('button', { name: new RegExp(`^Más acciones de ${name}`) }).click();
  await page.getByRole('menuitem', { name: action }).click();
};
export const choose = (page: Page, folder: string) => uploads(page).getByRole('radio', { name: folder }).click();

export async function expectAccessible(page: Page) {
  // Las animaciones de entrada alteran el contraste medido
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html} ${n.failureSummary}`))).toEqual([]);
}
