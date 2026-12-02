import type { NextAuthConfig } from "next-auth";
import { isRole } from "@/lib/auth/roles";

/**
 * Auth.js settings shared by `auth.ts` and `proxy.ts`. This file must not import the database:
 * the proxy only checks the signed session cookie. Every page and server action re-checks the
 * role against the database (see lib/auth/guards.ts).
 */
export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) {
        token.id = user.id;
        token.role = user.role;
      }
      return token;
    },
    session({ session, token }) {
      if (typeof token.id === "string") session.user.id = token.id;
      if (isRole(token.role)) session.user.role = token.role;
      return session;
    },
  },
} satisfies NextAuthConfig;
