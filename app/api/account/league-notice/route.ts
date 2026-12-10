import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { clearLeagueDeletedNotice, getSessionContext, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// DELETE → the "<league> was deleted" notice has been shown; don't show it again.
export async function DELETE() {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  await clearLeagueDeletedNotice(session.user.id);
  return NextResponse.json({ ok: true });
}
