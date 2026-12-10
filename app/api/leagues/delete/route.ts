import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { deleteLeague, getSessionContext, SESSION_COOKIE_NAME } from '../../../lib/pool-store';

// POST { leagueId, confirm: 'DELETE', deleteAccount? } → the commissioner (or the app admin) deletes
// that league for everyone; with deleteAccount, a member deletes their own account too and is signed
// out ({ signedOut: true }). Otherwise returns the refreshed session.
export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { leagueId?: string; confirm?: string; deleteAccount?: unknown };
    if (body.confirm !== 'DELETE') {
      return NextResponse.json({ error: 'Type DELETE to confirm.' }, { status: 400 });
    }
    // The app admin can delete any league (e.g. one they've opened from All Leagues).
    const result = await deleteLeague(session.user.id, body.leagueId ?? '', {
      asAdmin: session.isAppAdmin,
      deleteAccount: body.deleteAccount === true,
    });
    if (result.deletedEmail) {
      cookieStore.delete(SESSION_COOKIE_NAME);
      return NextResponse.json({ signedOut: true });
    }
    return NextResponse.json(await getSessionContext(token));
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to delete the league.' },
      { status: 400 },
    );
  }
}
