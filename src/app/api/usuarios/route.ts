import { NextResponse } from 'next/server';
import { parseBody } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { inviteUser, userErrorResponse } from '@/lib/user-admin';
import { createUserSchema } from '@/lib/validations/user';

// POST: crea la cuenta y devuelve el enlace para elegir contraseña (solo admin)
export async function POST(req: Request) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const parsed = await parseBody(req, createUserSchema);
  if (!parsed.ok) return parsed.response;
  try {
    return NextResponse.json({ token: await inviteUser(parsed.data) }, { status: 201 });
  } catch (error) {
    return userErrorResponse(error);
  }
}
