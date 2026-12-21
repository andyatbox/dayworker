import { NextResponse, type NextRequest } from "next/server";

/**
 * /blast (the campaign CRM) bounces visitors with no session cookie to its
 * sign-in. The session itself is verified in the blast layout. Everything
 * else (invitations, unsubscribe, tracking) passes straight through.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname.startsWith("/blast") && pathname !== "/blast/login" && !req.cookies.get("dw_blast")) {
    return NextResponse.redirect(new URL("/blast/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/blast/:path*"],
};
