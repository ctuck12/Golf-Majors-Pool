import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getAnnouncementStatus, getSessionContext, sendAnnouncement, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// Pool Announcement (commissioners): GET → how many members, how many are left this week, and the
// recent ones with how many have seen each. POST { title, body } → sends one.
async function signedIn() {
  const cookieStore = await cookies();
  return (await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value)).user;
}

export async function GET() {
  const user = await signedIn();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    return NextResponse.json(await getAnnouncementStatus(user.id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to load.' }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const user = await signedIn();
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json().catch(() => ({}))) as { title?: unknown; body?: unknown };
    await sendAnnouncement(user.id, { title: typeof body.title === 'string' ? body.title : '', body: typeof body.body === 'string' ? body.body : '' });
    return NextResponse.json(await getAnnouncementStatus(user.id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to send.' }, { status: 400 });
  }
}
