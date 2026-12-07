import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { declineUserPhone, getSessionContext, SESSION_COOKIE_NAME, updateUserPhone } from '../../../lib/pool-store';

// Saves the signed-in user's mobile number (optional: the app asks once; { skip: true } stops it
// asking).
export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);
  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to add your number.' }, { status: 401 });
  }
  try {
    const body = (await request.json()) as { phone?: unknown; skip?: boolean };
    if (body.skip === true) await declineUserPhone(session.user.id);
    else await updateUserPhone(session.user.id, body.phone);
    return NextResponse.json(await getSessionContext(token));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save your number.' }, { status: 400 });
  }
}
