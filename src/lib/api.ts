import { NextResponse } from 'next/server';
import type { z } from 'zod';

type Parsed<T> = { ok: true; data: T } | { ok: false; response: NextResponse };

/** Lee y valida el cuerpo. Tanto un JSON roto como datos inválidos responden 400. */
export async function parseBody<S extends z.ZodType>(req: Request, schema: S): Promise<Parsed<z.output<S>>> {
  const body: unknown = await req.json().catch(() => undefined);
  const result = schema.safeParse(body);
  if (result.success) return { ok: true, data: result.data };

  const issue = result.error.issues[0];
  const field = issue?.path.join('.');
  const error = field ? `${field}: ${issue!.message}` : 'Datos inválidos';
  return { ok: false, response: NextResponse.json({ error }, { status: 400 }) };
}
