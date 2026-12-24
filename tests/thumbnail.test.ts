import assert from 'node:assert/strict';
import { test } from 'node:test';
import { thumbnailUrls } from '../src/lib/files/thumbnail';

const urls = (type_file: string, url_file: string, thumbnail_vimeo_file: string | null = null) =>
  thumbnailUrls({ type_file, url_file, thumbnail_vimeo_file }, 80);
const base = 'https://res.cloudinary.com/demo';

test('un video de Cloudinary usa un fotograma', () => {
  assert.deepEqual(urls('video/mp4', `${base}/video/upload/v1/files/mi%20clip%20%281%29.v2.mp4`), [
    `${base}/video/upload/so_1,c_limit,w_80,h_80,q_auto/v1/files/mi%20clip%20%281%29.v2.jpg`,
    `${base}/video/upload/so_0,c_limit,w_80,h_80,q_auto/v1/files/mi%20clip%20%281%29.v2.jpg`,
  ]);
});

test('las imágenes, Vimeo y lo que no tiene miniatura', () => {
  const image = `${base}/image/upload/v1/files/a.png`;
  assert.deepEqual(urls('image/png', image), [`${base}/image/upload/c_limit,w_80,h_80,f_auto,q_auto/v1/files/a.png`, image]);
  assert.deepEqual(urls('image/png', 'https://x.invalid/a.png'), ['https://x.invalid/a.png']);
  assert.deepEqual(urls('video/mp4', 'https://vimeo.com/1', 'https://i.vimeocdn.com/1.jpg'), ['https://i.vimeocdn.com/1.jpg']);
  assert.deepEqual(urls('video/mp4', 'https://x.invalid/a.mp4'), []);
  // Cloudinary guarda el audio como "video", pero no tiene fotogramas
  assert.deepEqual(urls('audio/mpeg', `${base}/video/upload/v1/files/a.mp3`), []);
});
