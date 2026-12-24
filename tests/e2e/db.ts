import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const url = process.env.TEST_DATABASE_URL ?? '';
// Estas pruebas vacían la base de datos: solo se permite una dedicada a tests
if (!/\/[^/?]*_test(\?|$)/.test(url)) {
  throw new Error('TEST_DATABASE_URL debe apuntar a una base de datos cuyo nombre termine en "_test"');
}

export const db = new PrismaClient({ datasourceUrl: url });
export const PASSWORD = 'clave-de-prueba';

export async function resetDatabase() {
  await db.$transaction([
    db.file.deleteMany(),
    db.$executeRaw`TRUNCATE folders CASCADE`,
    db.user.deleteMany(),
    db.pendingUpload.deleteMany(),
    db.loginAttempt.deleteMany(),
  ]);
}

export async function createUser(email: string, role: 'ADMIN' | 'USER' = 'ADMIN') {
  const password = await bcrypt.hash(PASSWORD, 4);
  return db.user.create({ data: { name: 'Persona de prueba', email, password, role } });
}
