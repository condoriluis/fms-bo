// No se pudo conectar, tiempo agotado, conexión cerrada o pool lleno
const TRANSIENT = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"])
const RETRY_DELAYS_MS = [300, 1000, 2500]

// Al fallar la conexión Prisma no siempre incluye el código, solo el mensaje
const BY_MESSAGE: Array<[RegExp, string]> = [
  // Lo que responde el pooler de Supabase si el proyecto está pausado o no existe
  [/tenant or user not found/i, "TENANT_NOT_FOUND"],
  [/can't reach database server/i, "P1001"],
  [/authentication failed|denied access/i, "P1000"],
  [/database .* does not exist/i, "P1003"],
  [/too many (clients|connections)|max clients|remaining connection slots/i, "TOO_MANY_CONNECTIONS"],
  [/closed the connection|connection (reset|closed|terminated)/i, "P1017"],
  [/timed out/i, "P1008"],
  [/environment variable not found/i, "P1012"],
  [/error (validating|parsing).*(datasource|url)|invalid.*(database|connection) (string|url)/i, "P1013"],
]

/** Código que identifica el fallo sin revelar datos de la conexión. */
export function getDbErrorCode(error: unknown): string {
  const { code, errorCode, meta, message, name } = (error ?? {}) as {
    code?: string; errorCode?: string; meta?: { code?: string }; message?: string; name?: string
  }
  const known = code ?? errorCode
  if (known) return [known, meta?.code].filter(Boolean).join("-")
  return BY_MESSAGE.find(([pattern]) => pattern.test(message ?? ""))?.[1] ?? name ?? "UNKNOWN"
}

/** El fallo es de conexión o de configuración de la base de datos, no de la aplicación. */
export const isConnectionCode = (code: string) => /^P1\d{3}|^P2024|^(TENANT_NOT_FOUND|TOO_MANY_CONNECTIONS)$/.test(code)

function isTransient(error: unknown) {
  const code = getDbErrorCode(error)
  return TRANSIENT.has(code) || code === "TOO_MANY_CONNECTIONS"
}

/** Reintenta solo los fallos de conexión, que pueden arreglarse solos. */
export async function withRetry<T>(fn: () => Promise<T>, delays = RETRY_DELAYS_MS): Promise<T> {
  for (const delay of delays) {
    try {
      return await fn()
    } catch (error) {
      if (!isTransient(error)) throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  return fn()
}
