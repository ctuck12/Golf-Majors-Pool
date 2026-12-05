import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, markAnnouncementSeen, SESSION_COOKIE_NAME } from '../../lib/pool-store';

// A member closed the commissioner's announcement pop-up: POST { id }.
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return NextResponse.json({ ok: false }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { id?: unknown };
  if (typeof body.id === 'string' && /^[a-f0-9]{24}$/.test(body.id)) await markAnnouncementSeen(session.user.id, body.id).catch(() => {});
  return NextResponse.json({ ok: true });
}
