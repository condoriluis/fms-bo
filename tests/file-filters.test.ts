import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filterFiles, sortFiles } from '../src/app/(home)/utils/fileFilters';
import type { UploadFile } from '../src/lib/constants/typeFile';

const make = (id: number, name: string, folder: string, type: string, date: string): UploadFile => ({
  id_file: id,
  name_file: name,
  name_folder_file: folder,
  extension_file: '.x',
  type_file: type,
  size_file: id,
  url_file: '',
  date_updated_file: date,
});
const files = [
  make(1, 'Foto', 'AWS S3', 'image/png', '2026-01-02'),
  make(2, 'ángel', 'Vimeo', 'video/mp4', '2026-01-03'),
  make(3, 'Zip', 'Antigua', 'application/x-zip-compressed', '2026-01-01'),
];
const all = { search: '', type: 'all', folders: { 'AWS S3': true, Vimeo: true } };
const ids = (list: UploadFile[]) => list.map((f) => f.id_file);

test('filtros', () => {
  assert.deepEqual(ids(filterFiles(files, all)), [1, 2, 3], 'una carpeta desconocida se ve sin filtros');
  assert.deepEqual(ids(filterFiles(files, { ...all, folders: { 'AWS S3': true, Vimeo: false } })), [1]);
  assert.deepEqual(ids(filterFiles(files, { ...all, search: ' foto ' })), [1]);
  assert.deepEqual(ids(filterFiles(files, { ...all, type: 'application/zip' })), [3]);
});

test('orden sin modificar la lista original', () => {
  assert.deepEqual(ids(sortFiles(files, 'newest')), [2, 1, 3]);
  assert.deepEqual(ids(sortFiles(files, 'oldest')), [3, 1, 2]);
  assert.deepEqual(ids(sortFiles(files, 'largest')), [3, 2, 1]);
  assert.deepEqual(ids(sortFiles(files, 'a-z')), [2, 1, 3]);
  assert.deepEqual(ids(files), [1, 2, 3]);
});
