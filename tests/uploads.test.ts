import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalMime, getExtension, matchesSignature, resolveFormat, stripExtension } from '../src/lib/storage/formats';
import { buildStorageKey } from '../src/lib/storage/key';
import { getMaxBytes, getUploadIssue } from '../src/lib/storage/rules';

const MB = 1024 * 1024;

test('formatos: alias, tipo ausente y rechazos', () => {
  assert.equal(resolveFormat('a.zip', 'application/x-zip-compressed')?.mime, 'application/zip');
  assert.equal(resolveFormat('a.m4a', 'audio/x-m4a')?.mime, 'audio/mp4');
  assert.equal(resolveFormat('a.mkv', '')?.mime, 'video/x-matroska');
  assert.equal(resolveFormat('a.html', 'text/html'), null);
  assert.equal(resolveFormat('a.svg', 'image/svg+xml'), null);
  assert.equal(resolveFormat('a.html', 'text/plain'), null);
  assert.equal(resolveFormat('sin-extension', ''), null);
  assert.equal(canonicalMime('otro/tipo'), 'otro/tipo');
});

test('nombres y extensiones', () => {
  assert.equal(getExtension('foto.v2.JPG'), 'jpg');
  assert.equal(getExtension('.png'), '');
  assert.equal(stripExtension('foto.v2.jpg'), 'foto.v2');
  assert.equal(stripExtension('LEEME'), 'LEEME');
});

test('clave de almacenamiento única y segura', () => {
  assert.match(buildStorageKey('日本.png').key, /^archivo-[0-9a-f]{8}$/);
  assert.match(buildStorageKey('../Canción final.mp3').key, /^cancion-final-[0-9a-f]{8}$/);
  assert.notEqual(buildStorageKey('a.png').key, buildStorageKey('a.png').key);
});

test('límites por proveedor', () => {
  const issue = (name: Parameters<typeof getMaxBytes>[0], mime: string, size: number, vercel = true) =>
    getUploadIssue({ name, maxBytes: getMaxBytes(name, vercel) }, { mime, size });
  assert.equal(issue('Vimeo', 'image/png', 1), 'Vimeo solo acepta videos');
  assert.match(issue('Mailchimp', 'video/mp4', 1)!, /no acepta/);
  assert.match(issue('Mailchimp', 'image/png', 5 * MB)!, /4 MB/);
  assert.equal(issue('Mailchimp', 'image/png', 5 * MB, false), null);
  assert.match(issue('Cloudinary', 'video/mp4', 101 * MB)!, /100 MB/);
  assert.match(issue('AWS S3', 'video/mp4', 3e9)!, /2 GB/);
  assert.equal(issue('AWS S3', 'video/mp4', 500 * MB), null);
  assert.match(issue('AWS S3', 'text/plain', 0)!, /vacío/);
});

test('el contenido debe corresponder al tipo', () => {
  const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'latin1'));
  assert.ok(matchesSignature(bytes('\x89PNG\r\n'), 'image/png'));
  assert.ok(matchesSignature(bytes('\xff\xd8\xff'), 'image/png'), 'JPEG con nombre .png');
  assert.ok(!matchesSignature(bytes('<html>'), 'image/png'));
  assert.ok(!matchesSignature(bytes('\n <!DOCTYPE html>'), 'text/plain'));
  assert.ok(matchesSignature(bytes('hola <b>'), 'text/plain'));
  assert.ok(matchesSignature(bytes('%PDF-1.7'), 'application/pdf'));
});
