import 'server-only';
import { NextResponse } from 'next/server';
import { FolderError } from './store';

export function folderErrorResponse(error: unknown) {
  if (error instanceof FolderError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error('[carpetas]', error);
  return NextResponse.json({ error: 'No se pudo completar la acción. Inténtalo de nuevo.' }, { status: 500 });
}
