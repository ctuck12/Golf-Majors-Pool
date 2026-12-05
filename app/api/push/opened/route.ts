import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, markOutreachOpened, SESSION_COOKIE_NAME, setUserTimeZone } from '../../../lib/pool-store';

// A member opened the app or tapped a notification: the commissioner's recent notifications to
// them count as opened. It also sends the phone's time zone, for reminders at their own evening hour.
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return NextResponse.json({ ok: false }, { status: 401 });
  await markOutreachOpened(session.user.id).catch(() => {});
  const body = (await request.json().catch(() => ({}))) as { timeZone?: unknown };
  const zone = typeof body.timeZone === 'string' ? body.timeZone.trim().slice(0, 64) : '';
  if (zone && /^[A-Za-z_]+(\/[A-Za-z0-9_+-]+){0,2}$/.test(zone)) {
    let valid = true;
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: zone });
    } catch {
      valid = false;
    }
    if (valid) await setUserTimeZone(session.user.id, zone).catch(() => {});
  }
  return NextResponse.json({ ok: true });
}
