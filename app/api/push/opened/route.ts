import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, markOutreachOpened, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// A member opened the app or tapped a notification: the commissioner's recent notifications to
// them count as opened.
export async function POST() {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return NextResponse.json({ ok: false }, { status: 401 });
  await markOutreachOpened(session.user.id).catch(() => {});
  return NextResponse.json({ ok: true });
}
