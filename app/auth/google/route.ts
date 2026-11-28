import { NextResponse, type NextRequest } from "next/server";
import { googleSignInUrl } from "@/lib/auth";

// Starts Google sign-in. Done server-side so AUTH_URL never needs to be bundled into client code.
export function GET(request: NextRequest) {
  const returnTo = new URL("/auth/callback", request.nextUrl.origin).toString();
  return NextResponse.redirect(googleSignInUrl(returnTo));
}
