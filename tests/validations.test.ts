import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginSchema, registerSchema } from '../src/lib/validations/auth';
import { createFileSchema, isProviderUrl } from '../src/lib/validations/file';

const file = {
  name_file: 'Foto',
  name_folder_file: 'AWS S3',
  extension_file: 'png',
  type_file: 'image/png',
  size_file: 10,
  url_file: 'https://b.s3.us-east-1.amazonaws.com/uploads/a.png',
};

test('registro de archivos: acepta lo válido y rechaza lo peligroso', () => {
  assert.ok(createFileSchema.safeParse(file).success);
  for (const bad of [
    { url_file: 'javascript:alert(1)' },
    { name_folder_file: 'Otra' },
    { extension_file: 'html' },
    { extension_file: 'svg' },
    { type_file: 'text/html' },
    { size_file: 3e9 },
    { name_file: '   ' },
  ]) {
    assert.ok(!createFileSchema.safeParse({ ...file, ...bad }).success, JSON.stringify(bad));
  }
});

test('la URL debe pertenecer al proveedor', () => {
  const env = { bucket: 'b', cloudName: 'demo', siteUrl: 'http://localhost:3000' };
  assert.ok(isProviderUrl('AWS S3', file.url_file, env));
  assert.ok(isProviderUrl('Cloudinary', 'https://res.cloudinary.com/demo/image/upload/v1/files/a.png', env));
  assert.ok(isProviderUrl('Vimeo', 'https://vimeo.com/123/abc', env));
  assert.ok(isProviderUrl('Mailchimp', 'https://mcusercontent.com/x/a.png', env));
  assert.ok(isProviderUrl('Server', 'http://localhost:3000/assets/images/a.png', env));

  assert.ok(!isProviderUrl('AWS S3', 'https://otro.s3.us-east-1.amazonaws.com/a.png', env));
  assert.ok(!isProviderUrl('Cloudinary', 'https://res.cloudinary.com/ajena/image/upload/a.png', env));
  assert.ok(!isProviderUrl('Vimeo', 'https://evilvimeo.com/123', env));
  assert.ok(!isProviderUrl('Server', 'https://evil.com/a.png', env));
});

test('emails y contraseñas', () => {
  const base = { name: 'Ana', email: ' ANA@Example.com ', password: '12345678', confirmPassword: '12345678' };
  assert.equal(registerSchema.parse(base).email, 'ana@example.com');
  const long = 'ñ'.repeat(40);
  assert.ok(!registerSchema.safeParse({ ...base, password: long, confirmPassword: long }).success);
  // Una contraseña antigua y corta debe poder entrar
  assert.ok(loginSchema.safeParse({ email: 'a@b.co', password: 'x' }).success);
});
