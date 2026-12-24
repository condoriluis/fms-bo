import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PrismaClient } from '@prisma/client';
import { getDbErrorCode, isConnectionCode, withRetry } from '../src/lib/db-errors';

test('un fallo de conexión real de Prisma se reconoce y se reintenta', async () => {
  const db = new PrismaClient({ datasourceUrl: 'postgresql://x@127.0.0.1:1/x', log: [] });
  let calls = 0;
  const result = await withRetry(async () => (++calls < 3 ? db.user.count() : 'ok'), [1, 1, 1]);
  assert.equal(result, 'ok');
  assert.equal(calls, 3);
});

test('los demás errores no se reintentan', async () => {
  let calls = 0;
  await assert.rejects(withRetry(async () => { calls++; throw new Error('sintaxis'); }, [1, 1]));
  assert.equal(calls, 1);
});

test('códigos de error sin datos de la conexión', () => {
  assert.equal(getDbErrorCode(new Error('FATAL: Tenant or user not found')), 'TENANT_NOT_FOUND');
  assert.equal(getDbErrorCode({ code: 'P2010', meta: { code: '42P01' } }), 'P2010-42P01');
  assert.equal(getDbErrorCode(new Error('Authentication failed for postgres@host')), 'P1000');
});

test('un fallo de la aplicación no se presenta como falta de conexión', () => {
  assert.ok(isConnectionCode(getDbErrorCode(new Error("Can't reach database server at x"))));
  assert.ok(!isConnectionCode(getDbErrorCode(new TypeError('Do not know how to serialize a BigInt'))));
});
