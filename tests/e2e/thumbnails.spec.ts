import { readFileSync } from 'node:fs';
import { expect, test, type Page, type Route } from '@playwright/test';
import { db, resetDatabase } from './db';
import { seed } from './helpers';

const clip = readFileSync('tests/e2e/fixtures/clip.webm');
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const CLOUDINARY = 'https://res.cloudinary.com/demo/video/upload/v1/files';
const video = (name: string, provider: string, url_file: string) =>
  seed([name], { name_folder_file: provider, type_file: 'video/mp4', extension_file: 'mp4', url_file });

// Al cargar por partes, React deja un instante una copia oculta fuera de #contenido
const row = (page: Page, name: string) => page.locator('#contenido tbody tr').filter({ hasText: name });

// Como los servidores reales, admite pedir solo un tramo: sin eso no se puede saltar al segundo 1
const play = (route: Route) => {
  const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '') ?? [];
  if (!from) return route.fulfill({ contentType: 'video/webm', body: clip });
  const end = to ? Number(to) : clip.length - 1;
  return route.fulfill({
    status: 206, contentType: 'video/webm', body: clip.subarray(Number(from), end + 1),
    headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${end}/${clip.length}` },
  });
};

test.beforeEach(resetDatabase);
test.afterAll(() => db.$disconnect());

test('los videos muestran un fotograma y, si no es posible, el icono', async ({ page, context }) => {
  await video('normal', 'Cloudinary', `${CLOUDINARY}/normal.mp4`);
  await video('corto', 'Cloudinary', `${CLOUDINARY}/corto.mp4`);
  await video('rechazado', 'Cloudinary', `${CLOUDINARY}/rechazado.mp4`);
  await video('mailchimp', 'Mailchimp', 'https://mcusercontent.com/x/clip.mp4');
  await video('roto', 'AWS S3', 'https://test-bucket.s3.us-east-1.amazonaws.com/roto.mp4');

  await context.route('https://res.cloudinary.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('.mp4')) return play(route);
    const ok = url.includes('/normal.') || (url.includes('/corto.') && url.includes('/so_0,'));
    return ok ? route.fulfill({ contentType: 'image/png', body: PIXEL }) : route.fulfill({ status: 400 });
  });
  await context.route('https://mcusercontent.com/**', play);
  await context.route('https://test-bucket.s3.us-east-1.amazonaws.com/**', (route) => route.fulfill({ status: 403 }));
  await page.goto('/');

  await expect(row(page, 'normal').locator('img')).toHaveAttribute('src', /\/so_1,.*normal\.jpg$/);
  await expect(row(page, 'corto').locator('img')).toHaveAttribute('src', /\/so_0,.*corto\.jpg$/);
  for (const name of ['rechazado', 'mailchimp']) {
    await expect.poll(() => row(page, name).locator('video').evaluate(
      (v: HTMLVideoElement) => v.readyState >= 2 && v.videoWidth === 160 && v.currentTime === 1 && v.paused
    )).toBe(true);
  }
  await expect(row(page, 'roto').locator('svg.lucide-film')).toBeVisible();
  await expect(row(page, 'roto').locator('img, video')).toHaveCount(0);
});
