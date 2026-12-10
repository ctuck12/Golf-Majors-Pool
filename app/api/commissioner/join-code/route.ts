import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, regenerateJoinCode, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// POST { code? } → replaces the current league's join code with `code` (the commissioner's own,
// 4–12 letters and numbers, unique) or a random one. Old codes and invite links stop working.
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to manage your league.' }, { status: 401 });
  }

  // League tools: only a commissioner of the user's current league.
  if (session.pool?.role !== 'commissioner') {
    return NextResponse.json({ error: 'You do not have access to commissioner tools.' }, { status: 403 });
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { code?: unknown };
    const code = typeof body.code === 'string' && body.code.trim() ? body.code : undefined;
    await regenerateJoinCode(session.user.id, code);
    return NextResponse.json(await getSessionContext(token));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to change the league code.' },
      { status: 400 },
    );
  }
}
