import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { getSessionContext, SESSION_COOKIE_NAME, setSeasonEvent, TOURNAMENT_IDS, type TournamentId } from '../../../lib/pool-store';
import { getLockTimeOverrides } from '../../../lib/lock-time-store';
import { currentSeason } from '../../../lib/league-passes';
import { eventLockMs, eventStatus } from '../../../lib/season-events';
import { picksSeason } from '../../../lib/tournament-config';

export const dynamic = 'force-dynamic';

// "Tournaments this season": which of the season's five tournaments the league plays.
//   GET  ?season=2027 → each tournament's status ('played' | 'skipped' | 'before_start'), its lock time,
//        and whether the commissioner can still change it.
//   POST { tournamentId, season?, skipped } → skip or un-skip one. Commissioner only, and only before
//        that event's picks lock; an event from before the league started can't be un-skipped. The
//        app admin can change either at any time.

async function lockOverrides() {
  return getLockTimeOverrides().catch((): Awaited<ReturnType<typeof getLockTimeOverrides>> => ({}));
}

// A lock-time override is for the upcoming event only (effectiveLockTime ignores one from another week).
function lockFor(tid: TournamentId, season: number, overrides: Awaited<ReturnType<typeof getLockTimeOverrides>>) {
  return eventLockMs(tid, season, season === picksSeason(tid) ? overrides[tid] : undefined);
}

async function commissionerSession() {
  const cookieStore = await cookies();
  const session = await getSessionContext(cookieStore.get(SESSION_COOKIE_NAME)?.value);
  if (!session.user) return { error: NextResponse.json({ error: 'Sign in first.' }, { status: 401 }) } as const;
  if (session.pool?.role !== 'commissioner') {
    return { error: NextResponse.json({ error: 'Only the commissioner can choose which tournaments the league plays.' }, { status: 403 }) } as const;
  }
  return { session } as const;
}

export async function GET(request: Request) {
  const result = await commissionerSession();
  if ('error' in result) return result.error;
  const { session } = result;
  const seasonParam = Number(new URL(request.url).searchParams.get('season'));
  const season = Number.isInteger(seasonParam) && seasonParam > 2000 ? seasonParam : currentSeason();
  const overrides = await lockOverrides();
  const now = Date.now();
  return NextResponse.json({
    season,
    events: TOURNAMENT_IDS.map((tid) => {
      const status = eventStatus(session.pool?.seasonEvents, tid, season) ?? 'played';
      const lockAt = lockFor(tid, season, overrides);
      const locked = (lockAt !== null && now >= lockAt) || season < currentSeason();
      return {
        tournamentId: tid,
        status,
        lockAt: lockAt !== null ? new Date(lockAt).toISOString() : null,
        locked,
        canChange: session.isAppAdmin || (!locked && status !== 'before_start'),
      };
    }),
  });
}

export async function POST(request: Request) {
  const result = await commissionerSession();
  if ('error' in result) return result.error;
  const { session } = result;
  try {
    const body = (await request.json()) as { tournamentId?: unknown; season?: unknown; skipped?: unknown };
    const tournamentId = body.tournamentId as TournamentId;
    if (!TOURNAMENT_IDS.includes(tournamentId)) return NextResponse.json({ error: 'Unknown tournament.' }, { status: 400 });
    if (typeof body.skipped !== 'boolean') return NextResponse.json({ error: 'Say whether to skip it (skipped: true or false).' }, { status: 400 });
    const season = body.season === undefined || body.season === null ? currentSeason() : Number(body.season);
    if (!Number.isInteger(season)) return NextResponse.json({ error: 'Unknown season.' }, { status: 400 });
    const pool = await setSeasonEvent(session.user!.id, {
      tournamentId,
      season,
      skipped: body.skipped,
      lockAtMs: lockFor(tournamentId, season, await lockOverrides()),
      asAppAdmin: session.isAppAdmin,
    });
    return NextResponse.json({ pool });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Unable to save.' }, { status: 400 });
  }
}
