import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_QUERY, hasFilters, parseFilesQuery, toSearchParams } from '../src/lib/files/query';
import { formatBytes } from '../src/lib/format';

test('los filtros se conservan al pasar por la URL', () => {
  const query = { folderId: 7, q: 'año 100%', kind: 'archive', folders: ['AWS S3', 'Vimeo'], sort: 'nombre-desc' } as const;
  assert.deepEqual(parseFilesQuery(toSearchParams({ ...query, folders: [...query.folders] })), query);
  assert.equal(toSearchParams(DEFAULT_QUERY).toString(), '');
});

test('los valores desconocidos se ignoran', () => {
  const query = parseFilesQuery(new URLSearchParams('carpeta=1e3&tipo=x&origen=Otra,Vimeo&orden=y&q=+hola+'));
  assert.deepEqual(query, { folderId: null, q: 'hola', kind: null, folders: ['Vimeo'], sort: 'recientes' });
  assert.ok(hasFilters(query));
});

test('tamaños legibles', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(900), '900 B');
  assert.equal(formatBytes(82_000), '80 KB');
  assert.equal(formatBytes(1_468_006), '1,4 MB');
  assert.equal(formatBytes(2 * 1024 ** 3), '2 GB');
});
