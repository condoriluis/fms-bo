import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseCloudinaryUrl } from '../src/lib/storage/cloudinary-url';
import { parseS3Key } from '../src/lib/storage/s3-url';

const base = 'https://res.cloudinary.com/demo';

test('Cloudinary: tipo y public_id exactos', () => {
  const cases: Array<[string, string, string]> = [
    ['/image/upload/v1/files/foto.jpg', 'image', 'files/foto'],
    ['/image/upload/v1/files/foto.v2.jpg', 'image', 'files/foto.v2'],
    ['/image/upload/v1/files/mi%20foto.jpg', 'image', 'files/mi foto'],
    ['/image/upload/v1/files/canci%C3%B3n.png', 'image', 'files/canción'],
    ['/image/upload/files/sub/a.png', 'image', 'files/sub/a'],
    ['/video/upload/v1/files/clip.mp4', 'video', 'files/clip'],
    ['/raw/upload/v1/files/informe', 'raw', 'files/informe'],
    ['/raw/upload/v1/files/informe.pdf', 'raw', 'files/informe.pdf'],
  ];
  for (const [path, resourceType, publicId] of cases) {
    assert.deepEqual(parseCloudinaryUrl(base + path), { cloudName: 'demo', resourceType, publicId });
  }
});

test('Cloudinary: rechaza URLs ajenas o mal formadas', () => {
  for (const url of ['', 'nada', 'https://evil.com/demo/image/upload/v1/a.jpg', `${base}/image/upload/v1/%E0%A4%A.jpg`]) {
    assert.equal(parseCloudinaryUrl(url), null);
  }
});

test('S3: solo acepta el bucket configurado', () => {
  assert.equal(parseS3Key('https://b.s3.us-east-1.amazonaws.com/uploads/1-a.png', 'b'), 'uploads/1-a.png');
  assert.equal(parseS3Key('https://otro.s3.us-east-1.amazonaws.com/uploads/a.png', 'b'), null);
  assert.equal(parseS3Key('https://b.s3.evil.com/uploads/a.png', 'b'), null);
  assert.equal(parseS3Key('https://b.s3.us-east-1.amazonaws.com/', 'b'), null);
});
