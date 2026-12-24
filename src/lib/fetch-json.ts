export class RequestError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** fetch con errores legibles: el motivo del servidor, o que no hay conexión. */
export async function fetchJson<T>(url: string, init: RequestInit, fallback: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    throw new RequestError('No hay conexión con el servidor. Revisa tu red e inténtalo de nuevo.', 0);
  }
  const body = await res.json().catch(() => null);
  // Cancelar durante la lectura también deja el cuerpo sin datos
  init.signal?.throwIfAborted();
  if (!res.ok || body === null) throw new RequestError(body?.error || fallback, res.status);
  return body as T;
}
