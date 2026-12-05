import { NextResponse, type NextRequest } from 'next/server';

// golfmajorspool.com/picks: straight to the pick list (in the app when it's installed, via Universal
// Links; otherwise on the website, after signing in if needed).
export function GET(request: NextRequest) {
  return NextResponse.redirect(new URL('/?open=picks', request.nextUrl.origin), 302);
}
