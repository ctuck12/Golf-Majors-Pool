import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  deletePoolMember,
  getSessionContext,
  isAppAdmin,
  type LeagueRole,
  SESSION_COOKIE_NAME,
  setMemberRole,
  TOURNAMENT_IDS,
  type TournamentId,
  updatePoolMember,
} from '../../../../lib/pool-store';

function parseTieBreaks(input: unknown) {
  if (!input || typeof input !== 'object') {
    return undefined;
  }

  const parsed: Partial<Record<TournamentId, number | null>> = {};

  for (const tournamentId of TOURNAMENT_IDS) {
    if (Object.prototype.hasOwnProperty.call(input, tournamentId)) {
      const value = (input as Record<string, unknown>)[tournamentId];
      parsed[tournamentId] = value === null ? null : typeof value === 'number' ? value : undefined;
    }
  }

  return parsed;
}

function parseRosters(input: unknown) {
  if (!input || typeof input !== 'object') {
    return undefined;
  }

  const parsed: Partial<Record<TournamentId, unknown>> = {};

  for (const tournamentId of TOURNAMENT_IDS) {
    if (Object.prototype.hasOwnProperty.call(input, tournamentId)) {
      parsed[tournamentId] = (input as Record<string, unknown>)[tournamentId];
    }
  }

  return parsed;
}

export async function PATCH(request: Request, context: { params: Promise<{ memberId: string }> }) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to manage pool members.' }, { status: 401 });
  }

  // League tools: only a commissioner of the user's current league.
  if (session.pool?.role !== 'commissioner') {
    return NextResponse.json({ error: 'You do not have access to commissioner tools.' }, { status: 403 });
  }

  try {
    const { memberId } = await context.params;
    const body = (await request.json()) as {
      displayName?: string;
      email?: string;
      password?: string;
      venmo?: string | null;
      rosters?: unknown;
      tieBreaks?: unknown;
      role?: LeagueRole;
    };

    if (body.role !== undefined) {
      await setMemberRole(session.user.id, memberId, body.role);
    }

    // A member's sign-in details belong to them: only the app admin can change another person's
    // email or password (everyone else uses the emailed reset link).
    const adminOnly = isAppAdmin(session.user);
    const member = await updatePoolMember(session.user.id, memberId, {
      displayName: body.displayName,
      email: adminOnly ? body.email : undefined,
      password: adminOnly ? body.password : undefined,
      venmo: body.venmo,
      rosters: parseRosters(body.rosters),
      tieBreaks: parseTieBreaks(body.tieBreaks),
    });

    return NextResponse.json({ member });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to update pool member.' },
      { status: 400 },
    );
  }
}

// DELETE { deleteLeague?: boolean } → removes the member. When they're the league's only
// commissioner, `deleteLeague` deletes the league for everyone; otherwise another member takes over.
// `signedOut` means the requester removed themselves and their account went with it.
export async function DELETE(request: Request, context: { params: Promise<{ memberId: string }> }) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const session = await getSessionContext(token);

  if (!session.user) {
    return NextResponse.json({ error: 'Sign in to manage pool members.' }, { status: 401 });
  }

  // League tools: only a commissioner of the user's current league.
  if (session.pool?.role !== 'commissioner') {
    return NextResponse.json({ error: 'You do not have access to commissioner tools.' }, { status: 403 });
  }

  try {
    const { memberId } = await context.params;
    const body = (await request.json().catch(() => ({}))) as { deleteLeague?: unknown };
    const result = await deletePoolMember(session.user.id, memberId, {
      deleteLeague: body.deleteLeague === true,
      asAdmin: session.isAppAdmin,
    });
    if (memberId === session.user.id && result?.deletedEmail) {
      cookieStore.delete(SESSION_COOKIE_NAME);
      return NextResponse.json({ ok: true, signedOut: true });
    }
    return NextResponse.json({ ok: true, signedOut: false });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unable to delete pool member.' },
      { status: 400 },
    );
  }
}
