import { NextResponse, type NextRequest } from "next/server";

// The Vercel copy is retired: it shows only the "we've moved" page, while the
// same code on the VPS runs the full app. Vercel sets VERCEL=1 by itself.
export function proxy(request: NextRequest) {
  if (process.env.VERCEL !== "1") return NextResponse.next();

  return NextResponse.rewrite(new URL("/moved", request.url));
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|andalus-logo.png).*)"],
};
