import { NextResponse } from 'next/server';
import { parseId } from '@/lib/api';
import { requireUser } from '@/lib/auth-guard';
import { createLink, userErrorResponse } from '@/lib/user-admin';

// POST: enlace nuevo para elegir contraseña; anula el anterior (solo admin)
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireUser('ADMIN');
  if (!guard.ok) return guard.response;
  const id = await parseId(params);
  if (!id.ok) return id.response;
  try {
    return NextResponse.json({ token: await createLink(guard.user.id, id.data) }, { status: 201 });
  } catch (error) {
    return userErrorResponse(error);
  }
}
