import { NextResponse } from 'next/server';
import { parseBody, parseId } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { deleteInvitation, updateUser, userErrorResponse } from '@/lib/user-admin';
import { updateUserSchema } from '@/lib/validations/user';

type Context = { params: Promise<{ id: string }> };

// PATCH: cambiar el rol, desactivar o reactivar (solo admin)
export async function PATCH(req: Request, { params }: Context) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  const parsed = await parseBody(req, updateUserSchema);
  if (!parsed.ok) return parsed.response;
  try {
    await updateUser(guard.user.id, id.data, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return userErrorResponse(error);
  }
}

// DELETE: retira una invitación sin aceptar (solo admin)
export async function DELETE(_req: Request, { params }: Context) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  try {
    await deleteInvitation(guard.user.id, id.data);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return userErrorResponse(error);
  }
}
