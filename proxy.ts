import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextMiddleware, type NextRequest } from "next/server";
import { authConfig } from "@/auth.config";
import { homeHrefForRole } from "@/lib/auth/nav";
import { isRole, isStaff, routeAccess } from "@/lib/auth/roles";

const { auth } = NextAuth(authConfig);

/**
 * Gates protected areas using only the signed session cookie, as a convenience redirect.
 * Real authorization happens on the server: every page and action re-checks the role in the database.
 */
// auth(callback) is Auth.js's documented middleware form; its TypeScript overloads resolve to the
// route-handler signature, so it is typed here as Next's middleware.
const gate = auth((request) => {
  const role = isRole(request.auth?.user?.role) ? request.auth.user.role : null;
  const pathname = request.nextUrl.pathname;

  if (pathname === "/login" || pathname === "/signup") {
    if (role) {
      return NextResponse.redirect(new URL(homeHrefForRole(role), request.nextUrl));
    }
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "no-store");
    return res;
  }

  const access = routeAccess(pathname, role);
  if (access === "login") {
    const login = new URL("/login", request.nextUrl);
    login.searchParams.set("callbackUrl", `${pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(login);
  }
  if (access === "forbidden") {
    const dest = isStaff(role) ? homeHrefForRole(role) : "/?denied=1";
    return NextResponse.redirect(new URL(dest, request.nextUrl));
  }
}) as unknown as NextMiddleware;

/** Next.js 16 Proxy (formerly middleware). */
export function proxy(request: NextRequest, event: NextFetchEvent) {
  return gate(request, event);
}

export const config = {
  matcher: ["/login", "/signup", "/account/:path*", "/orders/:path*", "/wallet/:path*", "/notifications/:path*", "/staff/:path*", "/admin/:path*"],
};
