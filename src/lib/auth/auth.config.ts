import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
  },
  pages: {
    signIn: "/en/login",
    error: "/en/login",
  },
  providers: [],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.sub = user.id;
        token.isSuperAdmin = Boolean(user.isSuperAdmin);
        token.preferredLocale = user.preferredLocale ?? "en";
        token.activeOrganizationId = user.activeOrganizationId ?? null;
      }

      if (trigger === "update" && session) {
        if (typeof session.activeOrganizationId === "string" || session.activeOrganizationId === null) {
          token.activeOrganizationId = session.activeOrganizationId;
        }
        if (typeof session.preferredLocale === "string") {
          token.preferredLocale = session.preferredLocale;
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        session.user.isSuperAdmin = Boolean(token.isSuperAdmin);
        session.user.preferredLocale =
          typeof token.preferredLocale === "string"
            ? token.preferredLocale
            : "en";
        session.user.activeOrganizationId =
          typeof token.activeOrganizationId === "string"
            ? token.activeOrganizationId
            : null;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
