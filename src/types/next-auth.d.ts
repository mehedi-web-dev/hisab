import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      isSuperAdmin: boolean;
      preferredLocale: string;
      activeOrganizationId: string | null;
    } & DefaultSession["user"];
  }

  interface User {
    isSuperAdmin?: boolean;
    preferredLocale?: string;
    activeOrganizationId?: string | null;
  }
}
