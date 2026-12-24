import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import bcrypt from "bcryptjs"
import { db } from "./db"
import { clearAttempts, registerAttempt } from "./login-throttle"
import { findUserByEmail } from "./users"
import { loginSchema } from "./validations/auth"
import { authConfig } from "./auth.config"

export const RATE_LIMITED = "rate_limited"

class RateLimitedError extends CredentialsSignin {
  code = RATE_LIMITED
}

// Se compara contra este hash cuando no hay contraseña, para que el tiempo
// de respuesta no revele qué cuentas hay
const DUMMY_HASH = bcrypt.hashSync(crypto.randomUUID(), 10)

export const getIp = (headers: Headers) =>
  headers.get("x-real-ip") ??
  headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
  "desconocida"

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      async authorize(credentials, request) {
        const parsed = loginSchema.safeParse(credentials)
        if (!parsed.success) return null

        const { email, password } = parsed.data
        const ip = getIp(request.headers)
        if (!(await registerAttempt(email, ip))) throw new RateLimitedError()

        const user = await findUserByEmail(email)
        const valid = await bcrypt.compare(password, user?.password || DUMMY_HASH)
        if (!user || !user.active || !valid) return null

        await clearAttempts(email, ip)
        await db.user
          .update({ where: { id: user.id }, data: { last_login_at: new Date() }, select: { id: true } })
          .catch((error: unknown) => console.error("[login] último acceso:", error))
        return {
          id: String(user.id),
          name: user.name,
          email: user.email,
          role: user.role,
          version: user.session_version,
        }
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, trigger }) {
      if (user) {
        token.id = user.id
        token.name = user.name
        token.role = (user as { role?: string }).role
        token.version = (user as { version?: number }).version
      } else if (trigger === "update") {
        const id = Number(token.id ?? token.sub)
        const current = Number.isSafeInteger(id)
          ? await db.user.findUnique({ where: { id }, select: { name: true, role: true } })
          : null
        if (current) {
          token.name = current.name
          token.role = current.role
        }
      }
      return token
    },
  },
})
