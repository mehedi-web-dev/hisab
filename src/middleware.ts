import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import createIntlMiddleware from "next-intl/middleware";
import { authConfig } from "@/lib/auth/auth.config";
import { routing } from "@/i18n/routing";

const intlMiddleware = createIntlMiddleware(routing);
const { auth } = NextAuth(authConfig);

const PUBLIC_AUTH_ROUTES = ["/login", "/register"];

function stripLocalePrefix(pathname: string): {
  locale: string;
  pathWithoutLocale: string;
} {
  const segments = pathname.split("/");
  const maybeLocale = segments[1];
  if (maybeLocale === "en" || maybeLocale === "bn") {
    const rest = "/" + segments.slice(2).join("/");
    return {
      locale: maybeLocale,
      pathWithoutLocale: rest === "/" ? "/" : rest.replace(/\/+$/, ""),
    };
  }
  return {
    locale: routing.defaultLocale,
    pathWithoutLocale: pathname,
  };
}

export default auth((req) => {
  const { pathname } = req.nextUrl;

  // Never intercept API routes or static assets
  if (
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.includes(".")
  ) {
    return NextResponse.next();
  }

  const { locale, pathWithoutLocale } = stripLocalePrefix(pathname);
  const isAuthPage = PUBLIC_AUTH_ROUTES.some(
    (route) =>
      pathWithoutLocale === route || pathWithoutLocale.startsWith(`${route}/`)
  );
  const isProtectedRoute =
    pathWithoutLocale.startsWith("/dashboard") ||
    pathWithoutLocale.startsWith("/accounting") ||
    pathWithoutLocale.startsWith("/contacts") ||
    pathWithoutLocale.startsWith("/organizations") ||
    pathWithoutLocale.startsWith("/members") ||
    pathWithoutLocale.startsWith("/subscription") ||
    pathWithoutLocale.startsWith("/settings") ||
    pathWithoutLocale.startsWith("/admin");

  const isAuthenticated = Boolean(req.auth?.user?.id);

  if (isProtectedRoute && !isAuthenticated) {
    const loginUrl = new URL(`/${locale}/login`, req.nextUrl.origin);
    loginUrl.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isAuthPage && isAuthenticated) {
    return NextResponse.redirect(
      new URL(`/${locale}/dashboard`, req.nextUrl.origin)
    );
  }

  if (
    pathWithoutLocale.startsWith("/admin") &&
    req.auth?.user &&
    !req.auth.user.isSuperAdmin
  ) {
    return NextResponse.redirect(
      new URL(`/${locale}/dashboard`, req.nextUrl.origin)
    );
  }

  return intlMiddleware(req);
});

export const config = {
  matcher: ["/((?!api|_next|_vercel|.*\\..*).*)"],
};
