import type { DefaultSession } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      role: string
      /** Versión de la sesión; se compara con la de la BD. */
      version: number
    } & DefaultSession["user"]
  }
}
