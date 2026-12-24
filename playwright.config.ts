import { defineConfig } from '@playwright/test';

// Valores ficticios: las pruebas nunca usan credenciales ni datos reales
process.env.SETUP_TOKEN = 'codigo-de-prueba';
const FAKE = 'http://localhost:4100';
const database = process.env.TEST_DATABASE_URL ?? '';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1, // comparten base de datos
  timeout: 20_000,
  expect: { timeout: 7_000 },
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:3100', trace: 'retain-on-failure', viewport: { width: 1366, height: 900 } },
  webServer: [
    { command: 'node tests/e2e/fake-providers.mjs', url: `${FAKE}/log` },
    {
      // Contra el build de producción: varios fallos no se ven con `next dev`
      command: 'npx next start -p 3100',
      url: 'http://localhost:3100/login',
      env: {
        DATABASE_URL: database,
        DIRECT_URL: database,
        AUTH_SECRET: 'secreto-solo-para-pruebas-000000000',
        NEXT_PUBLIC_SITE_URL: 'http://localhost:3100',
        SETUP_TOKEN: process.env.SETUP_TOKEN,
        AWS_REGION: 'us-east-1',
        AWS_BUCKET_NAME: 'test-bucket',
        AWS_ACCESS_KEY_ID: 'test',
        AWS_SECRET_ACCESS_KEY: 'test',
        // Con una IP el SDK no usa el bucket como subdominio, que Node no resolvería
        AWS_ENDPOINT_URL: 'http://127.0.0.1:4100',
        CLOUDINARY_CLOUD_NAME: 'test-cloud',
        CLOUDINARY_API_KEY: 'test',
        CLOUDINARY_API_SECRET: 'test',
        CLOUDINARY_URL: `cloudinary://test:test@test-cloud?upload_prefix=${FAKE}`,
        MAILCHIMP_API_KEY: 'test-us1',
        VIMEO_ACCESS_TOKEN: 'test',
      },
    },
  ],
});
