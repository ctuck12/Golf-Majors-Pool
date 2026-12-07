export const dynamic = 'force-dynamic';

import type { NextRequest } from 'next/server';
import { ensureSchema } from '@/app/lib/db';
import { userDataBackend } from '@/app/lib/pool-store';
import { planRenewalReminders, sendRenewalReminders } from '@/app/lib/renewal-reminders';
import { planSetupReminders, sendSetupReminders } from '@/app/lib/setup-reminders';

// Daily (15:41 UTC: mid-morning in the US): commissioner reminders for the new season.
//   1. Renew: leagues that haven't renewed their season pass (app/lib/renewal-reminders.ts).
//   2. Set up: active leagues whose "Get ready" checklist isn't done (app/lib/setup-reminders.ts).
// Renewal runs first, and a commissioner it reached gets no setup reminder that day.
//
// ?dryRun=1 lists which leagues would get which reminder, without sending or recording anything.
// With a dry run, &now=<ISO date> pretends it's that moment (to check the schedule).
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && request.headers.get('authorization') !== `Bearer ${cronSecret}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  if (userDataBackend() !== 'postgres') return Response.json({ skipped: 'no database' });
  await ensureSchema();

  const params = request.nextUrl.searchParams;
  if (params.get('dryRun') === '1' || params.get('dryRun') === 'true') {
    const nowParam = params.get('now');
    const now = nowParam ? new Date(nowParam) : new Date();
    if (Number.isNaN(now.getTime())) return Response.json({ error: 'now must be an ISO date.' }, { status: 400 });
    const renewal = await planRenewalReminders(now);
    const setup = await planSetupReminders(now, renewal.leagues.map((l) => l.userId));
    return Response.json({
      dryRun: true,
      now: now.toISOString(),
      season: setup.season,
      renewal: {
        kind: renewal.due?.kind ?? null,
        leagues: renewal.leagues.map((l) => ({ leagueId: l.leagueId, leagueName: l.leagueName, commissionerId: l.userId, kind: l.due.kind })),
      },
      setup: {
        kind: setup.due?.kind ?? null,
        nextEvent: setup.due ? { tournamentId: setup.due.next.id, lockAt: new Date(setup.due.next.lockAt).toISOString() } : null,
        playersLockAt: setup.playersLockAt,
        leagues: setup.leagues.map((l) => ({
          leagueId: l.leagueId,
          leagueName: l.leagueName,
          commissionerId: l.userId,
          kind: l.due.kind,
          nextEvent: { tournamentId: l.due.next.id, lockAt: new Date(l.due.next.lockAt).toISOString() },
          memberCount: l.memberCount,
          dormant: l.dormant,
          channels: l.channels,
          missing: l.missing,
          push: l.push,
        })),
        skipped: setup.skipped,
      },
    });
  }

  const renewal = await sendRenewalReminders();
  const setup = await sendSetupReminders(new Date(), renewal.userIds);
  return Response.json({
    season: renewal.season,
    renewal: { kind: 'kind' in renewal ? renewal.kind : null, sent: renewal.sent },
    setup: { kind: 'kind' in setup ? setup.kind : null, sent: setup.sent },
  });
}
