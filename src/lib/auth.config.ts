import type { NextAuthConfig } from "next-auth"

export const authConfig = {
  providers: [],
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  callbacks: {
    session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string
        session.user.name = token.name as string
        session.user.role = token.role as string
      }
      return session
    },
  },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
} satisfies NextAuthConfig
