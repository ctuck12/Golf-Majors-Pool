import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, SESSION_COOKIE_NAME, updateUserTips } from '../../../lib/pool-store';

// App tips: PATCH { seen: ["tip-id"] } marks tips seen, { off: true|false } turns them off or on,
// { reset: true } shows them all again.
export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json().catch(() => ({}))) as { seen?: unknown; off?: unknown; reset?: unknown };
    return NextResponse.json({ tips: await updateUserTips(session.user.id, body) });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save.' }, { status: 400 });
  }
}
