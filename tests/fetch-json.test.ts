import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchJson, RequestError } from '../src/lib/fetch-json';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

test('cancelar mientras llega la respuesta es un error, no datos vacíos', async () => {
  const controller = new AbortController();
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream({
        start(stream) {
          stream.enqueue(new TextEncoder().encode('{"items":['));
          controller.signal.addEventListener('abort', () => stream.error(controller.signal.reason));
        },
      })
    );
  const request = fetchJson('/x', { signal: controller.signal }, 'fallo');
  setTimeout(() => controller.abort(), 5);
  await assert.rejects(request);
});

test('una respuesta correcta pero ilegible es un error', async () => {
  globalThis.fetch = async () => new Response('<html>');
  await assert.rejects(fetchJson('/x', {}, 'fallo'), new RequestError('fallo', 200));
});

test('se muestra el motivo del servidor o la falta de conexión', async () => {
  globalThis.fetch = async () => Response.json({ error: 'motivo' }, { status: 502 });
  await assert.rejects(fetchJson('/x', {}, 'fallo'), new RequestError('motivo', 502));
  globalThis.fetch = async () => Promise.reject(new TypeError());
  await assert.rejects(fetchJson('/x', {}, 'fallo'), /No hay conexión/);
});
