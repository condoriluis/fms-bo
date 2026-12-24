// Sustituye a S3 y Cloudinary en las pruebas. No sale nada a internet.
import { createServer } from 'node:http';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': '*',
  'Access-Control-Allow-Methods': '*',
};
const log = [];

createServer((req, res) => {
  const chunks = [];
  req.on('data', (chunk) => chunks.push(chunk));
  req.on('end', () => {
    if (req.url === '/log') return res.end(JSON.stringify(log.splice(0)));
    if (req.method === 'OPTIONS') return res.writeHead(204, CORS).end();

    const body = Buffer.concat(chunks).toString('latin1');
    const publicId = /name="public_id"\r\n\r\n([^\r]*)/.exec(body)?.[1];
    log.push({ method: req.method, path: req.url.split('?')[0], publicId });

    const fail = (publicId ?? req.url).includes('falla');
    if (req.url.includes('/destroy')) {
      return res
        .writeHead(fail ? 500 : 200, { 'Content-Type': 'application/json' })
        .end(JSON.stringify(fail ? { error: { message: 'fallo simulado' } } : { result: 'ok' }));
    }
    // Las subidas "lenta" dan tiempo a ver el progreso y cancelar
    setTimeout(() => res.writeHead(fail ? 500 : 200, CORS).end(), req.url.includes('lenta') ? 5000 : 0);
  });
}).listen(Number(process.env.FAKE_PORT ?? 4100));
