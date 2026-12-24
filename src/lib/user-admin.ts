import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { z } from 'zod';
import { db } from '@/lib/db';
import type { createUserSchema, updateUserSchema } from '@/lib/validations/user';

export const LINK_HOURS = 48;

export class UserError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export function userErrorResponse(error: unknown) {
  if (error instanceof UserError) return NextResponse.json({ error: error.message }, { status: error.status });
  console.error('[usuarios]', error);
  return NextResponse.json({ error: 'No se pudo completar la acción. Inténtalo de nuevo.' }, { status: 500 });
}

/** Un cambio cada vez: dos a la vez podrían dejar la app sin administradores o repetir un email. */
const change = <T>(action: (tx: Prisma.TransactionClient) => Promise<T>) =>
  db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(7302)`;
    return action(tx);
  });

/** La cuenta existe, pero la persona aún no ha elegido su contraseña. */
const PENDING = '';

export async function listUsers() {
  const users = await db.user.findMany({
    orderBy: [{ active: 'desc' }, { name: 'asc' }, { id: 'asc' }],
    select: { id: true, name: true, email: true, role: true, active: true, last_login_at: true, password: true },
  });
  // La contraseña no sale de aquí, ni siquiera cifrada
  return users.map(({ password, ...user }) => ({ ...user, pending: password === PENDING }));
}

export type UserItem = Awaited<ReturnType<typeof listUsers>>[number];

// Solo se guarda el hash: leer la base de datos no permite usar los enlaces
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Cada persona tiene como mucho un enlace: crear otro anula el anterior. */
async function issueLink(tx: Prisma.TransactionClient, user_id: number) {
  const token = randomBytes(32).toString('base64url');
  const data = { token_hash: hashToken(token), expires_at: new Date(Date.now() + LINK_HOURS * 60 * 60_000) };
  await tx.accessLink.upsert({ where: { user_id }, create: { user_id, ...data }, update: data });
  return token;
}

async function getTarget(tx: Prisma.TransactionClient, actorId: number, id: number) {
  if (actorId === id) throw new UserError('No puedes hacer esto en tu propia cuenta', 400);
  const user = await tx.user.findUnique({ where: { id }, select: { role: true, active: true, password: true } });
  if (!user) throw new UserError('Este usuario ya no existe', 404);
  return user;
}

export const inviteUser = ({ name, email, role }: z.infer<typeof createUserSchema>) =>
  change(async (tx) => {
    const [taken] = await tx.$queryRaw<unknown[]>`SELECT 1 FROM users WHERE lower(email) = ${email} LIMIT 1`;
    if (taken) throw new UserError('Ya hay una cuenta con ese email', 409);
    const user = await tx.user.create({ data: { name, email, role, password: PENDING } });
    return issueLink(tx, user.id);
  });

export const createLink = (actorId: number, id: number) =>
  change(async (tx) => {
    const user = await getTarget(tx, actorId, id);
    if (!user.active) throw new UserError('Reactiva la cuenta antes de crear un enlace', 409);
    return issueLink(tx, id);
  });

export const updateUser = (actorId: number, id: number, patch: z.infer<typeof updateUserSchema>) =>
  change(async (tx) => {
    const user = await getTarget(tx, actorId, id);
    const next = { role: user.role, active: user.active, ...patch };
    if (user.role === 'ADMIN' && user.active && (next.role !== 'ADMIN' || !next.active)) {
      // Una invitación sin aceptar no cuenta: con ella nadie puede entrar todavía
      const others = await tx.user.count({
        where: { id: { not: id }, role: 'ADMIN', active: true, password: { not: PENDING } },
      });
      if (!others) throw new UserError('Debe quedar al menos un administrador activo', 409);
    }
    const deactivated = user.active && !next.active;
    if (deactivated) await tx.accessLink.deleteMany({ where: { user_id: id } });
    await tx.user.update({
      where: { id },
      // Al reactivar la cuenta no deben revivir las sesiones de antes
      data: { ...patch, ...(deactivated && { session_version: { increment: 1 } }) },
    });
  });

/** Solo invitaciones sin aceptar; las cuentas en uso se desactivan. */
export const deleteInvitation = (actorId: number, id: number) =>
  change(async (tx) => {
    const user = await getTarget(tx, actorId, id);
    if (user.password !== PENDING) throw new UserError('Esta persona ya usa su cuenta: desactívala', 409);
    await tx.user.delete({ where: { id } });
  });

const validLink = (token: string) => ({ token_hash: hashToken(token), expires_at: { gt: new Date() } });

export async function findLinkUser(token: string) {
  const link = await db.accessLink.findFirst({
    where: { ...validLink(token), user: { active: true } },
    select: { user: { select: { name: true, email: true, password: true } } },
  });
  if (!link) return null;
  const { password, ...user } = link.user;
  return { ...user, pending: password === PENDING };
}

const newPassword = (hash: string) => ({ password: hash, session_version: { increment: 1 } });

/** Usa el enlace una sola vez y cierra las sesiones abiertas. Devuelve el email, o null si no vale. */
export async function redeemLink(token: string, password: string): Promise<string | null> {
  if (!(await findLinkUser(token))) return null;
  const hash = await bcrypt.hash(password, 10);
  return change(async (tx) => {
    const link = await tx.accessLink.findFirst({
      where: { ...validLink(token), user: { active: true } },
      select: { user_id: true },
    });
    if (!link) return null;
    await tx.accessLink.delete({ where: { user_id: link.user_id } });
    const user = await tx.user.update({ where: { id: link.user_id }, data: newPassword(hash), select: { email: true } });
    return user.email;
  });
}

export async function changePassword(id: number, current: string, next: string): Promise<boolean> {
  const user = await db.user.findUnique({ where: { id }, select: { password: true } });
  if (!user?.password || !(await bcrypt.compare(current, user.password))) return false;
  const hash = await bcrypt.hash(next, 10);
  return change(async (tx) => {
    const { count } = await tx.user.updateMany({
      where: { id, active: true, password: user.password },
      data: newPassword(hash),
    });
    if (count) await tx.accessLink.deleteMany({ where: { user_id: id } });
    return count > 0;
  });
}
