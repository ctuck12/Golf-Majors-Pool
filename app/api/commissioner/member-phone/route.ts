import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, SESSION_COOKIE_NAME, setMemberPhone } from '../../../lib/pool-store';

// The commissioner saves numbers for members who haven't added their own: { phones: { [userId]: "555…" } }.
export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);
  if (!session.user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  try {
    const body = (await request.json()) as { phones?: Record<string, unknown> };
    for (const [memberId, phone] of Object.entries(body.phones ?? {})) {
      await setMemberPhone(session.user.id, memberId, phone);
    }
    return NextResponse.json(await getSessionContext(token));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save those numbers.' }, { status: 400 });
  }
}
