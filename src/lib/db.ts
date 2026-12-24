import { PrismaClient } from "@prisma/client"

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  })

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = db

// No se pudo conectar, tiempo agotado, conexión cerrada o pool lleno
const TRANSIENT = new Set(["P1001", "P1002", "P1008", "P1017", "P2024"])
const RETRY_DELAYS_MS = [200, 600]

function isTransient(error: unknown) {
  const { code, errorCode } = (error ?? {}) as { code?: string; errorCode?: string }
  return TRANSIENT.has(code ?? errorCode ?? "")
}

/** Reintenta solo los fallos de conexión, que pueden arreglarse solos. */
export async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    try {
      return await fn()
    } catch (error) {
      if (!isTransient(error)) throw error
      await new Promise((resolve) => setTimeout(resolve, delay))
    }
  }
  return fn()
}
